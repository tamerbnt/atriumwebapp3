/**
 * Pure Business Logic and Algerian Regulatory Rules for Category 17: Agriculture & Livestock Farming
 */

/**
 * Calculates required irrigation runtime (hours) based on crop evapotranspiration,
 * parcel surface, and pump flow rate.
 */
export function calculateIrrigationRunTime(
  surfaceHa: number,
  dailyEtcMm: number,
  pumpFlowM3h: number
): number {
  if (surfaceHa <= 0 || dailyEtcMm <= 0 || pumpFlowM3h <= 0) return 0;
  // 1 mm of rain/water over 1 ha = 10 m³
  const totalM3Needed = surfaceHa * (dailyEtcMm * 10);
  const runtimeHours = totalM3Needed / pumpFlowM3h;
  return Math.round(runtimeHours * 10) / 10;
}

/**
 * Evaluates ANRH borehole quota consumption status and remaining balance.
 */
export function checkAnrhQuotaStatus(
  consumedM3: number,
  annualQuotaM3: number
): {
  percentageUsed: number;
  remainingM3: number;
  isWarning: boolean; // >= 85%
  isExceeded: boolean; // >= 100%
} {
  if (annualQuotaM3 <= 0) {
    return { percentageUsed: 0, remainingM3: 0, isWarning: false, isExceeded: false };
  }
  const percentage = Math.round((consumedM3 / annualQuotaM3) * 100);
  const remaining = Math.max(0, annualQuotaM3 - consumedM3);
  return {
    percentageUsed: percentage,
    remainingM3: remaining,
    isWarning: percentage >= 85 && percentage < 100,
    isExceeded: consumedM3 >= annualQuotaM3,
  };
}

function toUtcCalendarDayMs(dateStr?: string): number {
  if (dateStr) {
    const match = String(dateStr).trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (match) {
      return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    }
    const parsed = new Date(dateStr);
    if (!Number.isNaN(parsed.getTime())) {
      return Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate());
    }
  }
  const now = new Date();
  return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
}

/**
 * Evaluates phytosanitary safety (INPV Délai Avant Récolte - DAR).
 * Determines if a parcel is chemically locked against harvest using
 * timezone-independent calendar-day arithmetic.
 */
export function evaluateDarSafety(
  treatmentDateStr: string,
  darDays: number,
  checkDateStr?: string
): {
  isLocked: boolean;
  harvestAllowedDateStr: string;
  daysRemaining: number;
} {
  const MS_PER_DAY = 1000 * 60 * 60 * 24;
  const treatmentDayMs = toUtcCalendarDayMs(treatmentDateStr);
  const safeDarDays = Number.isFinite(darDays) ? Math.trunc(darDays) : 0;
  const allowedDayMs = treatmentDayMs + safeDarDays * MS_PER_DAY;
  const checkDayMs = toUtcCalendarDayMs(checkDateStr);

  const diffDays = Math.round((allowedDayMs - checkDayMs) / MS_PER_DAY);
  const isLocked = diffDays > 0;
  const daysRemaining = isLocked ? diffDays : 0;

  const allowedDate = new Date(allowedDayMs);
  const yyyy = allowedDate.getUTCFullYear();
  const mm = String(allowedDate.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(allowedDate.getUTCDate()).padStart(2, '0');
  const harvestAllowedDateStr = `${yyyy}-${mm}-${dd}`;

  return {
    isLocked,
    harvestAllowedDateStr,
    daysRemaining,
  };
}

/**
 * Calculates seasonal piecework wage for field harvesters (tâcherons).
 */
export function calculatePieceworkWage(
  cratesCollected: number,
  ratePerCrateDzd: number,
  cashAdvancePaidDzd: number = 0
): {
  grossWageDzd: number;
  advanceDzd: number;
  netDueDzd: number;
} {
  const grossWage = Math.max(0, cratesCollected * ratePerCrateDzd);
  const advance = Math.max(0, cashAdvancePaidDzd);
  const netDue = Math.max(0, grossWage - advance);
  return {
    grossWageDzd: grossWage,
    advanceDzd: advance,
    netDueDzd: netDue,
  };
}

export const calculateWorkerPieceworkWage = calculatePieceworkWage;

/**
 * Computes official ONIL raw cow milk subsidy (12 DZD/L standard)
 * excluding milk dumped under veterinary antibiotic withholding.
 */
export function computeOnilMilkSubsidy(
  totalLiters: number,
  rejectedWithholdingLiters: number = 0,
  subsidyRateDzd: number = 12.0
): {
  conformingLiters: number;
  rejectedLiters: number;
  subsidyAmountDzd: number;
} {
  const conforming = Math.max(0, totalLiters - rejectedWithholdingLiters);
  const subsidyAmount = Math.round(conforming * subsidyRateDzd);
  return {
    conformingLiters: conforming,
    rejectedLiters: rejectedWithholdingLiters,
    subsidyAmountDzd: subsidyAmount,
  };
}

/**
 * Calculates net merchantable weight on weighbridge (double pesée pont-bascule).
 * Net = Gross - Truck Tare - (Crates Count * Crate Unit Tare).
 */
export function calculateWeighbridgeNetWeight(
  grossWeightKg: number,
  truckTareKg: number,
  crateCount: number = 0,
  crateUnitTareKg: number = 1.8
): {
  totalCrateTareKg: number;
  netWeightKg: number;
  netWeightQuintaux: number;
  isValid: boolean;
} {
  const totalCrateTare = Math.round(crateCount * crateUnitTareKg);
  const netKg = grossWeightKg - truckTareKg - totalCrateTare;
  const netQuintaux = Math.round((netKg / 100) * 100) / 100;
  const isValid = grossWeightKg > truckTareKg && netKg > 0;
  return {
    totalCrateTareKg: totalCrateTare,
    netWeightKg: Math.max(0, netKg),
    netWeightQuintaux: Math.max(0, netQuintaux),
    isValid,
  };
}

/**
 * UNVERIFIED SCHEDULE — Pending Algerian CPA / accountant sign-off against active DGI Loi de Finances.
 * Agricultural cash stamp schedule (legacy Art. 317 draft brackets; non-cash exempt).
 */
export const AGRI_TIMBRE_SCHEDULE_STATUS = {
  verificationStatus: 'unverified' as const,
  scheduleName: 'agri_art_317_draft',
  note: 'Unverified schedule pending accountant sign-off (LF 2025/2026 cash stamp verification required).',
};

export function calculateArt317Timbre(
  amountDzd: number,
  paymentMethod: string = 'cash'
): number {
  if (paymentMethod !== 'cash' && paymentMethod !== 'especes') {
    return 0;
  }
  if (amountDzd <= 5000) {
    return 0;
  }
  if (amountDzd <= 10000) {
    return 50;
  }
  if (amountDzd <= 20000) {
    return 100;
  }
  if (amountDzd <= 50000) {
    return 200;
  }
  if (amountDzd <= 100000) {
    return 400;
  }
  // Above 100,000 DZD: 1% with statutory cap of 2,500 DZD
  const proportional = Math.round(amountDzd * 0.01);
  return Math.min(2500, proportional);
}
