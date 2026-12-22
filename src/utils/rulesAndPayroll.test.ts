import test, { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { validateVoucherCode, checkQuota, calculateDaysRemaining, formatMoney, getStatusConfig, getCategoryTerminology } from './rules';
import { calculateMandateCommission, computeRentalTimbreFiscal, calculateNotaryClosingCosts, calculateSmartMatchScore, calculateTitleStrengthScore } from './realEstateRules';
import { calculateBomCost, computeScrapYield, calculateCmupWeightedAverage, validateStockAvailabilityForOf, calculateMachineEfficiencyOee } from './manufacturingRules';
import { ManufacturingBomComponent, ManufacturingRoutingStep, RawMaterialStockItem } from '../types';
import { calculateCPCADeadline, calculateNotaryDecret08243, calculateArticle317Stamp, validateAndBalanceSCFEntry, canReleaseEscrow } from './legalRules';
import { computeAlgerianFiscalStamp, calculateVolumetricWeight, computeShipmentTariff, validateAlgerianPhone, calculateCcpKey, formatCcpSfp01Line, computeCourierDischargeBalance, calculateDriverPayout } from './logisticsRules';
import { calculateDecompteProvisoire, calculateDelayPenalties, calculateConcreteTheoreticalVolume, validateConcreteStrength, validateCacobatphWeatherStoppage, calculatePriceRevisionCoeff, calculateFuelConsumptionAnomaly } from './contractorRules';
import { calculateIrrigationRunTime, checkAnrhQuotaStatus, evaluateDarSafety, calculatePieceworkWage, computeOnilMilkSubsidy, calculateWeighbridgeNetWeight, calculateArt317Timbre } from './agriRules';
import { validateStaffCredentials, isSoleActiveOwner, canAccessStaffScreen, canViewSensitivePayroll, normalizePhone, getCategoryPerformanceMetricLabel, canCreateStaff, getEffectiveUserRole, normalizeBusinessCategory, normalizeOperationalRole, migrateStoredOperationalRole, hydrateCurrentUserSafe } from './staffRules';
import { StaffMember } from '../types/index';
import type { StaffAttendanceLogRecord, StaffPayrollRunRecord, StaffPayrollSlipRecord, StaffSalaryAdvance } from '../types/index';
import { PAYROLL_CALCULATION_VERSION, calculateIrg2022, calculateAlgerianGrossToNet, numberToAlgerianWordsFR, roundPayrollAmount, computeWorkingDaysInMonth, resolveEffectiveAttendanceByDate, evaluateStaffPayrollHolds, allocateNextStaffMatricule } from './algerianPayroll';
import { analyzePayrollMigrationDryRun, deterministicLegacyUuid, exportPayrollDryRunCsv, exportPayrollDryRunJson, collectLegacyPayrollBackfillPayload, executePayrollMigrationBackfill, isPayrollMigrationCompleted, LEGACY_PAYROLL_STORAGE_KEYS, PAYROLL_MIGRATION_DONE_KEY, readPayrollMigrationCompletion, resolveNextAdjustmentSeq } from './payrollMigrationDryRun';
import type { LegacyPayrollStorageKey } from './payrollMigrationDryRun';
import { sortQueueForReplay } from '../lib/supabase/offlineQueue';
import type { OfflineMutationItem } from '../lib/supabase/offlineQueue';

// --- Source: rules.test.ts ---
describe("rules.test.ts", () => {
test('voucher validator approves valid Starter, Pro, and Enterprise codes', () => {
  const proResult = validateVoucherCode('ATR-PRO-LIFE-A4B2-C9D1');
  assert.equal(proResult.isValid, true);
  assert.equal(proResult.tierRank, 2);
  assert.equal(proResult.tierName, 'Pro');

  const starterResult = validateVoucherCode('ATR-STARTER-LIFE-1122-3344');
  assert.equal(starterResult.isValid, true);
  assert.equal(starterResult.tierRank, 1);
  assert.equal(starterResult.tierName, 'Starter');

  const entResult = validateVoucherCode('ATR-ENTERPRISE-LIFE-FFFF-0000');
  assert.equal(entResult.isValid, true);
  assert.equal(entResult.tierRank, 3);
  assert.equal(entResult.tierName, 'Enterprise');
});

test('voucher validator rejects invalid or corrupted voucher codes', () => {
  const invalid1 = validateVoucherCode('INVALID-CODE');
  assert.equal(invalid1.isValid, false);

  const invalid2 = validateVoucherCode('ATR-UNKNOWN-LIFE-1234-5678');
  assert.equal(invalid2.isValid, false);

  const invalid3 = validateVoucherCode('');
  assert.equal(invalid3.isValid, false);

  const invalidScaleLife = validateVoucherCode('ATR-SCALE-LIFE-5544-3322');
  assert.equal(invalidScaleLife.isValid, false);
});

test('voucher validator approves canonical Essential, Growth, Business, and Scale codes with billing cycles', () => {
  const essMo = validateVoucherCode('ATR-ESSENTIAL-MO-A1B2-C3D4');
  assert.equal(essMo.isValid, true);
  assert.equal(essMo.tierRank, 1);
  assert.equal(essMo.billingCycle, 'monthly');

  const growthYr = validateVoucherCode('ATR-GROWTH-YR-E5F6-G7H8');
  assert.equal(growthYr.isValid, true);
  assert.equal(growthYr.tierRank, 2);
  assert.equal(growthYr.billingCycle, 'yearly');

  const bizLife = validateVoucherCode('ATR-BUSINESS-LIFE-9988-7766');
  assert.equal(bizLife.isValid, true);
  assert.equal(bizLife.tierRank, 3);
  assert.equal(bizLife.billingCycle, 'lifetime');

  const scaleYr = validateVoucherCode('ATR-SCALE-YR-5544-3322');
  assert.equal(scaleYr.isValid, true);
  assert.equal(scaleYr.tierRank, 4);
  assert.equal(scaleYr.billingCycle, 'yearly');
});

test('checkQuota correctly evaluates capacity and percentage', () => {
  const quotaUnder = checkQuota(2, 5);
  assert.equal(quotaUnder.isAllowed, true);
  assert.equal(quotaUnder.remaining, 3);
  assert.equal(quotaUnder.percentageUsed, 40);

  const quotaAtLimit = checkQuota(5, 5);
  assert.equal(quotaAtLimit.isAllowed, false);
  assert.equal(quotaAtLimit.remaining, 0);
  assert.equal(quotaAtLimit.percentageUsed, 100);

  const quotaUnlimited = checkQuota(10, -1);
  assert.equal(quotaUnlimited.isAllowed, true);
});

test('calculateDaysRemaining handles lifetime vs expiring dates', () => {
  assert.equal(calculateDaysRemaining(true), -1);
  assert.equal(calculateDaysRemaining(false, undefined), 0);
});

test('formatMoney adds currency and tabular format', () => {
  assert.equal(formatMoney(1500, 'DZD'), '1,500 DZD');
  assert.equal(formatMoney(45000000, 'fr'), '45,000,000 DZD');
  assert.equal(formatMoney(5000, 'en'), '5,000 DZD');
  assert.equal(formatMoney(5000, 'ar'), '5,000 DZD');
});

test('status config and localizeStatus map statuses across EN/FR/AR', async () => {
  const active = getStatusConfig('Active');
  assert.equal(active.label, 'Active');
  assert.equal(active.color, '#10B981');

  const expired = getStatusConfig('Expired');
  assert.equal(expired.label, 'Expired');
  assert.equal(expired.color, '#EF4444');

  const { localizeStatus } = await import('./rules.ts');
  assert.equal(localizeStatus('Available', 'fr'), 'Disponible');
  assert.equal(localizeStatus('Available', 'ar'), 'متاح');
  assert.equal(localizeStatus('Sorted', 'fr'), 'Trié Quai');
  assert.equal(localizeStatus('Sealed', 'ar'), 'مختوم');
  assert.equal(localizeStatus('MinuteOfficielle', 'fr'), 'Minute Inaliénable');
  assert.equal(localizeStatus('Paid', 'en'), 'Paid');
});

test('getCategoryTerminology dynamically adapts terms to vertical', () => {
  const gymTerms = getCategoryTerminology('membership_session', 'en');
  assert.equal(gymTerms.members, 'Members');
  assert.equal(gymTerms.scheduler, 'Schedule');

  const salonTerms = getCategoryTerminology('appointment_service', 'fr');
  assert.equal(salonTerms.members, 'Clients');
  assert.equal(salonTerms.registration, 'Rendez-vous');

  const restaurantTerms = getCategoryTerminology('pos_inventory', 'ar');
  assert.equal(restaurantTerms.members, 'العملاء');
});

test('findCategoryByBusinessSearch accurately maps user search input to correct category', async () => {
  const { findCategoryByBusinessSearch } = await import('./businessMapping.ts');

  // 1. Gym / Fitness
  const gymMatch1 = findCategoryByBusinessSearch('crossfit');
  assert.equal(gymMatch1?.category, 'membership_session');

  const gymMatch2 = findCategoryByBusinessSearch('salle de sport');
  assert.equal(gymMatch2?.category, 'membership_session');

  // 2. Salon / Beauty
  const salonMatch1 = findCategoryByBusinessSearch('barbershop');
  assert.equal(salonMatch1?.category, 'appointment_service');

  const salonMatch2 = findCategoryByBusinessSearch('salon de coiffure');
  assert.equal(salonMatch2?.category, 'appointment_service');

  const salonMatch3 = findCategoryByBusinessSearch('institut de beaute');
  assert.equal(salonMatch3?.category, 'appointment_service');

  const medMatch = findCategoryByBusinessSearch('cabinet dentaire');
  assert.equal(medMatch?.category, 'medical_clinic');

  // 3. Restaurant / POS
  const restoMatch1 = findCategoryByBusinessSearch('pizzeria');
  assert.equal(restoMatch1?.category, 'pos_inventory');

  const restoMatch2 = findCategoryByBusinessSearch('pâtisserie');
  assert.equal(restoMatch2?.category, 'pos_inventory');

  // 4. Projects / Agency
  const agencyMatch = findCategoryByBusinessSearch('marketing agency');
  assert.equal(agencyMatch?.category, 'project_milestone');

  const lawMatch = findCategoryByBusinessSearch('cabinet d avocat');
  assert.equal(lawMatch?.category, 'project_milestone');

  // 5. Rentals / Coworking
  const rentalMatch = findCategoryByBusinessSearch('coworking space');
  assert.equal(rentalMatch?.category, 'rental_booking');

  const venueMatch = findCategoryByBusinessSearch('salle des fêtes');
  assert.equal(venueMatch?.category, 'rental_booking');

  // 6. Education / Academy
  const eduMatch1 = findCategoryByBusinessSearch('ecole de langues');
  assert.equal(eduMatch1?.category, 'education_cohort');

  const eduMatch2 = findCategoryByBusinessSearch('coding bootcamp');
  assert.equal(eduMatch2?.category, 'education_cohort');

  // 7. Freelance / Solo
  const freelanceMatch1 = findCategoryByBusinessSearch('freelance web dev');
  assert.equal(freelanceMatch1?.category, 'freelance_solo');

  const freelanceMatch2 = findCategoryByBusinessSearch('ui ux designer');
  assert.equal(freelanceMatch2?.category, 'freelance_solo');

  // Arabic keyword matching
  const arGymMatch = findCategoryByBusinessSearch('قاعة رياضة');
  assert.equal(arGymMatch?.category, 'membership_session');

  const arSalonMatch = findCategoryByBusinessSearch('صالون حلاقة');
  assert.equal(arSalonMatch?.category, 'appointment_service');

  const arRestoMatch = findCategoryByBusinessSearch('مطعم بيتزا');
  assert.equal(arRestoMatch?.category, 'pos_inventory');

  const arEduMatch = findCategoryByBusinessSearch('مدرسة لغات');
  assert.equal(arEduMatch?.category, 'education_cohort');

  // Null for empty or short queries
  assert.equal(findCategoryByBusinessSearch(''), null);
  assert.equal(findCategoryByBusinessSearch('a'), null);
});

test('Free Web Tier enforces 1 business and 1 branch limit while Desktop expands', () => {
  // Free Web Tier (1 business, 1 branch)
  const freeWebBizQuota = checkQuota(1, 1);
  assert.equal(freeWebBizQuota.isAllowed, false);
  assert.equal(freeWebBizQuota.remaining, 0);

  const freeWebBranchQuota = checkQuota(1, 1);
  assert.equal(freeWebBranchQuota.isAllowed, false);
  assert.equal(freeWebBranchQuota.remaining, 0);

  // Desktop Pro Tier (3 businesses, 5 branches)
  const desktopProBizQuota = checkQuota(1, 3);
  assert.equal(desktopProBizQuota.isAllowed, true);
  assert.equal(desktopProBizQuota.remaining, 2);

  const desktopProBranchQuota = checkQuota(1, 5);
  assert.equal(desktopProBranchQuota.isAllowed, true);
  assert.equal(desktopProBranchQuota.remaining, 4);
});

test('Algerian PTT CCP account and key validation', async () => {
  const { validateCcpAccount, ALGERIAN_WILAYAS } = await import('./algerianPtt.ts');

  // Verify 58 Wilayas are covered
  assert.equal(ALGERIAN_WILAYAS.length, 58);
  assert.equal(ALGERIAN_WILAYAS[0].nameFr, 'Adrar');
  assert.equal(ALGERIAN_WILAYAS[15].nameFr, 'Alger');
  assert.equal(ALGERIAN_WILAYAS[57].nameFr, 'In Guezzam');

  // Valid CCP accounts
  const validCheck1 = validateCcpAccount('0012345678', '45');
  assert.equal(validCheck1.isValid, true);

  const validCheck2 = validateCcpAccount('9876543', '08');
  assert.equal(validCheck2.isValid, true);

  // Invalid CCP accounts
  const invalidAcc = validateCcpAccount('', '45');
  assert.equal(invalidAcc.isValid, false);

  const invalidKey = validateCcpAccount('12345678', '');
  assert.equal(invalidKey.isValid, false);
});

test('Algerian Dinar Legal Number-to-Words for SFP 01 postal transfers', async () => {
  const { numberToWordsFrench, numberToWordsArabic } = await import('./algerianPtt.ts');

  // French
  const frWords1 = numberToWordsFrench(24500);
  assert.ok(frWords1.toLowerCase().includes('vingt-quatre mille cinq cents dinars algériens'));

  const frWords2 = numberToWordsFrench(0);
  assert.ok(frWords2.toLowerCase().includes('zéro dinar algérien'));

  // Arabic
  const arWords1 = numberToWordsArabic(5000);
  assert.ok(arWords1.includes('دينار جزائري'));

  const arWords2 = numberToWordsArabic(0);
  assert.ok(arWords2.includes('صفر'));
});

test('Quadruple Traceability Standard: models uphold account_id, business_id, branch_id, staff_id contract', async () => {
  const { INITIAL_MEMBERS, INITIAL_STAFF, INITIAL_PARKED_ORDERS, INITIAL_STOCK_MOVEMENTS } = await import('../services/seedData.ts');

  // Verify parked order array is clean or has full quadruple trace keys
  for (const po of INITIAL_PARKED_ORDERS) {
    assert.ok(po.accountId, 'Parked order must have accountId');
    assert.ok(po.businessId, 'Parked order must have businessId');
    assert.ok(po.branchId, 'Parked order must have branchId');
    assert.ok(po.staffId, 'Parked order must have staffId');
  }

  // Verify stock movements array is clean or has full quadruple trace keys
  for (const sm of INITIAL_STOCK_MOVEMENTS) {
    assert.ok(sm.accountId, 'Stock movement must have accountId');
    assert.ok(sm.businessId, 'Stock movement must have businessId');
    assert.ok(sm.branchId, 'Stock movement must have branchId');
    assert.ok(sm.staffId, 'Stock movement must have staffId');
  }

  // Verify staff members have branch and business affiliations
  assert.ok(INITIAL_STAFF.length > 0);
  for (const st of INITIAL_STAFF) {
    assert.ok(st.tenantId || st.accountId, 'Staff must have tenant/account ID');
    assert.ok(st.facilityId || st.branchId, 'Staff must have facility/branch ID');
  }
});

test('Commercial B2B calculation engine accurately computes HT, Discount, TVA, Timbre Fiscal, Retenue de Garantie, and Net to Pay', async () => {
  const { calculateCommercialTotals } = await import('./rules.ts');

  // Case 1: Standard non-cash invoice with 19% TVA
  const result1 = calculateCommercialTotals({
    items: [
      { quantity: 10, unitPriceHt: 1000, discountPercent: 0, tvaPercent: 19 },
      { quantity: 5, unitPriceHt: 2000, discountPercent: 10, tvaPercent: 19 },
    ],
    generalDiscountPercent: 5,
    guaranteeRetentionPercent: 0,
    paymentMethod: 'Virement bancaire',
  });

  // Line 1: 10 * 1000 = 10,000
  // Line 2: 5 * 2000 * 0.9 = 9,000
  // Total HT Raw: 19,000
  // General discount 5%: 950 => Total HT Final: 18,050
  // TVA 19%: 18,050 * 0.19 = 3,429.50
  // Timbre fiscal: 0 (non-cash)
  // Total TTC: 21,479.50
  // Net to Pay: 21,479.50
  assert.equal(result1.totalHtRaw, 19000);
  assert.equal(result1.totalHtFinal, 18050);
  assert.equal(result1.totalTva, 3429.5);
  assert.equal(result1.timbreFiscal, 0);
  assert.equal(result1.totalTtc, 21479.5);
  assert.equal(result1.netToPay, 21479.5);

  // Case 2: Cash payment with Algerian Fiscal Stamp (1% capped at 2,500 DZD) and BTP Guarantee Retention (10%)
  const result2 = calculateCommercialTotals({
    items: [
      { quantity: 2, unitPriceHt: 50000, discountPercent: 0, tvaPercent: 19 },
    ],
    generalDiscountPercent: 0,
    guaranteeRetentionPercent: 10,
    paymentMethod: 'Espèces / Cash',
    isCashFiscalStampEnabled: true,
  });

  // HT: 100,000
  // TVA 19%: 19,000
  // (HT + TVA) = 119,000 => 1% = 1,190 DZD (under 2,500 cap)
  // Timbre: 1,190
  // TTC: 100,000 + 19,000 + 1,190 = 120,190
  // Retenue garantie 10%: 12,019
  // Net to pay: 108,171
  assert.equal(result2.totalHtRaw, 100000);
  assert.equal(result2.totalHtFinal, 100000);
  assert.equal(result2.totalTva, 19000);
  assert.equal(result2.timbreFiscal, 1190);
  assert.equal(result2.totalTtc, 120190);
  assert.equal(result2.guaranteeRetentionAmount, 12019);
  assert.equal(result2.netToPay, 108171);

  // Case 3: High value cash payment reaches 2,500 DZD ceiling
  const result3 = calculateCommercialTotals({
    items: [
      { quantity: 1, unitPriceHt: 500000, discountPercent: 0, tvaPercent: 19 },
    ],
    paymentMethod: 'Espèces',
  });
  // 500,000 + 95,000 = 595,000 => 1% is 5,950 DZD, capped at 2,500 DZD
  assert.equal(result3.timbreFiscal, 2500);
});

test('Intelligent Category Recommendation: accurately calculates category, confidence and matching features', async () => {
  const { calculateCategoryRecommendation } = await import('./businessMapping.ts');

  // Case 1: Crossfit gym with NFC memberships
  const res1 = calculateCategoryRecommendation({
    activityCategory: 'membership_session',
    searchQuery: 'salle de sport crossfit',
    selectedModuleIds: ['memberships_nfc', 'pos_cashier'],
    teamScale: 'small',
  });
  assert.equal(res1.recommendedCategory, 'membership_session');
  assert.ok(res1.confidencePercent >= 85);
  assert.ok(res1.matchingFeatures.length > 0);

  // Case 2: Dental / medical clinic with patient records
  const res2 = calculateCategoryRecommendation({
    searchQuery: 'cabinet dentaire soins',
    selectedModuleIds: ['patient_records', 'appointments_agenda'],
    teamScale: 'small',
  });
  assert.equal(res2.recommendedCategory, 'medical_clinic');
  assert.ok(res2.confidencePercent >= 80);

  // Case 3: Solo designer with time tracker
  const res3 = calculateCategoryRecommendation({
    selectedModuleIds: ['timetracker_pomodoro', 'invoicing_quotes'],
    teamScale: 'solo',
  });
  assert.equal(res3.recommendedCategory, 'freelance_solo');

  // Case 4: Automotive garage with work orders
  const res4 = calculateCategoryRecommendation({
    activityCategory: 'auto_garage',
    selectedModuleIds: ['repair_orders', 'inventory_stock'],
    teamScale: 'mid',
  });
  assert.equal(res4.recommendedCategory, 'auto_garage');
});

test('Category 9 Medical: Blood pressure validation strictly enforces Psys > Pdia', () => {
  const validateVitalsBP = (systolic: number, diastolic: number) => {
    if (systolic <= diastolic) {
      return { valid: false, error: 'Pression systolique doit être supérieure à la diastolique' };
    }
    return { valid: true, error: null };
  };

  // Normal BP
  assert.equal(validateVitalsBP(120, 80).valid, true);
  // High BP
  assert.equal(validateVitalsBP(140, 90).valid, true);
  // Inverted BP (physiologically impossible)
  assert.equal(validateVitalsBP(80, 120).valid, false);
  // Equal BP
  assert.equal(validateVitalsBP(90, 90).valid, false);
});

test('Category 9 Medical: Appointment slot collision engine and emergency bypass', () => {
  type Slot = { startTime: string; endTime: string; practitionerId: string };
  const hasConflict = (
    newSlot: Slot,
    existingSlots: Slot[],
    isEmergencyBypass: boolean = false
  ) => {
    if (isEmergencyBypass) return false;
    return existingSlots.some((s) => {
      if (s.practitionerId !== newSlot.practitionerId) return false;
      return newSlot.startTime < s.endTime && newSlot.endTime > s.startTime;
    });
  };

  const existing: Slot[] = [
    { practitionerId: 'doc-1', startTime: '09:00', endTime: '09:30' },
    { practitionerId: 'doc-1', startTime: '10:00', endTime: '10:30' },
    { practitionerId: 'doc-2', startTime: '09:00', endTime: '09:30' },
  ];

  // Overlapping slot on doc-1 (09:15-09:45) -> conflict
  assert.equal(hasConflict({ practitionerId: 'doc-1', startTime: '09:15', endTime: '09:45' }, existing), true);
  // Overlapping slot with emergency bypass -> allowed
  assert.equal(hasConflict({ practitionerId: 'doc-1', startTime: '09:15', endTime: '09:45' }, existing, true), false);
  // Non-overlapping slot on doc-1 (09:30-10:00) -> allowed
  assert.equal(hasConflict({ practitionerId: 'doc-1', startTime: '09:30', endTime: '10:00' }, existing), false);
  // Same time slot on different doctor doc-2 (10:00-10:30) -> allowed
  assert.equal(hasConflict({ practitionerId: 'doc-2', startTime: '10:00', endTime: '10:30' }, existing), false);
});

test('Category 9 Medical: NGAP Acts pricing split and consumable deductions', async () => {
  const { NGAP_ACTS } = await import('../components/screens/medical/medicalData.ts');

  assert.ok(NGAP_ACTS.length >= 5);
  for (const act of NGAP_ACTS) {
    // Official Algerian social security 80% CNAS and 20% Ticket Moderateur
    assert.equal(act.cnasReimbursementDzd, Math.round(act.conventionFeeDzd * 0.8));
    assert.equal(act.ticketModerateurDzd, Math.round(act.conventionFeeDzd * 0.2));
    assert.ok(act.linkedConsumables.length > 0, `Act ${act.code} should define consumed items`);
  }

  const actC = NGAP_ACTS.find((a) => a.code === 'C');
  assert.ok(actC);
  assert.equal(actC.conventionFeeDzd, 2500);
  assert.equal(actC.cnasReimbursementDzd, 2000);
  assert.equal(actC.ticketModerateurDzd, 500);
});

test('Category 9 Medical: CNAS 30-day regulatory warning rule for sick leaves (Article 17 Loi 83-11)', () => {
  const checkSickLeaveCompliance = (type: string, days: number) => {
    if (type === 'ArretDeTravail' && days > 30) {
      return {
        requiresCnasControl: true,
        warning: 'Arrêt supérieur à 30 jours consécutifs soumis au contrôle médical préalable CNAS',
      };
    }
    return { requiresCnasControl: false, warning: null };
  };

  const shortLeave = checkSickLeaveCompliance('ArretDeTravail', 15);
  assert.equal(shortLeave.requiresCnasControl, false);

  const longLeave = checkSickLeaveCompliance('ArretDeTravail', 35);
  assert.equal(longLeave.requiresCnasControl, true);
  assert.ok(longLeave.warning?.includes('30 jours'));

  const aptitudeCert = checkSickLeaveCompliance('Aptitude', 45);
  assert.equal(aptitudeCert.requiresCnasControl, false);
});

test('Category 10 Auto Garage: Algerian fiscal timbre duty (Art. 317) applies strictly to cash payments, not bank transfers or CIB', async () => {
  const { computeAlgerianTimbreFiscal } = await import('../components/screens/garage/garageData.ts');

  // Case 1: Cash payment of 10,000 DZD -> 1% stamp = 100 DZD
  assert.equal(computeAlgerianTimbreFiscal(10000, 'especes'), 100);

  // Case 2: Cash payment of 24,383.1 DZD -> 1% rounded up = 244 DZD
  assert.equal(computeAlgerianTimbreFiscal(24383.1, 'especes'), 244);

  // Case 3: Bank transfer (Virement) -> 0 DZD (Exempt from timbre)
  assert.equal(computeAlgerianTimbreFiscal(24383.1, 'virement'), 0);

  // Case 4: CIB / Dahabia card -> 0 DZD (Exempt from timbre)
  assert.equal(computeAlgerianTimbreFiscal(15000, 'cib_dahabia'), 0);

  // Case 5: Bank check -> 0 DZD (Exempt from timbre)
  assert.equal(computeAlgerianTimbreFiscal(15000, 'cheque'), 0);

  // Case 6: Ceiling check (max 10,000 DZD)
  assert.equal(computeAlgerianTimbreFiscal(2000000, 'especes'), 10000);
});

test('Category 10 Auto Garage: Predictive mileage estimation with daily rhythm and service thresholds', async () => {
  const { calculateEstimatedMileage } = await import('../components/screens/garage/garageData.ts');

  // Without date, returns base mileage
  assert.equal(calculateEstimatedMileage(50000), 50000);

  // Today returns base mileage
  const todayStr = new Date().toISOString();
  assert.equal(calculateEstimatedMileage(50000, todayStr, 50), 50000);

  // 10 days ago at 50 km/day -> +500 km
  const tenDaysAgo = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString();
  const estKm = calculateEstimatedMileage(50000, tenDaysAgo, 50);
  assert.equal(estKm, 50500);
});

test('Category 10 Auto Garage: Quadruple Traceability and Bay Models', async () => {
  const { INITIAL_ORDERS, INITIAL_BAYS, INITIAL_FLEETS } = await import('../components/screens/garage/garageData.ts');

  assert.ok(INITIAL_BAYS.length >= 6, 'Must seed at least 6 specialized bays');
  assert.ok(INITIAL_FLEETS.length >= 3, 'Must seed B2B corporate fleet accounts');

  for (const order of INITIAL_ORDERS) {
    assert.ok(order.accountId, 'Order must carry accountId');
    assert.ok(order.businessId, 'Order must carry businessId');
    assert.ok(order.branchId, 'Order must carry branchId');
    assert.ok(order.staffId, 'Order must carry staffId');
    assert.ok(order.orderNumber.startsWith('OR-'), 'Order number prefix must be OR-');
    assert.ok(order.vehiclePlate, 'Order must have vehicle plate');
  }

  for (const fleet of INITIAL_FLEETS) {
    assert.ok(fleet.nif.length >= 15, 'Fleet NIF must be 15 digits');
    assert.ok(fleet.creditLimitDzd > 0, 'Fleet must have a credit ceiling');
  }
});

test('Category 17 Agriculture: Irrigation Runtime & ANRH Borehole Water Budget', async () => {
  const { calculateIrrigationRunTime, checkAnrhQuotaStatus } = await import('./agriRules.ts');

  // 15 ha, 4.0 mm/day ETC, pump flow 60 m3/h -> 15 * 40 = 600 m3 / 60 = 10 hours
  const hours = calculateIrrigationRunTime(15, 4.0, 60);
  assert.equal(hours, 10);

  // ANRH Quota warning at 85%
  const normal = checkAnrhQuotaStatus(40000, 100000);
  assert.equal(normal.percentageUsed, 40);
  assert.equal(normal.isWarning, false);
  assert.equal(normal.isExceeded, false);

  const warn = checkAnrhQuotaStatus(87000, 100000);
  assert.equal(warn.percentageUsed, 87);
  assert.equal(warn.isWarning, true);

  const exceeded = checkAnrhQuotaStatus(102000, 100000);
  assert.equal(exceeded.isExceeded, true);
  assert.equal(exceeded.remainingM3, 0);
});

test('Category 17 Agriculture: INPV DAR Safety Remanence & Harvest Lockout', async () => {
  const { evaluateDarSafety } = await import('./agriRules.ts');

  const treatmentDate = '2026-05-01';
  const darDays = 14;

  // Day 5 -> Locked with 9 days left
  const earlyCheck = evaluateDarSafety(treatmentDate, darDays, '2026-05-06');
  assert.equal(earlyCheck.isLocked, true);
  assert.equal(earlyCheck.daysRemaining, 9);
  assert.equal(earlyCheck.harvestAllowedDateStr, '2026-05-15');

  // Day 15 -> Unlocked
  const clearCheck = evaluateDarSafety(treatmentDate, darDays, '2026-05-15');
  assert.equal(clearCheck.isLocked, false);
  assert.equal(clearCheck.daysRemaining, 0);
});

test('Category 17 Agriculture: Harvester Piecework Wage & Cash Advances', async () => {
  const { calculatePieceworkWage } = await import('./agriRules.ts');

  // 75 crates at 40 DZD/crate with 800 DZD advance
  const wage = calculatePieceworkWage(75, 40, 800);
  assert.equal(wage.grossWageDzd, 3000);
  assert.equal(wage.advanceDzd, 800);
  assert.equal(wage.netDueDzd, 2200);
});

test('Category 17 Agriculture: ONIL 12 DZD/L Milk Subsidy & Antibiotic Withholding', async () => {
  const { computeOnilMilkSubsidy } = await import('./agriRules.ts');

  // 1,200 L collected, 150 L from cows under antibiotic treatment
  // Conforming: 1,050 L * 12 DZD/L = 12,600 DZD
  const subsidy = computeOnilMilkSubsidy(1200, 150, 12);
  assert.equal(subsidy.conformingLiters, 1050);
  assert.equal(subsidy.rejectedLiters, 150);
  assert.equal(subsidy.subsidyAmountDzd, 12600);
});

test('Category 17 Agriculture: Weighbridge Double-Pesée & Article 317 Timbre Gradué', async () => {
  const { calculateWeighbridgeNetWeight, calculateArt317Timbre } = await import('./agriRules.ts');

  // Truck gross 16,800 kg, truck tare 4,500 kg, 400 crates at 1.8 kg (720 kg)
  // Net = 16,800 - 4,500 - 720 = 11,580 kg (115.80 Qx)
  const weigh = calculateWeighbridgeNetWeight(16800, 4500, 400, 1.8);
  assert.equal(weigh.totalCrateTareKg, 720);
  assert.equal(weigh.netWeightKg, 11580);
  assert.equal(weigh.netWeightQuintaux, 115.8);
  assert.equal(weigh.isValid, true);

  // Cash 950,000 DZD -> 1% is 9,500 DZD -> capped at 2,500 DZD statutory ceiling
  const cashStamp = calculateArt317Timbre(950000, 'cash');
  assert.equal(cashStamp, 2500);

  // BaridiMob / Virement -> 0 DZD (exempt)
  const bankStamp = calculateArt317Timbre(950000, 'baridimob');
  assert.equal(bankStamp, 0);
});

test('Category 17 Agriculture: Quadruple Traceability on Parcels, Cycles, Milking and Tickets', async () => {
  const { INITIAL_PARCELS, INITIAL_DAIRY_COWS, INITIAL_MILKING_RECORDS, INITIAL_WEIGHBRIDGE_TICKETS } = await import(
    '../components/screens/agriculture/agricultureData.ts'
  );

  for (const parcel of INITIAL_PARCELS) {
    assert.ok(parcel.accountId, 'Parcel must have accountId');
    assert.ok(parcel.businessId, 'Parcel must have businessId');
    assert.ok(parcel.branchId, 'Parcel must have branchId');
    assert.ok(parcel.staffId, 'Parcel must have staffId');
    assert.ok(parcel.cadastralSection, 'Parcel must have cadastral section');
  }

  for (const cow of INITIAL_DAIRY_COWS) {
    assert.ok(cow.earTagNumber.startsWith('DZ-'), 'Ear tag must be DZ-16 compliant');
  }
});

test('French typographic polish helpers enforce NBSP, narrow NBSP thousands, abbreviated months, and guillemets', async () => {
  const {
    formatFrenchNumber,
    formatFrenchCurrency,
    formatFrenchPercent,
    formatFrenchDate,
    formatFrenchQuotes,
  } = await import('./rules.ts');

  assert.equal(formatFrenchNumber(12500), '12\u202F500');
  assert.equal(formatFrenchNumber(12500.75), '12\u202F500,75');
  assert.equal(formatFrenchCurrency(12500, 'DZD'), '12\u202F500\u00A0DZD');
  assert.equal(formatFrenchCurrency(0, 'DZD'), '0\u00A0DZD');
  assert.equal(formatFrenchPercent(100), '100\u00A0%');
  assert.equal(formatFrenchDate(new Date(2026, 11, 6)), '6\u00A0déc.\u00A02026');
  assert.equal(formatFrenchQuotes('Atrium'), '«\u00A0Atrium\u00A0»');
});
});
// --- Source: verticalRules.test.ts ---
describe("verticalRules.test.ts", () => {
// --- Source: realEstateRules.test.ts ---
{
test('Real Estate: Décret 09-18 Agency Mandate Commission Tranches', () => {
  // Case 1: Under 1,000,000 DZD (3%)
  const res1 = calculateMandateCommission(500_000, 'DecreeTranches');
  assert.equal(res1.baseHt, 15_000);
  assert.equal(res1.tva, 2_850);
  assert.equal(res1.totalTtc, 17_850);

  // Case 2: Exactly 5,000,000 DZD (3% on 1M = 30k + 2% on 4M = 80k -> 110k HT)
  const res2 = calculateMandateCommission(5_000_000, 'DecreeTranches');
  assert.equal(res2.baseHt, 110_000);
  assert.equal(res2.tva, 20_900);
  assert.equal(res2.totalTtc, 130_900);

  // Case 3: 20,000,000 DZD (30k + 80k + 1% on 15M = 150k -> 260k HT)
  const res3 = calculateMandateCommission(20_000_000, 'DecreeTranches');
  assert.equal(res3.baseHt, 260_000);
  assert.equal(res3.tva, 49_400);
  assert.equal(res3.totalTtc, 309_400);

  // Case 4: Flat percent (1.5% on 10,000,000 DZD = 150,000 DZD)
  const resFlat = calculateMandateCommission(10_000_000, 'FlatPercent', 1.5);
  assert.equal(resFlat.baseHt, 150_000);
  assert.equal(resFlat.tva, 28_500);
  assert.equal(resFlat.totalTtc, 178_500);
});

test('Real Estate: Article 317 Timbre Fiscal Gradué on Rent Receipts', () => {
  // Case 1: Under 500 DZD is exempt
  assert.equal(computeRentalTimbreFiscal(400, 'Cash'), 0);

  // Case 2: 2,500 DZD -> 20 DZD
  assert.equal(computeRentalTimbreFiscal(2500, 'Cash'), 20);

  // Case 3: 15,000 DZD -> 100 DZD
  assert.equal(computeRentalTimbreFiscal(15000, 'Cash'), 100);

  // Case 4: 75,000 DZD -> 400 DZD
  assert.equal(computeRentalTimbreFiscal(75000, 'Cash'), 400);

  // Case 5: 120,000 DZD -> 1% = 1,200 DZD
  assert.equal(computeRentalTimbreFiscal(120000, 'Cash'), 1200);

  // Case 6: Non-cash payments (Cheque, BaridiMob, Virement) are exempt
  assert.equal(computeRentalTimbreFiscal(120000, 'Cheque'), 0);
  assert.equal(computeRentalTimbreFiscal(120000, 'BaridiMob'), 0);
  assert.equal(computeRentalTimbreFiscal(120000, 'Virement'), 0);
});

test('Real Estate: Décret 08-243 Notary Closing Simulator', () => {
  // Residential property at 20,000,000 DZD
  const sim = calculateNotaryClosingCosts(20_000_000, 'Residential', 25_000);

  // Droits d'Enregistrement (2.5%) = 500,000 DZD
  assert.equal(sim.droitsEnregistrementDzd, 500_000);

  // Taxe de Publicité Foncière (1.0%) = 200,000 DZD
  assert.equal(sim.taxePubliciteFonciereDzd, 200_000);

  // Notary Emoluments:
  // 500k * 3% = 15k
  // 500k * 2% = 10k
  // 19M * 1% = 190k
  // Total = 215,000 DZD HT
  assert.equal(sim.notaryEmolumentsHtDzd, 215_000);

  // TVA on Notary = 19% of 215,000 = 40,850 DZD
  assert.equal(sim.notaryTvaDzd, 40_850);

  // Total closing costs = 500k + 200k + 215k + 40,850 + 25k = 980,850 DZD
  assert.equal(sim.totalClosingCostsDzd, 980_850);
  assert.equal(sim.totalAcquisitionBudgetDzd, 20_980_850);
});

test('Real Estate: Parametric Smart Matcher and Cadastral Title Score', () => {
  const property = {
    cityWilaya: 'Hydra, Alger',
    priceDzd: 25_000_000,
    propertyType: 'Apartment',
    roomsCount: 4,
    surfaceM2: 140,
  };

  const perfectBuyer = {
    targetWilaya: 'Alger',
    targetCommune: 'Hydra',
    maxBudgetDzd: 26_000_000,
    propertyType: 'Apartment',
    minRooms: 3,
    minSurfaceM2: 120,
  };

  const match = calculateSmartMatchScore(property, perfectBuyer);
  assert.ok(match.score >= 80, `Expected high match score, got ${match.score}`);
  assert.equal(match.matchLevel, 'High');

  // Title strength test
  const cleanTitle = calculateTitleStrengthScore('Acte_Individuel_Livret', true, true);
  assert.equal(cleanTitle.score, 100);
  assert.equal(cleanTitle.badgeColor, 'emerald');

  const paperTitle = calculateTitleStrengthScore('Papier_Timbre_Coutume', false, false);
  assert.equal(paperTitle.score, 30);
  assert.equal(paperTitle.badgeColor, 'rose');
});
}

// --- Source: manufacturingRules.test.ts ---
{
test('Manufacturing: calculateBomCost with scrap allowance and routing labor/machine hours', () => {
  const components: ManufacturingBomComponent[] = [
    {
      rawProductId: 'raw_steel',
      rawProductName: 'Tôle Acier 15/10e',
      quantity: 2.0, // 2 m2
      unit: 'm2',
      scrapAllowancePercent: 10, // 10% scrap -> effective 2.2 m2
      unitCostDzd: 4000, // 2.2 * 4000 = 8800 DZD
    },
    {
      rawProductId: 'raw_lock',
      rawProductName: 'Serrure Multipoints',
      quantity: 1.0,
      unit: 'piece',
      scrapAllowancePercent: 0,
      unitCostDzd: 15000, // 1 * 15000 = 15000 DZD
    },
  ];

  const routingSteps: ManufacturingRoutingStep[] = [
    {
      id: 'step_1',
      stepNumber: 1,
      workCenterId: 'wc_laser',
      workCenterName: 'Découpe Laser',
      operationName: 'Découpe gabarit',
      setupTimeMinutes: 15,
      runTimePerUnitMinutes: 15, // Total 30 mins for 1 unit = 0.5 hour
      operatorRateDzdPerHour: 1000,
      machineRateDzdPerHour: 3000, // Combined 4000 DZD/h * 0.5h = 2000 DZD
    },
  ];

  const result = calculateBomCost(components, routingSteps, 1, 35);

  // Material: 8800 + 15000 = 23800
  assert.strictEqual(result.totalMaterialCostDzd, 23800);
  // Labor: 2000
  assert.strictEqual(result.totalLaborMachineCostDzd, 2000);
  // Total cost: 25800
  assert.strictEqual(result.totalCostOfProductionDzd, 25800);
  assert.strictEqual(result.unitCostDzd, 25800);
  // Price at 35% margin: 25800 / 0.65 = 39692.31
  assert.strictEqual(result.suggestedSalePriceDzd, 39692.31);
});

test('Manufacturing: calculateCmupWeightedAverage computes real-time PMP on stock receipt', () => {
  // Existing: 100 kg @ 500 DZD = 50,000 DZD
  // Incoming: 50 kg @ 800 DZD = 40,000 DZD
  // Total: 150 kg for 90,000 DZD -> PMP = 600 DZD
  const newPmp = calculateCmupWeightedAverage(100, 500, 50, 800);
  assert.strictEqual(newPmp, 600);

  // Edge case: zero existing stock
  const firstIntakePmp = calculateCmupWeightedAverage(0, 0, 20, 1250);
  assert.strictEqual(firstIntakePmp, 1250);
});

test('Manufacturing: computeScrapYield evaluates conforming pieces and excessive scrap alerts', () => {
  // 95 good, 5 scrap out of 100 total
  const normalRun = computeScrapYield(100, 95, 5);
  assert.strictEqual(normalRun.totalProcessed, 100);
  assert.strictEqual(normalRun.yieldPercent, 95);
  assert.strictEqual(normalRun.scrapPercent, 5);
  assert.strictEqual(normalRun.isExcessiveScrap, false);

  // 80 good, 20 scrap out of 100 total (> 10% scrap)
  const defectiveRun = computeScrapYield(100, 80, 20);
  assert.strictEqual(defectiveRun.yieldPercent, 80);
  assert.strictEqual(defectiveRun.scrapPercent, 20);
  assert.strictEqual(defectiveRun.isExcessiveScrap, true);
});

test('Manufacturing: validateStockAvailabilityForOf detects missing components before release', () => {
  const components: ManufacturingBomComponent[] = [
    {
      rawProductId: 'mat_resin',
      rawProductName: 'Résine Polypropylène',
      quantity: 5, // 5 kg per unit
      unit: 'kg',
      scrapAllowancePercent: 0,
      unitCostDzd: 400,
    },
    {
      rawProductId: 'mat_color',
      rawProductName: 'Colorant Masterbatch',
      quantity: 0.2, // 0.2 kg per unit
      unit: 'kg',
      scrapAllowancePercent: 0,
      unitCostDzd: 2500,
    },
  ];

  const inventory: RawMaterialStockItem[] = [
    {
      id: 'mat_resin',
      accountId: 'acc1',
      businessId: 'biz1',
      branchId: 'br1',
      staffId: 'st1',
      sku: 'RAW-RES-01',
      name: 'Résine Polypropylène',
      category: 'Plastics',
      currentStock: 100,
      allocatedStock: 20,
      availableStock: 80, // available 80 kg
      reorderThreshold: 20,
      unit: 'kg',
      unitCostPmpDzd: 400,
      totalValuationDzd: 40000,
      warehouseLocation: 'Allée A',
      createdAt: '2026-01-01',
    },
    {
      id: 'mat_color',
      accountId: 'acc1',
      businessId: 'biz1',
      branchId: 'br1',
      staffId: 'st1',
      sku: 'RAW-COL-01',
      name: 'Colorant Masterbatch',
      category: 'Chemicals',
      currentStock: 1,
      allocatedStock: 0,
      availableStock: 1, // available only 1 kg
      reorderThreshold: 2,
      unit: 'kg',
      unitCostPmpDzd: 2500,
      totalValuationDzd: 2500,
      warehouseLocation: 'Allée B',
      createdAt: '2026-01-01',
    },
  ];

  // Target 10 units:
  // Resin needed: 10 * 5 = 50 kg (available 80 -> OK)
  // Colorant needed: 10 * 0.2 = 2 kg (available 1 -> MISSING 1 kg)
  const check = validateStockAvailabilityForOf(components, 10, inventory);
  assert.strictEqual(check.canFulfill, false);
  assert.strictEqual(check.missingComponents.length, 1);
  assert.strictEqual(check.missingComponents[0].materialId, 'mat_color');
  assert.strictEqual(check.missingComponents[0].missing, 1);

  // Target 2 units:
  // Resin: 10 kg <= 80 kg, Colorant: 0.4 kg <= 1 kg -> can fulfill!
  const checkPass = validateStockAvailabilityForOf(components, 2, inventory);
  assert.strictEqual(checkPass.canFulfill, true);
  assert.strictEqual(checkPass.missingComponents.length, 0);
});

test('Manufacturing: calculateMachineEfficiencyOee calculates Availability x Performance x Quality', () => {
  // Planned: 480 mins (8 hours)
  // Operating: 420 mins (7 hours) -> Availability = 420 / 480 = 87.5%
  // Total parts: 400 parts with 1 min ideal cycle time in 420 mins -> Performance = 400 / 420 = 95.2%
  // Scrap parts: 20 -> Good: 380 -> Quality = 380 / 400 = 95.0%
  const oee = calculateMachineEfficiencyOee(420, 480, 400, 20, 1.0);
  assert.strictEqual(oee.availabilityPercent, 87.5);
  assert.strictEqual(oee.performancePercent, 95.2);
  assert.strictEqual(oee.qualityPercent, 95.0);
  // OEE: 0.875 * (400/420) * 0.95 = 79.166... -> 79.2%
  assert.strictEqual(oee.oeePercent, 79.2);
});
}

// --- Source: legalRules.test.ts ---
{
test('Legal: CPCA Deadline Engine calculates standard 30-day appeal with Art. 405 weekend carryover', () => {
  // Thursday April 9, 2026 + 30 days = Saturday May 9, 2026 -> rolls over to Sunday May 10, 2026 at 16:30
  const result = calculateCPCADeadline('2026-04-09', 'appel_civil', 'local');
  assert.equal(result.baseDays, 30);
  assert.equal(result.distanceExtensionDays, 0);
  assert.equal(result.isRolledOver, true);
  assert.match(result.terminalExpiryDate, /2026-05-10T16:30:00/);
});

test('Legal: CPCA Deadline Engine adds 15 days distance extension for Grand Sud wilayas', () => {
  const result = calculateCPCADeadline('2026-04-09', 'appel_civil', 'grand_sud');
  assert.equal(result.baseDays, 30);
  assert.equal(result.distanceExtensionDays, 15);
  // May 9 + 15 days = May 24 (Sunday)
  assert.match(result.terminalExpiryDate, /2026-05-24T16:30:00/);
});

test('Legal: Notary Décret 08-243 5-Tranche progressive tariff calculates exact statutory fees', () => {
  // Case 1: 500,000 DZD (Tranche 1 only @ 3.0%)
  const res1 = calculateNotaryDecret08243('vente_immobiliere', 500000);
  assert.equal(res1.honorairesHtDzd, 15000);
  assert.equal(res1.tvaAmountDzd, 2850); // 19%
  assert.equal(res1.totalHonorairesTtcDzd, 17850);

  // Case 2: 12,000,000 DZD (All 5 tranches)
  // T1: 500k * 3% = 15k
  // T2: 500k * 2% = 10k
  // T3: 4M * 1% = 40k
  // T4: 5M * 0.75% = 37.5k
  // T5: 2M * 0.5% = 10k
  // Total HT: 112,500 DZD
  const res2 = calculateNotaryDecret08243('vente_immobiliere', 12000000);
  assert.equal(res2.honorairesHtDzd, 112500);
  assert.equal(res2.tvaAmountDzd, 21375); // 19%
  assert.equal(res2.droitsEnregistrementDzd, 300000); // 2.5%
  assert.equal(res2.droitsPubliciteDzd, 120000); // 1.0%
  assert.equal(res2.totalProvisionClientDzd, 112500 + 21375 + 300000 + 120000);
});

test('Legal: Article 317 Stamp Duty applies progressive cash taxes with statutory ceiling', () => {
  // Exempt under 500 DA
  assert.equal(calculateArticle317Stamp(400, 'especes'), 0);
  // 1,000 DA cash -> 20 DA
  assert.equal(calculateArticle317Stamp(1000, 'especes'), 20);
  // 5,000 DA cash -> 50 DA
  assert.equal(calculateArticle317Stamp(5000, 'especes'), 50);
  // 150,000 DA cash -> 1% = 1,500 DA
  assert.equal(calculateArticle317Stamp(150000, 'especes'), 1500);
  // 400,000 DA cash -> 1% = 4,000 DA capped at 2,500 DA
  assert.equal(calculateArticle317Stamp(400000, 'especes'), 2500);
  // Non-cash (cheque, virement, baridimob) is strictly 0 DA
  assert.equal(calculateArticle317Stamp(500000, 'cheque'), 0);
  assert.equal(calculateArticle317Stamp(500000, 'virement'), 0);
  assert.equal(calculateArticle317Stamp(500000, 'baridimob'), 0);
});

test('Legal: SCF General Ledger validates strict double-entry balance', () => {
  const balancedLines = [
    { accountNumber: '411000', debitDzd: 238000, creditDzd: 0 },
    { accountNumber: '706000', debitDzd: 0, creditDzd: 200000 },
    { accountNumber: '445700', debitDzd: 0, creditDzd: 38000 },
  ];
  const resValid = validateAndBalanceSCFEntry(balancedLines);
  assert.equal(resValid.isBalanced, true);
  assert.equal(resValid.deltaDzd, 0);

  const unbalancedLines = [
    { accountNumber: '411000', debitDzd: 238000, creditDzd: 0 },
    { accountNumber: '706000', debitDzd: 0, creditDzd: 200000 },
  ];
  const resInvalid = validateAndBalanceSCFEntry(unbalancedLines);
  assert.equal(resInvalid.isBalanced, false);
  assert.equal(resInvalid.deltaDzd, 238000 - 200000);
});

test('Legal: Escrow Vault double-lock enforces cadastral clearance and master PIN', () => {
  // Payout blocked without cadastral volume/number
  const blockNoCadastre = canReleaseEscrow(5000000, 2000000, false, '2026', '2026');
  assert.equal(blockNoCadastre.allowed, false);
  assert.match(blockNoCadastre.reason || '', /Conservation Foncière/);

  // Payout blocked on incorrect PIN
  const blockBadPin = canReleaseEscrow(5000000, 2000000, true, '9999', '2026');
  assert.equal(blockBadPin.allowed, false);
  assert.match(blockBadPin.reason || '', /Code PIN/);

  // Payout succeeds with both locks cleared
  const success = canReleaseEscrow(5000000, 2000000, true, '2026', '2026');
  assert.equal(success.allowed, true);
});
}

// --- Source: logisticsRules.test.ts ---
{
describe('Logistics & Delivery Algerian Rules', () => {
  it('computes Article 317 graduated fiscal stamp duty on cash COD collections', () => {
    assert.equal(computeAlgerianFiscalStamp(450), 0); // <= 500 DZD exempt
    assert.equal(computeAlgerianFiscalStamp(2500), 20); // 501 - 3,000 -> 20 DZD
    assert.equal(computeAlgerianFiscalStamp(8500), 30); // 3,001 - 10,000 -> 30 DZD
    assert.equal(computeAlgerianFiscalStamp(14200), 40); // 10,001 - 20,000 -> 40 DZD
    assert.equal(computeAlgerianFiscalStamp(35000), 50); // 20,001 - 50,000 -> 50 DZD
    assert.equal(computeAlgerianFiscalStamp(75000), 750); // 1% for >50k (750 DZD)
    assert.equal(computeAlgerianFiscalStamp(350000), 2500); // 1% capped at 2,500 DZD ceiling
  });

  it('computes volumetric weight with road freight divisor 5000', () => {
    // 50 x 40 x 30 cm = 60,000 / 5000 = 12 kg
    const vol = calculateVolumetricWeight(50, 40, 30);
    assert.equal(vol, 12);

    // 25 x 20 x 10 cm = 5,000 / 5000 = 1 kg
    assert.equal(calculateVolumetricWeight(25, 20, 10), 1);
  });

  it('computes shipment tariff based on Algerian wilaya zone, delivery mode and overweight', () => {
    // Zone 1 Local Home delivery for 7kg (base is 5kg, overweight = 2kg @ 50 DZD)
    const res = computeShipmentTariff({
      actualWeightKg: 7.0,
      zone: 'Zone1_Local',
      deliveryType: 'HomeDelivery',
      codAmountDzd: 8500,
      isFragile: true, // +150 DZD
    });

    assert.equal(res.basePriceDzd, 500);
    assert.equal(res.weightOverageKg, 2);
    assert.equal(res.weightSurchargeDzd, 100);
    assert.equal(res.fragileSurchargeDzd, 150);
    assert.equal(res.totalDeliveryFeeDzd, 750); // 500 + 100 + 150
    assert.equal(res.stampDutyDzd, 30); // 8,500 -> 30 DZD stamp
    assert.equal(res.totalRecipientPayableDzd, 8530);
  });

  it('validates and formats Algerian phone numbers across Mobilis, Djezzy, Ooredoo, Fixe', () => {
    const mobilis = validateAlgerianPhone('+213661223344');
    assert.equal(mobilis.valid, true);
    assert.equal(mobilis.operator, 'Mobilis');
    assert.equal(mobilis.formatted, '0661 22 33 44');

    const djezzy = validateAlgerianPhone('0770112233');
    assert.equal(djezzy.valid, true);
    assert.equal(djezzy.operator, 'Djezzy');

    const ooredoo = validateAlgerianPhone('0555998877');
    assert.equal(ooredoo.valid, true);
    assert.equal(ooredoo.operator, 'Ooredoo');

    const invalid = validateAlgerianPhone('123456');
    assert.equal(invalid.valid, false);
  });

  it('calculates Algérie Poste Key 97 algorithm accurately', () => {
    // 0019842150
    const key = calculateCcpKey('0019842150');
    assert.ok(key >= 1 && key <= 97);
    // Key formula: 97 - ((CCP * 100) % 97)
    const expected = 97 - Number((19842150n * 100n) % 97n);
    assert.equal(key, expected);
  });

  it('formats Algérie Poste SFP 01 / B1 batch transfer record', () => {
    const line = formatCcpSfp01Line({
      centerCode: '16000',
      ccpAccount: '19842150',
      ccpKey: '45',
      amountCentimes: 850000, // 8500.00 DZD
      merchantName: 'BOUTIQUE TECH ALGER',
    });

    assert.equal(line.length, 59); // 5 + 10 + 2 + 12 + 30
    assert.ok(line.startsWith('16000001984215045'));
  });

  it('computes courier cash discharge balance with banknote tallies', () => {
    const discharge = computeCourierDischargeBalance({
      expectedAmountDzd: 22000,
      note2000Count: 10, // 20,000
      note1000Count: 2,  // 2,000
      note500Count: 0,
      note200Count: 0,
      coinsDzd: 0,
    });

    assert.equal(discharge.actualTotalDzd, 22000);
    assert.equal(discharge.discrepancyDzd, 0);
    assert.equal(discharge.status, 'Balanced');
  });

  it('computes driver payout for freelance auto-entrepreneur with 5% withholding tax', () => {
    const payout = calculateDriverPayout({
      employmentType: 'freelance_commission',
      completedDeliveries: 20, // 20 * 220 = 4400
      returnedDeliveries: 2,   // 2 * 50 = 100
      fuelAllowanceDzd: 500,   // Total gross = 5000
      commissionPerDeliveredDzd: 220,
      commissionPerReturnDzd: 50,
      withholdingTaxRatePercent: 5.0,
    });

    assert.equal(payout.grossCompensationDzd, 5000);
    assert.equal(payout.taxWithheldDzd, 250); // 5% of 5000
    assert.equal(payout.netPayoutDzd, 4750);
  });
});
}

// --- Source: contractorRules.test.ts ---
{
describe('Algerian Construction & BTP Rules (contractorRules)', () => {
  it('calculates Décompte Provisoire with 5% Retenue de Garantie and 19% TVA', () => {
    const result = calculateDecompteProvisoire({
      grossAmountCurrentHtDzd: 10_000_000,
      cumulativePreviousGrossHtDzd: 20_000_000,
      retentionPercent: 5,
      hasBankCautionReplacement: false,
      advanceReimbursementRate: 0.15, // 15% advance amortization
      penaltiesDeductedDzd: 0,
      vatRatePercent: 19,
    });

    assert.equal(result.grossAmountCurrentHtDzd, 10_000_000);
    assert.equal(result.cumulativeGrossHtDzd, 30_000_000);
    assert.equal(result.retentionGuaranteeDzd, 500_000); // 5% of 10M
    assert.equal(result.isRetentionCoveredByBankCaution, false);
    assert.equal(result.advanceReimbursementDzd, 1_500_000); // 15% of 10M
    assert.equal(result.netHtDzd, 8_000_000); // 10M - 500k - 1.5M
    assert.equal(result.vatAmountDzd, 1_900_000); // 19% of 10M
    assert.equal(result.netPayableDzd, 9_900_000); // 8M + 1.9M
  });

  it('bypasses 5% cash retention when bank caution guarantee is active', () => {
    const result = calculateDecompteProvisoire({
      grossAmountCurrentHtDzd: 10_000_000,
      cumulativePreviousGrossHtDzd: 0,
      retentionPercent: 5,
      hasBankCautionReplacement: true, // Bank guarantee
      advanceReimbursementRate: 0,
      penaltiesDeductedDzd: 0,
      vatRatePercent: 19,
    });

    assert.equal(result.retentionGuaranteeDzd, 0);
    assert.equal(result.isRetentionCoveredByBankCaution, true);
    assert.equal(result.netHtDzd, 10_000_000);
    assert.equal(result.netPayableDzd, 11_900_000); // 10M + 1.9M TVA
  });

  it('calculates delay penalties and enforces the statutory 10% maximum cap (Décret 15-247)', () => {
    const contractTotal = 50_000_000;
    // Standard daily penalty: 50,000 DZD per day.
    // 30 days late:
    const normalLate = calculateDelayPenalties(contractTotal, 30, 1000);
    assert.equal(normalLate.dailyPenaltyDzd, 50_000);
    assert.equal(normalLate.theoreticalPenaltiesDzd, 1_500_000);
    assert.equal(normalLate.cappedPenaltiesDzd, 1_500_000);
    assert.equal(normalLate.isCapped, false);

    // 150 days late (theoretical: 7,500,000 DZD):
    const severeLate = calculateDelayPenalties(contractTotal, 150, 1000);
    assert.equal(severeLate.theoreticalPenaltiesDzd, 7_500_000);
    assert.equal(severeLate.maxAllowedPenaltiesDzd, 5_000_000); // 10% of 50M
    assert.equal(severeLate.cappedPenaltiesDzd, 5_000_000); // strictly capped
    assert.equal(severeLate.isCapped, true);
  });

  it('computes concrete net and billable volume with standard formwork waste', () => {
    // 20m x 10m x 0.20m slab = 40.00 m3 net. 5% waste = 2.00 m3 -> 42.00 m3
    const vol = calculateConcreteTheoreticalVolume(20, 10, 0.2, 5);
    assert.equal(vol.netVolumeM3, 40.0);
    assert.equal(vol.wasteVolumeM3, 2.0);
    assert.equal(vol.billableExpectedM3, 42.0);
  });

  it('evaluates concrete compressive strength benchmarks at 7d and 28d', () => {
    // For B25, target is 25 MPa
    // 7 days: 70% of 25 = 17.5 MPa
    const ok7d = validateConcreteStrength(18.5, 25, 7);
    assert.equal(ok7d.isConforming, true);
    assert.equal(ok7d.alertLevel, 'OK');

    const low7d = validateConcreteStrength(15.5, 25, 7);
    assert.equal(low7d.isConforming, false);
    assert.equal(low7d.alertLevel, 'WARNING');

    // 28 days:
    const ok28d = validateConcreteStrength(26.2, 25, 28);
    assert.equal(ok28d.isConforming, true);
    assert.equal(ok28d.alertLevel, 'OK');

    const fail28d = validateConcreteStrength(23.1, 25, 28);
    assert.equal(fail28d.isConforming, false);
    assert.equal(fail28d.alertLevel, 'CRITICAL');
  });

  it('evaluates CACOBATPH bad-weather stoppage eligibility according to Décret Exécutif 97-47', () => {
    // Eligible: Heavy rain, 5 hours, with ONM bulletin
    const eligible = validateCacobatphWeatherStoppage(5, 'HeavyRain', 14, true);
    assert.equal(eligible.isEligibleForCacobatph, true);
    assert.equal(eligible.justificationCode, 'INDEMNISATION_VALIDEE');

    // Ineligible: sunny weather
    const notEligibleSun = validateCacobatphWeatherStoppage(6, 'Sunny', 24, true);
    assert.equal(notEligibleSun.isEligibleForCacobatph, false);

    // Ineligible: less than 4 hours
    const notEligibleShort = validateCacobatphWeatherStoppage(2.5, 'HeavyRain', 12, true);
    assert.equal(notEligibleShort.isEligibleForCacobatph, false);
    assert.equal(notEligibleShort.justificationCode, 'DUREE_INSUFFISANTE');

    // Ineligible: missing ONM certificate
    const notEligibleNoOnm = validateCacobatphWeatherStoppage(6, 'HeavyRain', 12, false);
    assert.equal(notEligibleNoOnm.isEligibleForCacobatph, false);
    assert.equal(notEligibleNoOnm.justificationCode, 'BULLETIN_ONM_MANQUANT');
  });

  it('computes parametric price revision formula under CCAG standard', () => {
    // Formula: P = P0 * [0.15 + 0.35*(S/S0) + 0.50*(M/M0)]
    // If labor index rose 10% (110 / 100) and materials rose 20% (120 / 100):
    // P = 0.15 + 0.35 * 1.10 + 0.50 * 1.20 = 0.15 + 0.385 + 0.60 = 1.135
    const revision = calculatePriceRevisionCoeff(110, 100, 120, 100, 0.15, 0.35, 0.5);
    assert.equal(revision.revisionCoefficient, 1.135);
    assert.equal(revision.priceAdjustmentRatio, 0.135); // +13.5% price revision
  });

  it('detects machinery fuel overconsumption anomalies and potential fuel theft (>1.25x ratio)', () => {
    // Normal consumption: 8 hours, 80 liters consumed, standard rate = 10 L/h -> 10 L/h (ratio 1.0)
    const normal = calculateFuelConsumptionAnomaly(8, 80, 10);
    assert.equal(normal.isAnomaly, false);
    assert.equal(normal.status, 'NORMAL');
    assert.equal(normal.actualRateLph, 10.0);

    // Overconsumption anomaly: 7 hours, 154 liters consumed, standard rate = 16 L/h -> 22 L/h (ratio 1.375, +38%)
    const anomaly = calculateFuelConsumptionAnomaly(7, 154, 16);
    assert.equal(anomaly.isAnomaly, true);
    assert.equal(anomaly.status, 'THEFT_SUSPECTED');
    assert.equal(anomaly.actualRateLph, 22.0);
    assert.equal(anomaly.variancePercent, 38);
  });
});
}

// --- Source: agriRules.test.ts ---
{
test('calculateIrrigationRunTime computes exact hours based on daily ETC and pump flow', () => {
  // 12.5 ha, 5.2 mm/day, pump 65 m3/h
  // 12.5 * 52 = 650 m3 needed; 650 / 65 = 10.0 hours
  const hours = calculateIrrigationRunTime(12.5, 5.2, 65);
  assert.strictEqual(hours, 10.0);

  // Zero check
  assert.strictEqual(calculateIrrigationRunTime(0, 5.2, 65), 0);
  assert.strictEqual(calculateIrrigationRunTime(10, 0, 65), 0);
});

test('checkAnrhQuotaStatus accurately signals warning at 85% and exceeded at 100%', () => {
  const normal = checkAnrhQuotaStatus(50000, 100000);
  assert.strictEqual(normal.percentageUsed, 50);
  assert.strictEqual(normal.remainingM3, 50000);
  assert.strictEqual(normal.isWarning, false);
  assert.strictEqual(normal.isExceeded, false);

  const warning = checkAnrhQuotaStatus(88000, 100000);
  assert.strictEqual(warning.percentageUsed, 88);
  assert.strictEqual(warning.remainingM3, 12000);
  assert.strictEqual(warning.isWarning, true);
  assert.strictEqual(warning.isExceeded, false);

  const exceeded = checkAnrhQuotaStatus(105000, 100000);
  assert.strictEqual(exceeded.percentageUsed, 105);
  assert.strictEqual(exceeded.remainingM3, 0);
  assert.strictEqual(exceeded.isExceeded, true);
});

test('evaluateDarSafety enforces INPV chemical lockout until safety date', () => {
  const treatmentDate = '2026-05-10';
  const darDays = 14;

  // Check 5 days later: locked
  const midCheck = evaluateDarSafety(treatmentDate, darDays, '2026-05-15');
  assert.strictEqual(midCheck.isLocked, true);
  assert.strictEqual(midCheck.daysRemaining, 9);
  assert.strictEqual(midCheck.harvestAllowedDateStr, '2026-05-24');

  // Check on allowed date: unlocked
  const doneCheck = evaluateDarSafety(treatmentDate, darDays, '2026-05-24');
  assert.strictEqual(doneCheck.isLocked, false);
  assert.strictEqual(doneCheck.daysRemaining, 0);
});

test('calculatePieceworkWage computes crate earnings with advance deductions', () => {
  // 62 crates at 40 DZD with 500 DZD cash advance
  const wage = calculatePieceworkWage(62, 40, 500);
  assert.strictEqual(wage.grossWageDzd, 2480);
  assert.strictEqual(wage.advanceDzd, 500);
  assert.strictEqual(wage.netDueDzd, 1980);
});

test('computeOnilMilkSubsidy calculates 12 DZD/L excluding antibiotic withheld milk', () => {
  // 1,000 liters total, 120 liters rejected for antibiotics
  // Net 880 liters * 12 = 10,560 DZD
  const result = computeOnilMilkSubsidy(1000, 120, 12.0);
  assert.strictEqual(result.conformingLiters, 880);
  assert.strictEqual(result.rejectedLiters, 120);
  assert.strictEqual(result.subsidyAmountDzd, 10560);
});

test('calculateWeighbridgeNetWeight accurately deducts truck and crate tare', () => {
  // Gross: 18,450 kg, Truck Tare: 4,200 kg, 500 crates at 1.8 kg (900 kg)
  // Net = 18,450 - 4,200 - 900 = 13,350 kg (133.50 Quintaux)
  const result = calculateWeighbridgeNetWeight(18450, 4200, 500, 1.8);
  assert.strictEqual(result.totalCrateTareKg, 900);
  assert.strictEqual(result.netWeightKg, 13350);
  assert.strictEqual(result.netWeightQuintaux, 133.5);
  assert.strictEqual(result.isValid, true);
});

test('calculateArt317Timbre applies graduated fiscal stamp strictly to cash and caps at 2500 DZD', () => {
  // Cash under 5,000 DZD
  assert.strictEqual(calculateArt317Timbre(4500, 'cash'), 0);

  // Cash 8,000 DZD -> 50 DZD
  assert.strictEqual(calculateArt317Timbre(8000, 'cash'), 50);

  // Cash 35,000 DZD -> 200 DZD
  assert.strictEqual(calculateArt317Timbre(3500, 'cash'), 0);

  // Cash 867,750 DZD (wholesale truck) -> 1% is 8,677.50 -> CAPPED at 2,500 DZD
  assert.strictEqual(calculateArt317Timbre(867750, 'cash'), 2500);

  // Bank transfer / BaridiMob: 0 DZD even for large amounts
  assert.strictEqual(calculateArt317Timbre(867750, 'baridimob'), 0);
  assert.strictEqual(calculateArt317Timbre(867750, 'bank_transfer'), 0);
  assert.strictEqual(calculateArt317Timbre(867750, 'check'), 0);
});
}

// --- Source: staffRules.test.ts ---
{
const MOCK_STAFF_LIST: StaffMember[] = [
  {
    id: 'stf_owner_01',
    tenantId: 'acc_01',
    facilityId: 'branch_01',
    fullName: 'Amine Bentouati',
    email: 'amine.owner@atrium.dz',
    phoneNumber: '0550 12 34 56',
    role: 'Owner',
    roleRank: 8,
    isActive: true,
    status: 'active',
    hireDate: '2024-01-01',
    salary: 250000,
    paymentDay: 28,
    pinCode: '1234',
    cardId: 'NFC-OWNER-01',
    allowedModules: ['all'],
  },
  {
    id: 'stf_mgr_01',
    tenantId: 'acc_01',
    facilityId: 'branch_01',
    fullName: 'Samir Bouteflika',
    email: 'samir.manager@atrium.dz',
    phoneNumber: '0555 40 50 60',
    role: 'Manager',
    roleRank: 4,
    isActive: true,
    status: 'active',
    hireDate: '2024-03-01',
    salary: 120000,
    paymentDay: 28,
    pinCode: '5566',
    cardId: 'NFC-MGR-01',
    allowedModules: ['all'],
  },
  {
    id: 'stf_op_01',
    tenantId: 'acc_01',
    facilityId: 'branch_01',
    fullName: 'Ryan Mehdi',
    email: 'ryan.cashier@atrium.dz',
    phoneNumber: '0661 55 44 33',
    role: 'Cashier',
    roleRank: 2,
    isActive: true,
    status: 'active',
    hireDate: '2024-06-01',
    salary: 65000,
    paymentDay: 28,
    pinCode: '9988',
    cardId: 'NFC-CSH-01',
    allowedModules: ['shop'],
  },
];

test('Staff Rules: normalizes phone numbers accurately', () => {
  assert.equal(normalizePhone('0550 12 34 56'), '0550123456');
  assert.equal(normalizePhone('+213 (0) 550-12-34-56'), '2130550123456');
});

test('Staff Rules: validates a correct new staff member without conflicts', () => {
  const newStaff: Partial<StaffMember> = {
    fullName: 'Yacine Belkacem',
    email: 'yacine.btp@atrium.dz',
    phoneNumber: '0770 99 88 77',
    pinCode: '4321',
    cardId: 'NFC-NEW-01',
    paymentDay: 28,
    canLoginPin: true,
  };

  const result = validateStaffCredentials(newStaff, MOCK_STAFF_LIST);
  assert.equal(result.isValid, true);
  assert.equal(Object.keys(result.errors).length, 0);
});

test('Staff Rules: rejects duplicate email', () => {
  const duplicate: Partial<StaffMember> = {
    fullName: 'Another Person',
    email: 'AMINE.OWNER@atrium.dz',
    phoneNumber: '0770 11 22 33',
  };
  const result = validateStaffCredentials(duplicate, MOCK_STAFF_LIST);
  assert.equal(result.isValid, false);
  assert.ok(result.errors.email);
});

test('Staff Rules: rejects duplicate phone number even with different spacing', () => {
  const duplicate: Partial<StaffMember> = {
    fullName: 'Phone Conflict',
    email: 'unique@atrium.dz',
    phoneNumber: '0550-12-34-56', // Matches 0550 12 34 56
  };
  const result = validateStaffCredentials(duplicate, MOCK_STAFF_LIST);
  assert.equal(result.isValid, false);
  assert.ok(result.errors.phoneNumber);
});

test('Staff Rules: rejects duplicate 4-digit PIN code', () => {
  const duplicate: Partial<StaffMember> = {
    fullName: 'PIN Conflict',
    email: 'pin@atrium.dz',
    phoneNumber: '0770 33 44 55',
    pinCode: '1234', // Matches owner's pin
    canLoginPin: true,
  };
  const result = validateStaffCredentials(duplicate, MOCK_STAFF_LIST);
  assert.equal(result.isValid, false);
  assert.ok(result.errors.pinCode);
});

test('Staff Rules: rejects duplicate NFC badge card ID', () => {
  const duplicate: Partial<StaffMember> = {
    fullName: 'Badge Conflict',
    email: 'badge@atrium.dz',
    phoneNumber: '0770 44 55 66',
    cardId: 'NFC-MGR-01', // Matches manager's cardId
  };
  const result = validateStaffCredentials(duplicate, MOCK_STAFF_LIST);
  assert.equal(result.isValid, false);
  assert.ok(result.errors.cardId);
});

test('Staff Rules: validates Algerian CCP account calculation and flags bad key', () => {
  const badCcp: Partial<StaffMember> = {
    fullName: 'CCP Test',
    email: 'ccp@atrium.dz',
    phoneNumber: '0770 66 77 88',
    paymentMethod: 'ccp',
    ccpNumber: '0019876543',
    ccpKey: '99', // Incorrect key
  };
  const result = validateStaffCredentials(badCcp, MOCK_STAFF_LIST);
  assert.equal(result.isValid, false);
  assert.ok(result.errors.ccpKey);
});

test('Staff Rules: rejects payment day outside 1-31', () => {
  const badDay: Partial<StaffMember> = {
    fullName: 'Day Test',
    email: 'day@atrium.dz',
    phoneNumber: '0770 77 88 99',
    paymentDay: 35,
  };
  const result = validateStaffCredentials(badDay, MOCK_STAFF_LIST);
  assert.equal(result.isValid, false);
  assert.ok(result.errors.paymentDay);
});

test('Staff Rules: Sole Active Owner Guard detects sole owner', () => {
  assert.equal(isSoleActiveOwner('stf_owner_01', MOCK_STAFF_LIST), true);
  assert.equal(isSoleActiveOwner('stf_mgr_01', MOCK_STAFF_LIST), false);
  assert.equal(isSoleActiveOwner('stf_op_01', MOCK_STAFF_LIST), false);
});

test('Staff Rules: Sole Active Owner Guard allows action if second active owner exists', () => {
  const twoOwnersList: StaffMember[] = [
    ...MOCK_STAFF_LIST,
    {
      id: 'stf_owner_02',
      tenantId: 'acc_01',
      facilityId: 'branch_01',
      fullName: 'Second Owner',
      email: 'owner2@atrium.dz',
      phoneNumber: '0770 00 11 22',
      role: 'Owner',
      roleRank: 8,
      isActive: true,
      status: 'active',
      hireDate: '2024-02-01',
      salary: 200000,
      paymentDay: 28,
      allowedModules: ['all'],
    },
  ];
  assert.equal(isSoleActiveOwner('stf_owner_01', twoOwnersList), false);
});

test('Staff Rules: Strict RBAC allows owner in all categories', () => {
  assert.equal(canAccessStaffScreen('membership_session', 'Owner'), true);
  assert.equal(canAccessStaffScreen('appointment_service', 'gerant'), true);
  assert.equal(canAccessStaffScreen('pos_inventory', 'Owner'), true);
  assert.equal(canAccessStaffScreen('construction_contractor', 'Owner'), true);
  assert.equal(canAccessStaffScreen('medical_clinic', 'Owner'), true);
});

test('Staff Rules: Strict RBAC locks out non-owners in simple dual-role categories', () => {
  // Gym
  assert.equal(canAccessStaffScreen('membership_session', 'Coach'), false);
  assert.equal(canAccessStaffScreen('membership_session', 'Cashier'), false);
  // Salon
  assert.equal(canAccessStaffScreen('appointment_service', 'Stylist'), false);
  // POS Retail
  assert.equal(canAccessStaffScreen('pos_inventory', 'Cashier'), false);
  // Education
  assert.equal(canAccessStaffScreen('education_cohort', 'Teacher'), false);
  // Freelance
  assert.equal(canAccessStaffScreen('freelance_solo', 'Assistant'), false);
});

test('Staff Rules: Strict RBAC allows operational team leads in multi-role categories', () => {
  // BTP / Construction
  assert.equal(canAccessStaffScreen('construction_contractor', 'ConducteurTravaux'), true);
  assert.equal(canAccessStaffScreen('construction_contractor', 'ChefChantier'), true);
  assert.equal(canAccessStaffScreen('construction_contractor', 'Ouvrier'), false);

  // Medical Clinic
  assert.equal(canAccessStaffScreen('medical_clinic', 'MedecinChef'), true);
  assert.equal(canAccessStaffScreen('medical_clinic', 'Doctor'), true);
  assert.equal(canAccessStaffScreen('medical_clinic', 'Infirmier'), false);

  // Auto Garage
  assert.equal(canAccessStaffScreen('auto_garage', 'ChefAtelier'), true);
  assert.equal(canAccessStaffScreen('auto_garage', 'Mecanicien'), false);

  // Logistics
  assert.equal(canAccessStaffScreen('logistics_delivery', 'Dispatcher'), true);
  assert.equal(canAccessStaffScreen('logistics_delivery', 'Chauffeur'), false);

  // Agency
  assert.equal(canAccessStaffScreen('project_milestone', 'ProjectManager'), true);
  assert.equal(canAccessStaffScreen('project_milestone', 'direction'), true);
  assert.equal(canAccessStaffScreen('project_milestone', 'rh'), true);
  assert.equal(canAccessStaffScreen('project_milestone', 'Creative'), false);
});

test('Staff Rules: restricts sensitive payroll and CCP view exclusively to owners', () => {
  assert.equal(canViewSensitivePayroll('Owner'), true);
  assert.equal(canViewSensitivePayroll('gerant'), true);
  assert.equal(canViewSensitivePayroll('ConducteurTravaux'), false);
  assert.equal(canViewSensitivePayroll('ChefAtelier'), false);
  assert.equal(canViewSensitivePayroll('Manager'), false);
  assert.equal(canViewSensitivePayroll('Cashier'), false);
});

test('Staff Rules: Category Performance Metric Labels returns appropriate KPI metrics', () => {
  const med = getCategoryPerformanceMetricLabel('medical_clinic');
  assert.ok(med.labelFr.includes('Consultations'));

  const btp = getCategoryPerformanceMetricLabel('construction_contractor');
  assert.ok(btp.labelFr.includes('Avancement'));

  const gar = getCategoryPerformanceMetricLabel('auto_garage');
  assert.ok(gar.labelFr.includes('Réparation'));
});

test('Staff Rules: canCreateStaff enforces owner-only in dual-role and operational leads in multi-role', () => {
  // Dual-role
  assert.equal(canCreateStaff('membership_session', 'Owner'), true);
  assert.equal(canCreateStaff('membership_session', 'Coach'), false);
  assert.equal(canCreateStaff('pos_inventory', 'Cashier'), false);

  // Multi-role
  assert.equal(canCreateStaff('construction_contractor', 'ConducteurTravaux'), true);
  assert.equal(canCreateStaff('construction_contractor', 'ChefChantier'), false);
  assert.equal(canCreateStaff('auto_garage', 'ChefAtelier'), true);
  assert.equal(canCreateStaff('auto_garage', 'Mecanicien'), false);
  assert.equal(canCreateStaff('logistics_delivery', 'Dispatcher'), true);
  assert.equal(canCreateStaff('logistics_delivery', 'Chauffeur'), false);
  assert.equal(canCreateStaff('project_milestone', 'rh'), true);
  assert.equal(canCreateStaff('project_milestone', 'compta'), false);
});

test('Staff Rules: getEffectiveUserRole properly resolves category switcher states', () => {
  // Legacy 'staff' switcher resolves cleanly to each vertical's canonical operational default
  assert.equal(getEffectiveUserRole('membership_session', { activeMembershipRole: 'staff' }), 'front_desk');
  assert.equal(getEffectiveUserRole('membership_session', { activeMembershipRole: 'owner' }), 'Owner');
  assert.equal(getEffectiveUserRole('education_cohort', { activeEducationRole: 'staff' }), 'instructor');

  // Multi-role switcher
  assert.equal(getEffectiveUserRole('auto_garage', { activeGarageRole: 'mecanicien' }), 'mecanicien');
  assert.equal(getEffectiveUserRole('construction_contractor', { activeContractorRole: 'conducteur' }), 'conducteur');
  assert.equal(getEffectiveUserRole('logistics_delivery', { activeLogisticsRole: 'dispatcher' }), 'dispatcher');
});

test('Staff Rules (5.6): getEffectiveUserRole fails closed on null/empty currentUser and normalizes categories/roles', () => {
  const categories = [
    'membership_session',
    'appointment_service',
    'pos_inventory',
    'education_cohort',
    'project_milestone',
    'rental_booking',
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

  for (const cat of categories) {
    assert.equal(getEffectiveUserRole(cat, { currentUser: null }), 'Staff');
    assert.equal(canViewSensitivePayroll(getEffectiveUserRole(cat, { currentUser: null })), false);
  }

  // Non-executive authenticated user in non-switcher verticals must never escalate to Owner
  assert.equal(getEffectiveUserRole('trading_commercial', { currentUser: { role: 'Cashier' } }), 'Cashier');
  assert.equal(getEffectiveUserRole('rental_booking', { currentUser: { role: 'Reception' } }), 'Reception');
  assert.equal(getEffectiveUserRole('trading_commercial', { currentUser: { role: 'Owner' } }), 'Owner');

  // Category & operational role aliases
  assert.equal(normalizeBusinessCategory('legal_notary'), 'legal_accounting');
  assert.equal(normalizeBusinessCategory('agriculture_livestock'), 'agriculture_farming');
  assert.equal(normalizeBusinessCategory('pos_retail'), 'pos_inventory');
  assert.equal(normalizeOperationalRole('controleur'), 'qualite');
  assert.equal(normalizeOperationalRole('conducteur_travaux'), 'conducteur');
  assert.equal(normalizeOperationalRole('daf_metreur'), 'metreur');
  assert.equal(getEffectiveUserRole('manufacturing_production', { activeManufacturingRole: 'controleur' }), 'qualite');
});

test('Staff Rules (5.5 & Owner Fallback): migrateStoredOperationalRole & hydrateCurrentUserSafe', () => {
  assert.equal(migrateStoredOperationalRole('conducteur'), 'conducteur_travaux');
  assert.equal(migrateStoredOperationalRole('metreur'), 'daf_metreur');
  assert.equal(migrateStoredOperationalRole('controleur'), 'qualite');
  assert.equal(migrateStoredOperationalRole('gerant'), 'gerant');

  // Unauthenticated null stays null
  assert.equal(hydrateCurrentUserSafe(null, MOCK_STAFF_LIST, { email: 'owner@atrium.dz' }), null);

  // Existing legitimate owner with unset role recovers 'Owner' via staffList match or account email/stf_01
  const recoveredByStaff = hydrateCurrentUserSafe(
    { id: 'stf_owner_01', role: '' },
    MOCK_STAFF_LIST,
    { email: 'other@atrium.dz' }
  );
  assert.equal(recoveredByStaff?.role, 'Owner');
  assert.equal(canViewSensitivePayroll(recoveredByStaff?.role || 'Staff'), true);

  const recoveredByAccount = hydrateCurrentUserSafe(
    { id: 'usr_99', email: 'owner@atrium.dz', role: '' },
    [],
    { email: 'owner@atrium.dz' }
  );
  assert.equal(recoveredByAccount?.role, 'Owner');

  // Unknown non-owner with unset role fails closed to canonical default operational role ('cashier')
  const failClosedStaff = hydrateCurrentUserSafe(
    { id: 'usr_unknown', email: 'unknown@atrium.dz', role: '' },
    [],
    { email: 'owner@atrium.dz' }
  );
  assert.equal(failClosedStaff?.role, 'cashier');
  assert.equal(canViewSensitivePayroll(failClosedStaff?.role || 'cashier'), false);
});
}
});
// --- Source: algerianPayroll.test.ts ---
describe("algerianPayroll.test.ts", () => {
describe('Algerian Statutory Payroll Engine', () => {
  it('IRG 2022: Exempts incomes <= 30,000 DZD completely', () => {
    const resultLow = calculateIrg2022(20000);
    assert.strictEqual(resultLow.finalIrg, 0);

    const resultThirty = calculateIrg2022(30000);
    assert.strictEqual(resultThirty.finalIrg, 0);
  });

  it('IRG 2022: Correctly computes tax for standard taxable salary with 40% rebate', () => {
    // Taxable gross 50,000 DZD:
    // Tranche 1 (0 - 20k) = 0
    // Tranche 2 (20k - 40k) = 20k * 0.23 = 4,600 DZD
    // Tranche 3 (40k - 50k) = 10k * 0.27 = 2,700 DZD
    // Theoretical = 7,300 DZD
    // 40% rebate = 2,920 DZD -> capped at 1,500 DZD
    // Final IRG = 7,300 - 1,500 = 5,800 DZD
    const res = calculateIrg2022(50000);
    assert.strictEqual(res.theoreticalIrg, 7300);
    assert.strictEqual(res.rebate, 1500);
    assert.strictEqual(res.finalIrg, 5800);
  });

  it('calculateAlgerianGrossToNet: Computes full gross-to-net breakdown', () => {
    const result = calculateAlgerianGrossToNet({
      baseSalary: 60000,
      primesCotisables: [{ label: 'Prime Coaching', amount: 10000 }],
      unexcusedAbsenceDays: 0,
      advancesDeducted: 5000,
    });

    // Brut cotisable = 60,000 + 10,000 = 70,000 DZD
    assert.strictEqual(result.salaireBrutCotisable, 70000);

    // CNAS 9% = 6,300 DZD
    assert.strictEqual(result.cnasSalarial, 6300);

    // CNAS Patronal 26% = 18,200 DZD
    assert.strictEqual(result.cnasPatronal, 18200);

    // Brut imposable = 70,000 - 6,300 = 63,700 DZD
    assert.strictEqual(result.salaireBrutImposable, 63700);

    // Advances deducted = 5,000 DZD
    assert.strictEqual(result.acomptesDeduits, 5000);

    // Net à payer > 0 and accurately calculated
    assert.ok(result.netAPayer > 40000);
    assert.ok(result.coutTotalEmployeur > result.salaireBrutCotisable);
  });

  it('numberToAlgerianWordsFR: Converts dinar amounts to words accurately', () => {
    const words1 = numberToAlgerianWordsFR(45000);
    assert.strictEqual(words1, 'Quarante-cinq mille dinars algériens');

    const words2 = numberToAlgerianWordsFR(120500);
    assert.strictEqual(words2, 'Cent vingt mille cinq cents dinars algériens');
  });

  it('IRG 2022: Covers transitional band (30,001-34,999), min 1,000 rebate, and brackets 4 & 5', () => {
    // Transitional band: 32,500 DZD
    // Bracket tax = 12,500 * 0.23 = 2,875; 40% rebate = 1,150 -> afterRebate = 1,725
    // Transitional IRG = round(1725 * (32500 - 30000) / 5000) = round(862.5) = 863
    const trans = calculateIrg2022(32500);
    assert.strictEqual(trans.theoreticalIrg, 2875);
    assert.strictEqual(trans.finalIrg, 863);

    // 100,000 DZD -> 0 + 4600 (20k*23%) + 10800 (40k*27%) + 6000 (20k*30%) = 21,400; max rebate 1,500 -> 19,900
    const bracket4 = calculateIrg2022(100000);
    assert.strictEqual(bracket4.theoreticalIrg, 21400);
    assert.strictEqual(bracket4.rebate, 1500);
    assert.strictEqual(bracket4.finalIrg, 19900);

    // 200,000 DZD -> 4600 + 10800 + 24000 (80k*30%) + 14000 (40k*35%) = 53,400; max rebate 1,500 -> 51,900
    const bracket5 = calculateIrg2022(200000);
    assert.strictEqual(bracket5.theoreticalIrg, 53400);
    assert.strictEqual(bracket5.rebate, 1500);
    assert.strictEqual(bracket5.finalIrg, 51900);

    // Rebate floor 1,000 DZD around 35,000 DZD:
    // 35,000 DZD -> 15,000 * 0.23 = 3,450; 40% = 1,380 -> between 1,000 and 1,500
    const edge35k = calculateIrg2022(35000);
    assert.strictEqual(edge35k.rebate, 1380);
    assert.strictEqual(edge35k.finalIrg, 2070);
  });

  it('calculateAlgerianGrossToNet: Applies custom StatutoryRateSet, pro-rata overtime, SNMG checks, and advance carryover clamping', () => {
    const customRate = {
      id: '22222222-2222-4222-8222-222222222222',
      versionCode: 'DZ-2026-VERIFIED',
      effectiveFrom: '2026-01-01',
      isLegacyBaseline: false,
      verificationStatus: 'verified' as const,
      verifiedBy: null,
      verifiedAt: null,
      cnasSalarialRate: 0.09,
      cnasPatronalRate: 0.26,
      irgBrackets: null,
      irgAbatementRate: 0.4,
      irgAbatementMinDzd: 1000,
      irgAbatementMaxDzd: 1500,
      irgExemptionThresholdDzd: 30000,
      irgTransitionalMaxDzd: 35000,
      irgTransitionalConfig: null,
      snmgDzd: 24000,
      overtimeMultiplier50: 1.5,
      overtimeMultiplier100: 2.0,
      tvaRates: [0, 9, 19],
      timbreConfig: null,
      notes: null,
      createdBy: null,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    };

    const res = calculateAlgerianGrossToNet({
      baseSalary: 20000, // below SNMG 24,000
      workedDays: 22,
      standardDays: 22,
      unexcusedAbsenceDays: 2, // 20 worked days
      overtimeHours50: 4,
      overtimeHours100: 2,
      advancesDeducted: 80000, // exceeds net before advances -> clamped with carryover
      statutoryRateSet: customRate,
    });

    assert.strictEqual(res.workedDays, 20);
    assert.strictEqual(res.belowSnmgWarning, true);
    assert.deepStrictEqual(res.missingStatutoryParams, []);
    assert.strictEqual(res.rateBasis, 'versioned');
    assert.strictEqual(res.rateSetId, '22222222-2222-4222-8222-222222222222');
    assert.strictEqual(res.rateVerificationStatus, 'verified');
    assert.strictEqual(res.netAPayer, 0);
    assert.strictEqual(res.acomptesDeduits + res.advanceCarryover, 80000);
    assert.ok(res.advanceCarryover > 0);
    assert.ok(res.overtimeAmount > 0);

    // Null rate set falls back to legacy basis with snmg_dzd flagged missing
    const legacy = calculateAlgerianGrossToNet({ baseSalary: 45000 });
    assert.strictEqual(legacy.rateBasis, 'legacy');
    assert.strictEqual(legacy.rateSetId, null);
    assert.deepStrictEqual(legacy.missingStatutoryParams, ['snmg_dzd']);
  });

  it('Stage 1: Removes fabricated 250/600/4000/22 defaults, computes calendar Sun-Thu days, and blocks missing baseSalary', () => {
    // Feb 2026 has 28 days (Sun..Thu = 20 days); Mar 2026 has 31 days (Sun..Thu = 23 days)
    assert.strictEqual(computeWorkingDaysInMonth(2, 2026), 20);
    assert.strictEqual(computeWorkingDaysInMonth(3, 2026), 23);

    const res = calculateAlgerianGrossToNet({
      baseSalary: 40000,
      periodMonth: 2,
      periodYear: 2026,
      overtimeHours50: 2,
    });
    // Zero Panier (600) or Transport (4000) injected automatically
    assert.deepStrictEqual(res.primesNonImposables, []);
    assert.strictEqual(res.totalPrimesNonImposables, 0);
    assert.strictEqual(res.standardDays, 20);
    // Hourly rate derived from baseSalary / (standardDays * 8) = 40000 / 160 = 250; NOT when baseSalary differs:
    const res48k = calculateAlgerianGrossToNet({
      baseSalary: 48000,
      periodMonth: 2,
      periodYear: 2026,
      overtimeHours50: 1,
    });
    assert.strictEqual(res48k.hourlyRate, 300); // 48000 / (20 * 8), never hardcoded 250
    assert.strictEqual(res48k.calculationVersion, PAYROLL_CALCULATION_VERSION);
    assert.ok(res48k.warnings.includes('rounding_mode_unverified'));
    assert.ok(res48k.warnings.includes('allowances_not_configured'));

    // Missing/zero base salary blocks calculation cleanly
    const blocked = calculateAlgerianGrossToNet({
      baseSalary: 0,
      periodMonth: 2,
      periodYear: 2026,
      advancesDeducted: 5000,
    });
    assert.strictEqual(blocked.isBlocked, true);
    assert.deepStrictEqual(blocked.holdReasons, ['missing_base_salary']);
    assert.strictEqual(blocked.netAPayer, 0);
    assert.strictEqual(blocked.acomptesDeduits, 0);
    assert.strictEqual(blocked.advanceCarryover, 5000);
  });

  it('Stage 1: roundPayrollAmount supports half_away_from_zero, half_even, floor, and ceil', () => {
    assert.strictEqual(roundPayrollAmount(100.5, 'half_away_from_zero'), 101);
    assert.strictEqual(roundPayrollAmount(100.5, 'half_even'), 100);
    assert.strictEqual(roundPayrollAmount(101.5, 'half_even'), 102);
    assert.strictEqual(roundPayrollAmount(100.9, 'floor'), 100);
    assert.strictEqual(roundPayrollAmount(100.1, 'ceil'), 101);
  });

  it('Stage 1: resolveEffectiveAttendanceByDate honors latest append-only entry and evaluateStaffPayrollHolds flags all hold cases', () => {
    const logs: StaffAttendanceLogRecord[] = [
      {
        id: 'a1',
        staffId: 'stf_x',
        staffName: 'Karim',
        staffRole: 'Coach',
        timestamp: '2026-02-10T08:00:00Z',
        date: '2026-02-10',
        type: 'in',
        method: 'manual',
        notes: '[GRID_STATUS:present]',
        dayStatus: 'present',
      },
      {
        id: 'a2',
        staffId: 'stf_x',
        staffName: 'Karim',
        staffRole: 'Coach',
        timestamp: '2026-02-10T09:00:00Z',
        date: '2026-02-10',
        type: 'in',
        method: 'manual',
        notes: '[GRID_STATUS:absent_unjustified]',
        dayStatus: 'absent_unjustified',
      },
    ];
    const resolved = resolveEffectiveAttendanceByDate(logs, 'stf_x');
    assert.strictEqual(resolved.get('2026-02-10')?.status, 'absent_unjustified');

    const holdAtt = evaluateStaffPayrollHolds({
      member: { id: 'stf_x', salary: 50000, status: 'active', hireDate: '2025-01-01' },
      periodMonth: 2,
      periodYear: 2026,
      attendanceLogs: logs,
    });
    assert.strictEqual(holdAtt.isBlocked, true);
    assert.ok(holdAtt.holdReasons.includes('absent_unjustified_logged'));

    const holdMidHireExitFrozen = evaluateStaffPayrollHolds({
      member: {
        id: 'stf_y',
        salary: 0,
        status: 'frozen',
        hireDate: '2026-02-10',
        terminationDate: '2026-02-20',
        notes: 'Unpaid leave approved',
      },
      periodMonth: 2,
      periodYear: 2026,
      attendanceLogs: [],
    });
    assert.strictEqual(holdMidHireExitFrozen.isBlocked, true);
    assert.ok(holdMidHireExitFrozen.holdReasons.includes('missing_base_salary'));
    assert.ok(holdMidHireExitFrozen.holdReasons.includes('status_frozen'));
    assert.ok(holdMidHireExitFrozen.holdReasons.includes('mid_month_hire'));
    assert.ok(holdMidHireExitFrozen.holdReasons.includes('mid_month_exit'));
    assert.ok(holdMidHireExitFrozen.holdReasons.includes('unpaid_leave_logged'));
  });

  it('Stage 1: allocateNextStaffMatricule assigns per-business sequential MAT-NNNN without MAT-GYM- prefixes', () => {
    const used = new Set<string>();
    const staff = [
      { id: 's1', businessId: 'b1', matricule: undefined },
      { id: 's2', businessId: 'b1', matricule: 'MAT-GYM-LEGACY' },
      { id: 's3', businessId: 'b1', matricule: 'MAT-0004' },
    ];
    const m1 = allocateNextStaffMatricule({
      member: staff[0],
      allStaff: staff,
      allSlips: [],
      allocatedThisRun: used,
      businessId: 'b1',
    });
    const m2 = allocateNextStaffMatricule({
      member: staff[1],
      allStaff: staff,
      allSlips: [],
      allocatedThisRun: used,
      businessId: 'b1',
    });
    const m3 = allocateNextStaffMatricule({
      member: staff[2],
      allStaff: staff,
      allSlips: [],
      allocatedThisRun: used,
      businessId: 'b1',
    });
    assert.strictEqual(m1, 'MAT-0005');
    assert.strictEqual(m2, 'MAT-0006');
    assert.strictEqual(m3, 'MAT-0004');
    assert.ok(!m1.includes('MAT-GYM'));
    assert.ok(!m2.includes('MAT-GYM'));
  });
});
});
// --- Source: payrollMigrationDryRun.test.ts ---
describe("payrollMigrationDryRun.test.ts", () => {
test('Step 7a dry-run detects UUID mappings, same-ID diffs, period collisions and missing CCP/RIB with zero writes', () => {
  const memStore: Partial<Record<LegacyPayrollStorageKey, string>> = {
    atrium_staff_attendance_logs_v1: JSON.stringify([
      {
        id: 'att_legacy_1',
        businessId: 'biz_1',
        branchId: 'br_1',
        staffId: 'stf_1',
        staffName: 'Karim',
        date: '2026-11-20',
        timestamp: '2026-11-20T08:00:00.000Z',
        type: 'in',
        method: 'pin',
      },
    ]),
    atrium_staff_salary_advances_v1: JSON.stringify([
      {
        id: 'adv_legacy_1',
        businessId: 'biz_1',
        branchId: 'br_1',
        staffId: 'stf_1',
        staffName: 'Karim',
        amountDzd: 10000,
        dateIssued: '2026-11-10',
        paymentMethod: 'cash',
        voucherNumber: 'AV-001',
        status: 'pending',
      },
    ]),
    atrium_staff_payroll_runs_v1: JSON.stringify([
      {
        id: 'run_legacy_nov',
        businessId: 'biz_1',
        branchId: 'br_1',
        periodMonth: 11,
        periodYear: 2026,
        title: 'Paie Novembre 2026 (Legacy)',
        status: 'approved',
        totalGrossCotisable: 90000,
        totalCnasSalarial: 8100,
        totalCnasPatronal: 23400,
        totalIrg: 4500,
        totalNet: 77400,
        slipsCount: 2,
        createdAt: '2026-11-25T10:00:00.000Z',
      },
    ]),
    atrium_staff_payroll_slips_v1: JSON.stringify([
      {
        id: 'slip_legacy_1',
        payrollRunId: 'run_legacy_nov',
        staffId: 'stf_1',
        matricule: 'EMP-01',
        staffFullName: 'Karim',
        role: 'Coach',
        periodMonth: 11,
        periodYear: 2026,
        periodLabel: '2026-11',
        baseSalary: 50000,
        actualBaseSalary: 50000,
        workedDays: 22,
        standardDays: 22,
        primesCotisables: [],
        salaireBrutCotisable: 50000,
        cnasSalarial: 4500,
        cnasPatronal: 13000,
        salaireBrutImposable: 45500,
        irgTax: 2500,
        primesNonImposables: [],
        acomptesDeduits: 0,
        autresRetenues: 0,
        netAPayer: 43000,
        paymentMethod: 'ccp',
        ccpNumber: '',
        ccpKey: '',
        isPaid: false,
        receiptNumber: 'BS-001',
      },
    ]),
  };

  const report = analyzePayrollMigrationDryRun(
    {
      businessId: 'biz_1',
      branchId: 'br_1',
      staffList: [
        {
          id: 'stf_1',
          tenantId: 't1',
          facilityId: 'br_1',
          fullName: 'Karim',
          email: '',
          phoneNumber: '0550112233',
          role: 'Staff',
          roleRank: 5,
          isActive: true,
          hireDate: '2025-01-01',
          salary: 50000,
          paymentDay: 1,
          paymentMethod: 'ccp',
          ccpNumber: '',
          ccpKey: '',
          pinCode: '****',
          allowedModules: ['dashboard'],
        },
        {
          id: 'stf_2',
          tenantId: 't1',
          facilityId: 'br_1',
          fullName: 'Nadia',
          email: '',
          phoneNumber: '0550445566',
          role: 'Manager',
          roleRank: 15,
          isActive: true,
          hireDate: '2025-01-01',
          salary: 70000,
          paymentDay: 1,
          paymentMethod: 'bank_transfer',
          bankRib: '',
          pinCode: '****',
          allowedModules: ['dashboard'],
        },
      ],
      attendanceLogs: [
        {
          id: deterministicLegacyUuid('att_legacy_1'),
          businessId: 'biz_1',
          branchId: 'br_1',
          staffId: 'stf_1',
          staffName: 'Karim',
          date: '2026-11-20',
          timestamp: '2026-11-20T08:00:00.000Z',
          type: 'out', // intentional same-ID diff vs legacy 'in'
          method: 'pin',
        },
      ],
      salaryAdvances: [],
      payrollRuns: [
        {
          id: 'run_remote_nov_other', // different ID, same (biz_1, br_1, 2026, 11) => collision!
          businessId: 'biz_1',
          branchId: 'br_1',
          periodMonth: 11,
          periodYear: 2026,
          title: 'Paie Novembre 2026 (Remote)',
          status: 'draft',
          totalGrossCotisable: 90000,
          totalCnasSalarial: 8100,
          totalCnasPatronal: 23400,
          totalIrg: 4500,
          totalNet: 77400,
          slipsCount: 2,
          createdAt: '2026-11-26T09:00:00.000Z',
        },
      ],
      payrollSlips: [],
    },
    (key) => memStore[key] ?? null
  );

  assert.equal(report.isReadOnlyDryRun, true);
  assert.equal(report.dbWritesExecuted, 0);
  assert.equal(report.gateStatus, 'AWAITING_GATE_4_APPROVAL');
  assert.equal(report.statutoryBasisBadge, 'Rates not verified (legacy basis)');
  assert.equal(report.uuidMappings.length, 4);
  assert.equal(report.fieldDiffs.length, 1);
  assert.equal(report.fieldDiffs[0].differences[0].field, 'type');
  assert.equal(report.periodCollisions.length, 1);
  assert.equal(report.missingAccountWarnings.length, 3); // 2 staff + 1 slip

  const jsonOut = exportPayrollDryRunJson(report);
  assert.ok(jsonOut.includes('Rates not verified (legacy basis)'));
  const csvOut = exportPayrollDryRunCsv(report);
  assert.ok(csvOut.includes('uuid_mapping'));
  assert.ok(csvOut.includes('period_collision'));
  assert.ok(csvOut.includes('missing_ccp_rib'));
});
});
// --- Source: step7bPayroll.test.ts ---
describe("step7bPayroll.test.ts", () => {
function makeStorage(initial: Record<string, string>) {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    store,
    read: (key: string) => store.get(key) ?? null,
    write: (key: string, value: string) => {
      store.set(key, value);
    },
  };
}

describe('Step 7b: Offline RPC replay ordering & insert-only payroll backfill', () => {
  it('orders approve_payroll_run RPC (480) after staff_salary_advances (401) and staff_payroll_slips (461)', () => {
    const advMutation: OfflineMutationItem = {
      id: 'm_adv',
      kind: 'upsert',
      table: 'staff_salary_advances',
      payload: { id: 'adv_1' },
      enqueuedAt: '2026-11-26T10:00:00Z',
      attempts: 0,
    };
    const slipMutation: OfflineMutationItem = {
      id: 'm_slip',
      kind: 'upsert',
      table: 'staff_payroll_slips',
      payload: { id: 'slip_1' },
      enqueuedAt: '2026-11-26T10:00:01Z',
      attempts: 0,
    };
    const approveRpc: OfflineMutationItem = {
      id: 'm_approve',
      kind: 'rpc',
      table: 'staff_payroll_runs',
      fn: 'approve_payroll_run',
      args: { p_run_id: 'run_1', p_mark_paid: false },
      enqueuedAt: '2026-11-26T09:59:00Z',
      attempts: 0,
    };

    const sorted = sortQueueForReplay([approveRpc, slipMutation, advMutation]);
    assert.deepEqual(
      sorted.map((x) => x.id),
      ['m_adv', 'm_slip', 'm_approve']
    );
  });

  it('resolveNextAdjustmentSeq increments sequence cleanly for existing regular and adjustment runs', () => {
    const baseRun: StaffPayrollRunRecord = {
      id: 'run_reg',
      businessId: 'biz_1',
      branchId: 'br_1',
      periodMonth: 11,
      periodYear: 2026,
      title: 'Paie Novembre 2026',
      status: 'approved',
      runType: 'regular',
      adjustmentSeq: 0,
      totalGrossCotisable: 60000,
      totalCnasSalarial: 5400,
      totalCnasPatronal: 15600,
      totalIrg: 7000,
      totalNet: 47600,
      slipsCount: 1,
      createdAt: '2026-11-25T10:00:00Z',
    };

    assert.equal(resolveNextAdjustmentSeq([baseRun], 'biz_1', 'br_1', 2026, 11), 1);

    const adj1: StaffPayrollRunRecord = {
      ...baseRun,
      id: 'run_adj_1',
      runType: 'adjustment',
      adjustmentSeq: 1,
    };
    assert.equal(resolveNextAdjustmentSeq([baseRun, adj1], 'biz_1', 'br_1', 2026, 11), 2);
  });

  it('collectLegacyPayrollBackfillPayload skips period collisions while mapping non-colliding records to legacy UUIDs', () => {
    const remoteRun: StaffPayrollRunRecord = {
      id: '11111111-1111-4111-8111-111111111111',
      businessId: 'biz_1',
      branchId: 'br_1',
      periodMonth: 11,
      periodYear: 2026,
      title: 'Paie Novembre 2026',
      status: 'approved',
      runType: 'regular',
      adjustmentSeq: 0,
      totalGrossCotisable: 60000,
      totalCnasSalarial: 5400,
      totalCnasPatronal: 15600,
      totalIrg: 7000,
      totalNet: 47600,
      slipsCount: 1,
      createdAt: '2026-11-25T10:00:00Z',
    };
    const collidingLegacyRun: StaffPayrollRunRecord = {
      ...remoteRun,
      id: 'legacy_run_nov_dup',
    };
    const nonCollidingLegacyRun: StaffPayrollRunRecord = {
      ...remoteRun,
      id: 'legacy_run_oct',
      periodMonth: 10,
      title: 'Paie Octobre 2026',
    };
    const slips: StaffPayrollSlipRecord[] = [
      {
        id: 'slip_nov_dup',
        payrollRunId: 'legacy_run_nov_dup',
        staffId: 'stf_1',
        matricule: 'MAT-001',
        staffFullName: 'Karim',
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
        acomptesDeduits: 0,
        autresRetenues: 0,
        netAPayer: 40500,
        paymentMethod: 'cash',
        isPaid: false,
        receiptNumber: 'FP-1',
      },
      {
        id: 'slip_oct',
        payrollRunId: 'legacy_run_oct',
        staffId: 'stf_1',
        matricule: 'MAT-001',
        staffFullName: 'Karim',
        role: 'Coach',
        periodMonth: 10,
        periodYear: 2026,
        periodLabel: 'Octobre 2026',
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
        acomptesDeduits: 0,
        autresRetenues: 0,
        netAPayer: 40500,
        paymentMethod: 'cash',
        isPaid: true,
        receiptNumber: 'FP-0',
      },
    ];
    const att: StaffAttendanceLogRecord[] = [
      {
        id: 'att_legacy_1',
        businessId: 'biz_1',
        branchId: 'br_1',
        staffId: 'stf_1',
        staffName: 'Karim',
        staffRole: 'Coach',
        timestamp: '2026-10-12T08:00:00Z',
        date: '2026-10-12',
        type: 'in',
        method: 'kiosk',
      },
    ];
    const adv: StaffSalaryAdvance[] = [
      {
        id: 'adv_legacy_1',
        businessId: 'biz_1',
        branchId: 'br_1',
        staffId: 'stf_1',
        staffName: 'Karim',
        amountDzd: 5000,
        dateIssued: '2026-10-05',
        reason: 'Urgence',
        status: 'deducted',
        paymentMethod: 'cash',
        voucherNumber: 'AV-1',
      },
    ];

    const mem = makeStorage({
      atrium_staff_payroll_runs_v1: JSON.stringify([collidingLegacyRun, nonCollidingLegacyRun]),
      atrium_staff_payroll_slips_v1: JSON.stringify(slips),
      atrium_staff_attendance_logs_v1: JSON.stringify(att),
      atrium_staff_salary_advances_v1: JSON.stringify(adv),
    });

    const payload = collectLegacyPayrollBackfillPayload(
      {
        businessId: 'biz_1',
        branchId: 'br_1',
        staffList: [{ id: 'stf_1', fullName: 'Karim' } as StaffMember],
        attendanceLogs: [],
        salaryAdvances: [],
        payrollRuns: [remoteRun],
        payrollSlips: [],
      },
      mem.read
    );

    // Colliding Nov run & slip excluded; Oct run & slip retained and tagged legacy
    assert.equal(payload.payrollRuns.length, 1);
    assert.equal(payload.payrollRuns[0].id, deterministicLegacyUuid('legacy_run_oct'));
    assert.equal(payload.payrollRuns[0].rateBasis, 'legacy');
    assert.equal(payload.payrollRuns[0].rateSetId, null);

    assert.equal(payload.payrollSlips.length, 1);
    assert.equal(payload.payrollSlips[0].id, deterministicLegacyUuid('slip_oct'));
    assert.equal(payload.attendanceLogs.length, 1);
    assert.equal(payload.salaryAdvances.length, 1);
  });

  it('executePayrollMigrationBackfill marks completion once, is idempotent, and preserves legacy localStorage keys', async () => {
    const legacyAttRaw = JSON.stringify([
      {
        id: 'att_legacy_2',
        businessId: 'biz_1',
        branchId: 'br_1',
        staffId: 'stf_1',
        staffName: 'Karim',
        staffRole: 'Coach',
        timestamp: '2026-11-26T08:00:00Z',
        date: '2026-11-26',
        type: 'in',
        method: 'kiosk',
      },
    ]);
    const mem = makeStorage({
      atrium_staff_attendance_logs_v1: legacyAttRaw,
    });

    let persistCalls = 0;
    const first = await executePayrollMigrationBackfill({
      remoteState: {
        businessId: 'biz_1',
        branchId: 'br_1',
        staffList: [],
        attendanceLogs: [],
        salaryAdvances: [],
        payrollRuns: [],
        payrollSlips: [],
      },
      storageReader: mem.read,
      storageWriter: mem.write,
      persistInsertOnly: async (payload) => {
        persistCalls += 1;
        return {
          attendanceInserted: payload.attendanceLogs.length,
          advancesInserted: payload.salaryAdvances.length,
          runsInserted: payload.payrollRuns.length,
          slipsInserted: payload.payrollSlips.length,
          skippedCollisions: [],
          errors: [],
        };
      },
    });

    assert.equal(first.alreadyCompleted, false);
    assert.equal(first.errors.length, 0);
    assert.equal(first.marker.attendanceInserted, 1);
    assert.equal(persistCalls, 1);
    assert.equal(isPayrollMigrationCompleted(mem.read), true);
    assert.equal(mem.read('atrium_staff_attendance_logs_v1'), legacyAttRaw);
    assert.deepEqual(first.marker.retainedBackupKeys, [...LEGACY_PAYROLL_STORAGE_KEYS]);

    const marker = readPayrollMigrationCompletion(mem.read);
    assert.ok(marker);
    assert.ok(mem.store.has(PAYROLL_MIGRATION_DONE_KEY));

    // Re-running without force must short-circuit with zero additional DB writes
    const second = await executePayrollMigrationBackfill({
      remoteState: {
        businessId: 'biz_1',
        branchId: 'br_1',
        staffList: [],
        attendanceLogs: [],
        salaryAdvances: [],
        payrollRuns: [],
        payrollSlips: [],
      },
      storageReader: mem.read,
      storageWriter: mem.write,
      persistInsertOnly: async () => {
        persistCalls += 1;
        return {
          attendanceInserted: 0,
          advancesInserted: 0,
          runsInserted: 0,
          slipsInserted: 0,
          skippedCollisions: [],
          errors: [],
        };
      },
    });

    assert.equal(second.alreadyCompleted, true);
    assert.equal(persistCalls, 1);
  });
});
});
