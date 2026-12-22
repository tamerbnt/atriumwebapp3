import type {
  AgriParcel,
  AgriCropCycle,
  AgriTreatmentLog,
  AgriDairyCow,
  AgriWeighbridgeTicket,
  AgriDailyPointage,
  AgriColdStorageChamber,
  AgriStockItem,
  AgriStockMovement,
  AgriHerdHealthEvent,
  AgriIrrigationSchedule,
  AgriTradeBatch,
} from '../types/index';
import {
  calculateArt317Timbre,
  calculateIrrigationRunTime,
  calculatePieceworkWage,
  calculateWeighbridgeNetWeight,
  checkAnrhQuotaStatus,
  computeOnilMilkSubsidy,
  evaluateDarSafety,
} from './agriRules';

const AGRI_LEGACY_META_PREFIX = '__atrium_agri__:';

export interface UnpackedAgriMeta<T = Record<string, any>> {
  plain: string;
  meta: T;
  wasLegacyPacked: boolean;
}

/**
 * Transitional read-compatibility decoder for legacy `__atrium_agri__:` payloads.
 * Real Postgres columns are always preferred when populated; legacy blobs fall back cleanly.
 */
export function unpackAgriMetaCompat<T extends Record<string, any> = Record<string, any>>(
  raw: string | null | undefined
): UnpackedAgriMeta<T> {
  if (!raw) return { plain: '', meta: {} as T, wasLegacyPacked: false };
  if (raw.startsWith(AGRI_LEGACY_META_PREFIX)) {
    try {
      const parsed = JSON.parse(raw.slice(AGRI_LEGACY_META_PREFIX.length));
      if (parsed && typeof parsed === 'object') {
        const { plain = '', ...meta } = parsed;
        return {
          plain: String(plain || ''),
          meta: meta as T,
          wasLegacyPacked: true,
        };
      }
    } catch {
      return { plain: raw, meta: {} as T, wasLegacyPacked: false };
    }
  }
  return { plain: raw, meta: {} as T, wasLegacyPacked: false };
}

export interface DarTreatmentGuardResult {
  harvestAllowedDate: string;
  requiresDarLockout: boolean;
  triggeredLockoutOnReadyHarvest: boolean;
  harvestBlocked: boolean;
  updatedCyclePhase?: AgriCropCycle['currentPhase'];
  updatedParcelStatus?: AgriParcel['status'];
  warningCode?: 'DAR_READY_HARVEST_AUTO_LOCKED' | 'DAR_LOCKOUT_APPLIED';
  daysRemaining: number;
}

/**
 * Write-time guard when logging or updating a phytosanitary treatment.
 * Enforces INPV DAR lockout: if applied to a parcel/cycle in `ready_harvest` or `Harvesting`,
 * automatically transitions the crop cycle to `treatment_locked` and locks harvest until `harvestAllowedDate`.
 */
export function evaluateDarTreatmentOnCycle(params: {
  parcel?: AgriParcel | null;
  cropCycle?: AgriCropCycle | null;
  treatmentDate: string;
  darDays: number;
  referenceDate?: string;
}): DarTreatmentGuardResult {
  const { parcel, cropCycle, treatmentDate, darDays, referenceDate } = params;
  const safety = evaluateDarSafety(treatmentDate, Math.max(0, darDays), referenceDate || treatmentDate);
  const effectiveLockout = darDays > 0;
  const isCycleReadyHarvest = cropCycle?.currentPhase === 'ready_harvest';
  const isParcelHarvesting = parcel?.status === 'Harvesting';
  const triggeredOnReady = effectiveLockout && (isCycleReadyHarvest || isParcelHarvesting);

  return {
    harvestAllowedDate: safety.harvestAllowedDateStr,
    requiresDarLockout: effectiveLockout,
    triggeredLockoutOnReadyHarvest: triggeredOnReady,
    harvestBlocked: safety.isLocked || effectiveLockout,
    updatedCyclePhase: effectiveLockout ? 'treatment_locked' : cropCycle?.currentPhase,
    updatedParcelStatus: isParcelHarvesting && effectiveLockout ? 'Growing' : parcel?.status,
    warningCode: triggeredOnReady
      ? 'DAR_READY_HARVEST_AUTO_LOCKED'
      : effectiveLockout
      ? 'DAR_LOCKOUT_APPLIED'
      : undefined,
    daysRemaining: safety.daysRemaining,
  };
}

/**
 * Blocks weighbridge/harvest dispatch when a parcel or linked crop cycle has an active DAR lockout.
 */
export function assertHarvestAllowedForParcel(params: {
  parcelId: string;
  treatments: AgriTreatmentLog[];
  cropCycles: AgriCropCycle[];
  harvestDate?: string;
}): {
  allowed: boolean;
  code?: 'HARVEST_BLOCKED_BY_DAR';
  blockingUntil?: string;
  blockingProduct?: string;
} {
  const checkDate = params.harvestDate || new Date().toISOString().split('T')[0];

  const lockedCycle = params.cropCycles.find(
    (c) =>
      c.parcelId === params.parcelId &&
      c.currentPhase === 'treatment_locked' &&
      c.activeDarLockoutUntil &&
      c.activeDarLockoutUntil > checkDate
  );
  if (lockedCycle) {
    return {
      allowed: false,
      code: 'HARVEST_BLOCKED_BY_DAR',
      blockingUntil: lockedCycle.activeDarLockoutUntil,
      blockingProduct: lockedCycle.cropName,
    };
  }

  for (const tr of params.treatments) {
    if (tr.parcelId !== params.parcelId) continue;
    const safety = evaluateDarSafety(tr.treatmentDate, tr.darDays, checkDate);
    if (safety.isLocked) {
      return {
        allowed: false,
        code: 'HARVEST_BLOCKED_BY_DAR',
        blockingUntil: safety.harvestAllowedDateStr,
        blockingProduct: tr.commercialProductName,
      };
    }
  }

  return { allowed: true };
}

export interface MilkingBatchComplianceInput {
  sessionDate: string;
  sessionPeriod: 'morning' | 'evening';
  totalTankLiters: number;
  tankTemperatureCelsius: number;
  manualRejectedLiters?: number;
  dairyCows: AgriDairyCow[];
  subsidyRateDzd?: number;
  minTempC?: number;
  maxTempC?: number;
}

export interface MilkingBatchComplianceResult {
  approved: boolean;
  rejectionReason?:
    | 'INVALID_VOLUME'
    | 'TANK_TEMP_OUT_OF_RANGE'
    | 'ANTIBIOTIC_WITHHOLDING_UNEXCLUDED';
  temperatureWarning: boolean;
  lockedCowIds: string[];
  estimatedLockedLitersPerSession: number;
  enforcedRejectedLiters: number;
  conformingLiters: number;
  onilSubsidyDzd: number;
  activeWithholdingSessionsRemaining: number;
}

/**
 * Evaluates a milking batch against cold-chain tank temperature rules ([2.0°C .. 6.0°C])
 * and multi-session antibiotic withholding lockouts across the herd.
 */
export function evaluateMilkingBatchCompliance(
  input: MilkingBatchComplianceInput
): MilkingBatchComplianceResult {
  const minTempC = input.minTempC ?? 2.0;
  const maxTempC = input.maxTempC ?? 6.0;
  const rateDzd = input.subsidyRateDzd ?? 12.0;

  if (!Number.isFinite(input.totalTankLiters) || input.totalTankLiters <= 0) {
    return {
      approved: false,
      rejectionReason: 'INVALID_VOLUME',
      temperatureWarning: false,
      lockedCowIds: [],
      estimatedLockedLitersPerSession: 0,
      enforcedRejectedLiters: 0,
      conformingLiters: 0,
      onilSubsidyDzd: 0,
      activeWithholdingSessionsRemaining: 0,
    };
  }

  const sessionTs = new Date(input.sessionDate).setHours(0, 0, 0, 0);
  const lockedCows = (input.dairyCows || []).filter((c) => {
    if (c.isInWithholdingLockout || c.healthStatus === 'InTreatment' || c.healthStatus === 'Quarantine') {
      if (c.withholdingLockoutUntil) {
        const untilTs = new Date(c.withholdingLockoutUntil).setHours(0, 0, 0, 0);
        return untilTs >= sessionTs;
      }
      return true;
    }
    if (c.withholdingLockoutUntil) {
      const untilTs = new Date(c.withholdingLockoutUntil).setHours(0, 0, 0, 0);
      return untilTs >= sessionTs;
    }
    return false;
  });

  // Compute remaining milking sessions across locked cows (2 sessions per day: morning & evening)
  let maxRemainingSessions = lockedCows.length > 0 ? 1 : 0;
  for (const cow of lockedCows) {
    if (cow.withholdingLockoutUntil) {
      const untilTs = new Date(cow.withholdingLockoutUntil).setHours(0, 0, 0, 0);
      const diffDays = Math.max(0, Math.round((untilTs - sessionTs) / 86_400_000));
      const sessionsFromDays = diffDays * 2 + (input.sessionPeriod === 'morning' ? 2 : 1);
      if (sessionsFromDays > maxRemainingSessions) maxRemainingSessions = sessionsFromDays;
    }
  }

  const estimatedLockedPerSession = Math.round(
    lockedCows.reduce((sum, c) => sum + (c.dailyAvgLiters || c.dailyProductionLiters || 20) / 2, 0) * 10
  ) / 10;

  const manualRejected = Math.max(0, input.manualRejectedLiters ?? 0);
  const enforcedRejected = Math.min(
    input.totalTankLiters,
    Math.max(manualRejected, estimatedLockedPerSession)
  );

  // Strict tank temperature guard
  const temp = input.tankTemperatureCelsius;
  if (!Number.isFinite(temp) || temp < minTempC || temp > maxTempC) {
    return {
      approved: false,
      rejectionReason: 'TANK_TEMP_OUT_OF_RANGE',
      temperatureWarning: true,
      lockedCowIds: lockedCows.map((c) => c.id),
      estimatedLockedLitersPerSession: estimatedLockedPerSession,
      enforcedRejectedLiters: input.totalTankLiters,
      conformingLiters: 0,
      onilSubsidyDzd: 0,
      activeWithholdingSessionsRemaining: maxRemainingSessions,
    };
  }

  // If cows are under antibiotic withholding and user explicitly tried to submit 0 rejected liters
  if (lockedCows.length > 0 && input.manualRejectedLiters !== undefined && input.manualRejectedLiters <= 0) {
    return {
      approved: false,
      rejectionReason: 'ANTIBIOTIC_WITHHOLDING_UNEXCLUDED',
      temperatureWarning: temp > 4.0,
      lockedCowIds: lockedCows.map((c) => c.id),
      estimatedLockedLitersPerSession: estimatedLockedPerSession,
      enforcedRejectedLiters: enforcedRejected,
      conformingLiters: 0,
      onilSubsidyDzd: 0,
      activeWithholdingSessionsRemaining: maxRemainingSessions,
    };
  }

  const subsidy = computeOnilMilkSubsidy(input.totalTankLiters, enforcedRejected, rateDzd);
  return {
    approved: true,
    temperatureWarning: temp > 4.0,
    lockedCowIds: lockedCows.map((c) => c.id),
    estimatedLockedLitersPerSession: estimatedLockedPerSession,
    enforcedRejectedLiters: enforcedRejected,
    conformingLiters: subsidy.conformingLiters,
    onilSubsidyDzd: subsidy.subsidyAmountDzd,
    activeWithholdingSessionsRemaining: maxRemainingSessions,
  };
}

export interface AnrhIrrigationEvaluation {
  allowed: boolean;
  code?: 'ANRH_QUOTA_EXCEEDED' | 'INVALID_VOLUME';
  requestedVolumeM3: number;
  recommendedRuntimeHours: number;
  previousConsumedM3: number;
  projectedConsumedM3: number;
  annualQuotaM3: number;
  remainingAfterM3: number;
  utilizationPct: number;
}

/**
 * Evaluates ANRH borehole quota enforcement before logging or executing an irrigation run.
 */
export function evaluateAnrhIrrigationRequest(params: {
  parcel: AgriParcel;
  requestedVolumeM3?: number;
  dailyEtcMm?: number;
  pumpFlowM3h?: number;
  durationHours?: number;
}): AnrhIrrigationEvaluation {
  const { parcel, dailyEtcMm = 5, pumpFlowM3h = 35, durationHours } = params;
  const recommendedHours = calculateIrrigationRunTime(
    parcel.surfaceHectares || 1,
    dailyEtcMm,
    pumpFlowM3h
  );
  const volumeM3 =
    params.requestedVolumeM3 !== undefined
      ? params.requestedVolumeM3
      : durationHours !== undefined
      ? Math.round(durationHours * pumpFlowM3h * 10) / 10
      : Math.round(recommendedHours * pumpFlowM3h * 10) / 10;

  const previous = Math.max(0, parcel.anrhConsumedM3 || 0);
  const quota = Math.max(0, parcel.anrhAnnualQuotaM3 || 0);

  if (volumeM3 <= 0) {
    return {
      allowed: false,
      code: 'INVALID_VOLUME',
      requestedVolumeM3: volumeM3,
      recommendedRuntimeHours: recommendedHours,
      previousConsumedM3: previous,
      projectedConsumedM3: previous,
      annualQuotaM3: quota,
      remainingAfterM3: Math.max(0, quota - previous),
      utilizationPct: checkAnrhQuotaStatus(previous, quota).percentageUsed,
    };
  }

  const projected = previous + volumeM3;
  const exceeds = quota > 0 && projected > quota;
  const quotaEval = checkAnrhQuotaStatus(exceeds ? previous : projected, quota);

  return {
    allowed: !exceeds,
    code: exceeds ? 'ANRH_QUOTA_EXCEEDED' : undefined,
    requestedVolumeM3: volumeM3,
    recommendedRuntimeHours: recommendedHours,
    previousConsumedM3: previous,
    projectedConsumedM3: projected,
    annualQuotaM3: quota,
    remainingAfterM3: Math.max(0, quota - (exceeds ? previous : projected)),
    utilizationPct: quota > 0 ? Math.round((projected / quota) * 100) : quotaEval.percentageUsed,
  };
}

/**
 * Enforces seasonal worker advance guard: cashAdvancePaidDzd must never exceed earned grossWageDzd.
 */
export function validateWorkerPointageAdvance(params: {
  cratesCollected: number;
  ratePerCrateDzd: number;
  cashAdvancePaidDzd: number;
}): {
  valid: boolean;
  code?: 'ADVANCE_EXCEEDS_EARNINGS' | 'NEGATIVE_INPUT';
  grossWageDzd: number;
  advanceDzd: number;
  netDueDzd: number;
} {
  if (params.cratesCollected < 0 || params.ratePerCrateDzd < 0 || params.cashAdvancePaidDzd < 0) {
    return {
      valid: false,
      code: 'NEGATIVE_INPUT',
      grossWageDzd: 0,
      advanceDzd: 0,
      netDueDzd: 0,
    };
  }
  const calc = calculatePieceworkWage(
    params.cratesCollected,
    params.ratePerCrateDzd,
    params.cashAdvancePaidDzd
  );
  if (calc.advanceDzd > calc.grossWageDzd) {
    return {
      valid: false,
      code: 'ADVANCE_EXCEEDS_EARNINGS',
      grossWageDzd: calc.grossWageDzd,
      advanceDzd: calc.advanceDzd,
      netDueDzd: 0,
    };
  }
  return {
    valid: true,
    grossWageDzd: calc.grossWageDzd,
    advanceDzd: calc.advanceDzd,
    netDueDzd: calc.netDueDzd,
  };
}

/**
 * Full weighbridge recalculation separating truck tare vs crate tare (`crateCount * crateUnitTareKg`).
 */
export function recalculateWeighbridgeTicket(params: {
  grossWeightKg: number;
  truckTareKg: number;
  crateCount: number;
  crateUnitTareKg: number;
  unitPriceDzdPerKg: number;
  mandataireFeePercent?: number;
  paymentMethod?: string;
}): {
  totalCrateTareKg: number;
  totalCombinedTareKg: number;
  netWeightKg: number;
  netWeightQuintaux: number;
  subtotalProduceDzd: number;
  mandataireFeeDzd: number;
  timbreFiscalDzd: number;
  totalGrossDzd: number;
  netFarmPayoutDzd: number;
  isValid: boolean;
} {
  const weight = calculateWeighbridgeNetWeight(
    params.grossWeightKg,
    params.truckTareKg,
    params.crateCount,
    params.crateUnitTareKg
  );
  const subtotal = Math.round(weight.netWeightKg * Math.max(0, params.unitPriceDzdPerKg));
  const feePct = Math.max(0, params.mandataireFeePercent ?? 6);
  const feeAmount = Math.round((subtotal * feePct) / 100);
  const timbre = calculateArt317Timbre(subtotal, params.paymentMethod || 'cash');
  const netFarm = Math.max(0, subtotal - feeAmount - timbre);

  return {
    totalCrateTareKg: weight.totalCrateTareKg,
    totalCombinedTareKg: Math.round(params.truckTareKg + weight.totalCrateTareKg),
    netWeightKg: weight.netWeightKg,
    netWeightQuintaux: weight.netWeightQuintaux,
    subtotalProduceDzd: subtotal,
    mandataireFeeDzd: feeAmount,
    timbreFiscalDzd: timbre,
    totalGrossDzd: subtotal,
    netFarmPayoutDzd: netFarm,
    isValid: weight.isValid,
  };
}

/**
 * Evaluates and calculates input stock consumption (Seed, Fertilizer, Feed, Fuel).
 */
export function computeStockConsumption(params: {
  item: AgriStockItem;
  quantityUsed: number;
}): {
  allowed: boolean;
  code?: 'INVALID_QUANTITY' | 'INSUFFICIENT_STOCK';
  newQuantity: number;
  totalCostDzd: number;
  isLowStock: boolean;
} {
  const qty = Number(params.quantityUsed || 0);
  if (!Number.isFinite(qty) || qty <= 0) {
    return {
      allowed: false,
      code: 'INVALID_QUANTITY',
      newQuantity: params.item.stockQuantity,
      totalCostDzd: 0,
      isLowStock: params.item.stockQuantity <= params.item.minThreshold,
    };
  }
  if (qty > params.item.stockQuantity) {
    return {
      allowed: false,
      code: 'INSUFFICIENT_STOCK',
      newQuantity: params.item.stockQuantity,
      totalCostDzd: 0,
      isLowStock: true,
    };
  }
  const remaining = Math.round((params.item.stockQuantity - qty) * 100) / 100;
  const cost = Math.round(qty * (params.item.unitCostDzd || 0));
  return {
    allowed: true,
    newQuantity: remaining,
    totalCostDzd: cost,
    isLowStock: remaining <= (params.item.minThreshold || 0),
  };
}

export interface AgriProfitabilityReport {
  id: string;
  label: string;
  surfaceHa: number;
  inputCostDzd: number;
  laborCostDzd: number;
  machineryCostDzd: number;
  irrigationCostDzd: number;
  totalCostDzd: number;
  revenueDzd: number;
  grossMarginDzd: number;
  marginPct: number;
  profitPerHaDzd: number;
  costPerHaDzd: number;
}

export function computeCropCycleProfitability(params: {
  cycle: AgriCropCycle;
  stockMovements: AgriStockMovement[];
  harvestTickets: AgriWeighbridgeTicket[];
  irrigationSchedules?: AgriIrrigationSchedule[];
}): AgriProfitabilityReport {
  const { cycle, stockMovements, harvestTickets, irrigationSchedules = [] } = params;
  const movementCost = stockMovements
    .filter((m) => m.cropCycleId === cycle.id && m.movementType === 'out')
    .reduce((sum, m) => sum + (m.totalCostDzd || 0), 0);

  const inputCostDzd =
    movementCost > 0
      ? Math.max(cycle.totalInputCostDzd || 0, movementCost)
      : cycle.totalInputCostDzd || 0;
  const laborCostDzd = cycle.totalLaborCostDzd || 0;
  const machineryCostDzd = cycle.totalMachineryCostDzd || 0;
  const irrCostFromSchedules = irrigationSchedules
    .filter((s) => s.cropCycleId === cycle.id || (s.parcelId === cycle.parcelId && !s.cropCycleId))
    .reduce((sum, s) => sum + (s.energyCostDzd || 0), 0);
  const irrigationCostDzd = Math.max(cycle.totalIrrigationCostDzd || 0, irrCostFromSchedules);

  const totalCostDzd = inputCostDzd + laborCostDzd + machineryCostDzd + irrigationCostDzd;

  // Attribute harvest tickets for this parcel/crop
  const cropLower = cycle.cropName.toLowerCase();
  const revenueDzd = harvestTickets
    .filter((t) => {
      if (t.parcelId !== cycle.parcelId) return false;
      const d = (t.cropDesignation || '').toLowerCase();
      return !d || d.includes(cropLower) || cropLower.split(' ').some((w) => w.length > 3 && d.includes(w));
    })
    .reduce((sum, t) => sum + (t.netFarmPayoutDzd ?? t.totalAmountDzd ?? 0), 0);

  const grossMarginDzd = revenueDzd - totalCostDzd;
  const marginPct = revenueDzd > 0 ? Math.round((grossMarginDzd / revenueDzd) * 1000) / 10 : 0;
  const ha = Math.max(0.1, cycle.surfaceAllocatedHa || 1);

  return {
    id: cycle.id,
    label: `${cycle.cropName} (${cycle.variety})`,
    surfaceHa: ha,
    inputCostDzd,
    laborCostDzd,
    machineryCostDzd,
    irrigationCostDzd,
    totalCostDzd,
    revenueDzd,
    grossMarginDzd,
    marginPct,
    profitPerHaDzd: Math.round(grossMarginDzd / ha),
    costPerHaDzd: Math.round(totalCostDzd / ha),
  };
}

export function computeParcelProfitability(params: {
  parcel: AgriParcel;
  cropCycles: AgriCropCycle[];
  stockMovements: AgriStockMovement[];
  harvestTickets: AgriWeighbridgeTicket[];
  pointages: AgriDailyPointage[];
  irrigationSchedules?: AgriIrrigationSchedule[];
}): AgriProfitabilityReport {
  const { parcel, cropCycles, stockMovements, harvestTickets, pointages, irrigationSchedules = [] } = params;
  const parcelCycles = cropCycles.filter((c) => c.parcelId === parcel.id);

  const movementCost = stockMovements
    .filter((m) => m.parcelId === parcel.id && m.movementType === 'out')
    .reduce((sum, m) => sum + (m.totalCostDzd || 0), 0);
  const cycleInputCost = parcelCycles.reduce((s, c) => s + (c.totalInputCostDzd || 0), 0);
  const inputCostDzd = Math.max(cycleInputCost, movementCost);

  const pointageLabor = pointages
    .filter((p) => p.parcelId === parcel.id)
    .reduce((sum, p) => sum + (p.calculatedWageDzd || 0), 0);
  const cycleLabor = parcelCycles.reduce((s, c) => s + (c.totalLaborCostDzd || 0), 0);
  const laborCostDzd = Math.max(pointageLabor, cycleLabor);

  const machineryCostDzd = parcelCycles.reduce((s, c) => s + (c.totalMachineryCostDzd || 0), 0);
  const irrigationCostDzd = irrigationSchedules
    .filter((s) => s.parcelId === parcel.id)
    .reduce((sum, s) => sum + (s.energyCostDzd || 0), 0);

  const totalCostDzd = inputCostDzd + laborCostDzd + machineryCostDzd + irrigationCostDzd;
  const revenueDzd = harvestTickets
    .filter((t) => t.parcelId === parcel.id)
    .reduce((sum, t) => sum + (t.netFarmPayoutDzd ?? t.totalAmountDzd ?? 0), 0);

  const grossMarginDzd = revenueDzd - totalCostDzd;
  const marginPct = revenueDzd > 0 ? Math.round((grossMarginDzd / revenueDzd) * 1000) / 10 : 0;
  const ha = Math.max(0.1, parcel.surfaceHectares || 1);

  return {
    id: parcel.id,
    label: `${parcel.code || ''} · ${parcel.name}`.trim(),
    surfaceHa: ha,
    inputCostDzd,
    laborCostDzd,
    machineryCostDzd,
    irrigationCostDzd,
    totalCostDzd,
    revenueDzd,
    grossMarginDzd,
    marginPct,
    profitPerHaDzd: Math.round(grossMarginDzd / ha),
    costPerHaDzd: Math.round(totalCostDzd / ha),
  };
}

export function evaluateColdStorageChamber(chamber: AgriColdStorageChamber): {
  tempDeviationC: number;
  alertStatus: 'optimal' | 'warning' | 'critical';
  occupancyPct: number;
  isOverCapacity: boolean;
} {
  const deviation = Math.round(Math.abs(chamber.currentTempC - chamber.targetTempC) * 10) / 10;
  const alertStatus = deviation > 3.0 ? 'critical' : deviation > 1.5 ? 'warning' : 'optimal';
  const capacity = Math.max(1, chamber.capacityTons || 1);
  const occupancyPct = Math.min(150, Math.round((chamber.occupiedTons / capacity) * 100));
  return {
    tempDeviationC: deviation,
    alertStatus,
    occupancyPct,
    isOverCapacity: chamber.occupiedTons > chamber.capacityTons,
  };
}

export function evaluateHerdHealthCalendar(
  events: AgriHerdHealthEvent[],
  referenceDateStr?: string
): Array<AgriHerdHealthEvent & { computedUrgency: 'overdue' | 'due_soon' | 'scheduled' | 'completed' }> {
  const ref = referenceDateStr || new Date().toISOString().split('T')[0];
  const refTs = new Date(ref).setHours(0, 0, 0, 0);

  return events.map((ev) => {
    if (ev.status === 'completed') {
      return { ...ev, computedUrgency: 'completed' as const };
    }
    const dueTs = new Date(ev.scheduledDate).setHours(0, 0, 0, 0);
    const diffDays = Math.ceil((dueTs - refTs) / 86_400_000);
    if (diffDays < 0) return { ...ev, computedUrgency: 'overdue' as const };
    if (diffDays <= 7) return { ...ev, computedUrgency: 'due_soon' as const };
    return { ...ev, computedUrgency: 'scheduled' as const };
  });
}

// ============================================================================
// [trade gap] Multi-Trade Farming Modes Calculators
// ============================================================================

export function computePoultryBatchMetrics(params: {
  initialBirds: number;
  deadBirds: number;
  totalFeedKg: number;
  totalLiveWeightKg: number;
}): {
  survivingBirds: number;
  mortalityPct: number;
  livabilityPct: number;
  fcr: number;
  healthAlert: 'normal' | 'watch' | 'critical';
} {
  const initial = Math.max(1, params.initialBirds || 0);
  const dead = Math.min(initial, Math.max(0, params.deadBirds || 0));
  const surviving = initial - dead;
  const mortalityPct = Math.round((dead / initial) * 1000) / 10;
  const livabilityPct = Math.round((100 - mortalityPct) * 10) / 10;
  const fcr =
    params.totalLiveWeightKg > 0
      ? Math.round((params.totalFeedKg / params.totalLiveWeightKg) * 100) / 100
      : 0;
  const healthAlert = mortalityPct >= 5 ? 'critical' : mortalityPct >= 2.5 ? 'watch' : 'normal';

  return { survivingBirds: surviving, mortalityPct, livabilityPct, fcr, healthAlert };
}

export function computeSheepGoatHerdMetrics(params: {
  breedingFemales: number;
  offspringBorn: number;
  weanedCount: number;
  totalWeightGainKg: number;
  daysPeriod: number;
}): {
  prolificacyPct: number;
  weaningSurvivalPct: number;
  avgDailyGainGrams: number;
} {
  const females = Math.max(1, params.breedingFemales || 0);
  const born = Math.max(0, params.offspringBorn || 0);
  const weaned = Math.min(born, Math.max(0, params.weanedCount || 0));
  const prolificacyPct = Math.round((born / females) * 1000) / 10;
  const weaningSurvivalPct = born > 0 ? Math.round((weaned / born) * 1000) / 10 : 100;
  const days = Math.max(1, params.daysPeriod || 1);
  const head = Math.max(1, born);
  const avgDailyGainGrams = Math.round(((params.totalWeightGainKg * 1000) / (days * head)) * 10) / 10;

  return { prolificacyPct, weaningSurvivalPct, avgDailyGainGrams };
}

export function computeBeekeepingYieldMetrics(params: {
  totalHives: number;
  activeHives: number;
  honeyHarvestedKg: number;
}): {
  activeRatioPct: number;
  avgKgPerHive: number;
} {
  const total = Math.max(1, params.totalHives || 0);
  const active = Math.min(total, Math.max(0, params.activeHives || 0));
  return {
    activeRatioPct: Math.round((active / total) * 1000) / 10,
    avgKgPerHive: active > 0 ? Math.round((params.honeyHarvestedKg / active) * 100) / 100 : 0,
  };
}

export function computeOlivePressingMetrics(params: {
  olivesPressedKg: number;
  oilExtractedLiters: number;
  acidityPercent: number;
  densityKgPerL?: number;
}): {
  oilWeightKg: number;
  oilYieldPct: number;
  qualityClass: 'Extra Vierge' | 'Vierge' | 'Lampante';
} {
  const olives = Math.max(1, params.olivesPressedKg || 0);
  const density = params.densityKgPerL ?? 0.916;
  const oilWeightKg = Math.round(params.oilExtractedLiters * density * 100) / 100;
  const oilYieldPct = Math.round((oilWeightKg / olives) * 1000) / 10;
  const qualityClass =
    params.acidityPercent <= 0.8
      ? 'Extra Vierge'
      : params.acidityPercent <= 2.0
      ? 'Vierge'
      : 'Lampante';

  return { oilWeightKg, oilYieldPct, qualityClass };
}

export function computeNurseryBatchMetrics(params: {
  plantedCount: number;
  germinatedCount: number;
  marketableCount: number;
  unitPriceDzd: number;
}): {
  germinationPct: number;
  marketableRatePct: number;
  estimatedRevenueDzd: number;
} {
  const planted = Math.max(1, params.plantedCount || 0);
  const germinated = Math.min(planted, Math.max(0, params.germinatedCount || 0));
  const marketable = Math.min(germinated, Math.max(0, params.marketableCount || 0));

  return {
    germinationPct: Math.round((germinated / planted) * 1000) / 10,
    marketableRatePct: Math.round((marketable / planted) * 1000) / 10,
    estimatedRevenueDzd: Math.round(marketable * Math.max(0, params.unitPriceDzd || 0)),
  };
}

export function computePackingStationLotMetrics(params: {
  inputWeightKg: number;
  caliberAKg: number;
  caliberBKg: number;
  rejectKg: number;
}): {
  packOutPct: number;
  gradeAPct: number;
  rejectPct: number;
  accountedKg: number;
} {
  const inputKg = Math.max(1, params.inputWeightKg || 0);
  const a = Math.max(0, params.caliberAKg || 0);
  const b = Math.max(0, params.caliberBKg || 0);
  const rej = Math.max(0, params.rejectKg || 0);
  const packOut = a + b;
  return {
    packOutPct: Math.round((packOut / inputKg) * 1000) / 10,
    gradeAPct: Math.round((a / inputKg) * 1000) / 10,
    rejectPct: Math.round((rej / inputKg) * 1000) / 10,
    accountedKg: Math.round((a + b + rej) * 10) / 10,
  };
}

export function summarizeTradeBatchKpi(batch: AgriTradeBatch): {
  primaryMetricLabel: string;
  secondaryMetricLabel: string;
} {
  switch (batch.tradeMode) {
    case 'poultry': {
      const m = computePoultryBatchMetrics({
        initialBirds: batch.initialCount,
        deadBirds: batch.lossCount || 0,
        totalFeedKg: batch.inputWeightOrFeedKg || 0,
        totalLiveWeightKg: batch.outputWeightOrUnits || 0,
      });
      return {
        primaryMetricLabel: `IC / FCR ${m.fcr} · ${m.survivingBirds} sujets`,
        secondaryMetricLabel: `Mortalité ${m.mortalityPct}%`,
      };
    }
    case 'olive_pressing': {
      const m = computeOlivePressingMetrics({
        olivesPressedKg: batch.inputWeightOrFeedKg || 0,
        oilExtractedLiters: batch.outputWeightOrUnits || 0,
        acidityPercent: batch.qualityMetricNumeric ?? 0.5,
      });
      return {
        primaryMetricLabel: `Rendement ${m.oilYieldPct}% (${batch.outputWeightOrUnits} L)`,
        secondaryMetricLabel: `${m.qualityClass} · ${batch.qualityMetricNumeric ?? 0.5}% acidité`,
      };
    }
    case 'beekeeping': {
      const m = computeBeekeepingYieldMetrics({
        totalHives: batch.initialCount,
        activeHives: batch.currentCount,
        honeyHarvestedKg: batch.outputWeightOrUnits || 0,
      });
      return {
        primaryMetricLabel: `${batch.outputWeightOrUnits} kg miel`,
        secondaryMetricLabel: `${m.avgKgPerHive} kg/ruche (${batch.currentCount}/${batch.initialCount})`,
      };
    }
    case 'nursery': {
      const m = computeNurseryBatchMetrics({
        plantedCount: batch.initialCount,
        germinatedCount: batch.currentCount,
        marketableCount: batch.outputWeightOrUnits || batch.currentCount,
        unitPriceDzd: batch.unitPriceDzd || 0,
      });
      return {
        primaryMetricLabel: `Germination ${m.germinationPct}% · ${batch.currentCount} plants`,
        secondaryMetricLabel: `Commercialisable ${m.marketableRatePct}%`,
      };
    }
    case 'packing_station': {
      const m = computePackingStationLotMetrics({
        inputWeightKg: batch.inputWeightOrFeedKg || 0,
        caliberAKg: batch.outputWeightOrUnits || 0,
        caliberBKg: batch.secondaryOutputKg || 0,
        rejectKg: batch.lossCount || 0,
      });
      return {
        primaryMetricLabel: `Taux conditionnement ${m.packOutPct}%`,
        secondaryMetricLabel: `Calibre A ${m.gradeAPct}% · Écart ${m.rejectPct}%`,
      };
    }
    case 'sheep_goat':
    default: {
      const m = computeSheepGoatHerdMetrics({
        breedingFemales: batch.initialCount,
        offspringBorn: batch.currentCount,
        weanedCount: Math.max(0, batch.currentCount - (batch.lossCount || 0)),
        totalWeightGainKg: batch.outputWeightOrUnits || 0,
        daysPeriod: batch.durationDays || 60,
      });
      return {
        primaryMetricLabel: `Prolificité ${m.prolificacyPct}% · ${batch.currentCount} têtes`,
        secondaryMetricLabel: `GMQ ${m.avgDailyGainGrams} g/j · Sevrage ${m.weaningSurvivalPct}%`,
      };
    }
  }
}
