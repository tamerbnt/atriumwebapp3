/**
 * Algerian Labor Code & Statutory Payroll Calculation Engine
 * 
 * Complies with:
 * - Loi 90-11 relative aux relations de travail (Algérie)
 * - Décret exécutif n° 21-507 (Barème de l'Impôt sur le Revenu Global - IRG 2022)
 * - Loi de Finances 2022 / 2024 (Exonération totale <= 30 000 DZD et abattement de 40%)
 * - Cotisations de Sécurité Sociale (CNAS): Salariale 9%, Patronale 26%
 */

import type { StatutoryRateSet } from '../lib/supabase/services/referenceDataService';
import type {
  PayrollRoundingMode,
  StaffAttendanceDayStatus,
  StaffAttendanceLogRecord,
  StaffMember,
  StaffPayrollSlipRecord,
  StatutoryRateSnapshot,
} from '../types/index';

export const PAYROLL_CALCULATION_VERSION = 'dz-payroll-v2';

export type PayrollHoldReason =
  | 'missing_base_salary'
  | 'status_on_leave'
  | 'status_frozen'
  | 'status_vacation'
  | 'mid_month_hire'
  | 'mid_month_exit'
  | 'not_yet_hired'
  | 'terminated_before_period'
  | 'unpaid_leave_logged'
  | 'absent_unjustified_logged'
  | 'half_day_logged';

export interface AlgerianPayrollInput {
  baseSalary: number; // Contractual base salary (DZD) — must be > 0 for automated calc
  periodMonth?: number; // 1-12
  periodYear?: number; // e.g. 2026
  workedDays?: number; // Days worked in the month (defaults to period standard working days)
  standardDays?: number; // Standard working days in month (computed from calendar if omitted)
  primesCotisables?: { label: string; amount: number }[]; // Subject to CNAS & IRG
  primesNonImposables?: { label: string; amount: number }[]; // Explicitly configured non-taxable allowances only
  overtimeHours50?: number; // Overtime hours at +50%
  overtimeHours100?: number; // Overtime hours at +100%
  hourlyRate?: number; // Base hourly rate (derived strictly from baseSalary / (standardDays * 8), 0 if baseSalary <= 0)
  unexcusedAbsenceDays?: number; // Absent days to deduct
  advancesDeducted?: number; // Cash advances (Acomptes) already paid
  otherDeductions?: number; // Other deductions (loans, etc.)
  statutoryRateSet?: StatutoryRateSet | null;
  roundingMode?: PayrollRoundingMode;
}

export interface AlgerianPayrollResult {
  baseSalary: number;
  actualBaseSalary: number; // Adjusted for worked/absent days
  workedDays: number;
  standardDays: number;
  hourlyRate: number;
  overtimeAmount: number;
  primesCotisables: { label: string; amount: number }[];
  totalPrimesCotisables: number;
  salaireBrutCotisable: number; // Base + Primes cotisables + Overtime
  cnasSalarial: number; // 9.0% default
  cnasPatronal: number; // 26.0% default
  salaireBrutImposable: number; // Brut Cotisable - CNAS Salarial
  irgTax: number; // Progressive IRG 2022 after 40% rebate
  theoreticalIrg: number; // IRG before abatement
  irgRebate: number; // 40% abatement applied (min 1000, max 1500)
  primesNonImposables: { label: string; amount: number }[];
  totalPrimesNonImposables: number;
  requestedAdvances: number;
  acomptesDeduits: number;
  advanceCarryover: number;
  autresRetenues: number;
  totalRetenues: number; // CNAS + IRG + Acomptes + Autres
  netAPayer: number; // Final take-home wage in DZD
  coutTotalEmployeur: number; // Brut Cotisable + CNAS Patronale + Primes Non Imposables
  rateSetId: string | null;
  rateBasis: 'legacy' | 'versioned';
  rateVersionCode: string;
  rateVerificationStatus: 'unverified' | 'verified' | 'superseded';
  rateSnapshot: StatutoryRateSnapshot | null;
  snmgDzd: number | null;
  belowSnmgWarning: boolean;
  missingStatutoryParams: string[];
  roundingMode: PayrollRoundingMode;
  calculationVersion: string;
  warnings: string[];
  isBlocked: boolean;
  holdReasons: PayrollHoldReason[];
}

export function roundPayrollAmount(
  value: number,
  mode: PayrollRoundingMode = 'half_away_from_zero'
): number {
  if (!Number.isFinite(value)) return 0;
  switch (mode) {
    case 'floor':
      return Math.floor(value);
    case 'ceil':
      return Math.ceil(value);
    case 'half_even': {
      const floorVal = Math.floor(value);
      const diff = Math.abs(value - floorVal);
      if (Math.abs(diff - 0.5) < 1e-9) {
        return floorVal % 2 === 0 ? floorVal : floorVal + 1;
      }
      return Math.round(value);
    }
    case 'half_away_from_zero':
    default:
      return value >= 0 ? Math.floor(value + 0.5) : Math.ceil(value - 0.5);
  }
}

/**
 * Computes actual Sun-Thu calendar working days for a given month/year in Algeria
 * instead of assuming a hardcoded 22-day constant.
 */
export function computeWorkingDaysInMonth(month: number, year: number): number {
  if (!Number.isFinite(month) || !Number.isFinite(year) || month < 1 || month > 12) {
    return 0;
  }
  const daysInMonth = new Date(year, month, 0).getDate();
  let workingDays = 0;
  for (let day = 1; day <= daysInMonth; day++) {
    const dow = new Date(year, month - 1, day).getDay(); // 0=Sun..6=Sat; weekend Fri(5), Sat(6)
    if (dow !== 5 && dow !== 6) {
      workingDays += 1;
    }
  }
  return workingDays;
}

const VALID_GRID_STATUSES: ReadonlySet<StaffAttendanceDayStatus> = new Set([
  'present',
  'late',
  'half_day',
  'absent_justified',
  'absent_unjustified',
  'vacation',
  'rest',
]);

export function parseAttendanceDayStatusFromNotes(notes?: string | null): StaffAttendanceDayStatus | undefined {
  if (!notes) return undefined;
  const match = notes.match(/\[GRID_STATUS:([a-z_]+)\]/i);
  if (!match) return undefined;
  const candidate = match[1].toLowerCase() as StaffAttendanceDayStatus;
  return VALID_GRID_STATUSES.has(candidate) ? candidate : undefined;
}

export function resolveLogDayStatus(log: StaffAttendanceLogRecord): StaffAttendanceDayStatus {
  if (log.dayStatus && VALID_GRID_STATUSES.has(log.dayStatus)) {
    return log.dayStatus;
  }
  const parsed = parseAttendanceDayStatusFromNotes(log.notes);
  if (parsed) return parsed;
  if ((log.lateMinutes ?? 0) > 0) return 'late';
  return 'present';
}

export function formatGridStatusNotes(status: StaffAttendanceDayStatus, customNote?: string): string {
  const baseTag = `[GRID_STATUS:${status}]`;
  const cleanNote = customNote?.replace(/\[GRID_STATUS:[a-z_]+\]\s*/gi, '').trim();
  return cleanNote ? `${baseTag} ${cleanNote}` : `${baseTag} Weekly attendance grid update`;
}

/**
 * Resolves the latest append-only status per date for a staff member.
 * Later timestamp wins; array order tie-breaks newest-first prepended logs.
 */
export function resolveEffectiveAttendanceByDate(
  logs: StaffAttendanceLogRecord[],
  staffId: string
): Map<string, { status: StaffAttendanceDayStatus; log: StaffAttendanceLogRecord }> {
  const result = new Map<string, { status: StaffAttendanceDayStatus; log: StaffAttendanceLogRecord; tsMs: number }>();
  for (const log of logs) {
    if (log.staffId !== staffId || !log.date) continue;
    const tsMs = Date.parse(log.timestamp || `${log.date}T00:00:00Z`) || 0;
    const existing = result.get(log.date);
    if (!existing || tsMs > existing.tsMs) {
      result.set(log.date, {
        status: resolveLogDayStatus(log),
        log,
        tsMs,
      });
    }
  }
  const clean = new Map<string, { status: StaffAttendanceDayStatus; log: StaffAttendanceLogRecord }>();
  for (const [dateStr, entry] of result.entries()) {
    clean.set(dateStr, { status: entry.status, log: entry.log });
  }
  return clean;
}

export function evaluateStaffPayrollHolds(params: {
  member: Pick<StaffMember, 'id' | 'salary' | 'status' | 'hireDate' | 'terminationDate' | 'notes'>;
  periodMonth: number;
  periodYear: number;
  attendanceLogs: StaffAttendanceLogRecord[];
}): { isBlocked: boolean; holdReasons: PayrollHoldReason[]; periodStart: string; periodEnd: string } {
  const { member, periodMonth, periodYear, attendanceLogs } = params;
  const paddedMonth = String(periodMonth).padStart(2, '0');
  const lastDay = new Date(periodYear, periodMonth, 0).getDate();
  const periodStart = `${periodYear}-${paddedMonth}-01`;
  const periodEnd = `${periodYear}-${paddedMonth}-${String(lastDay).padStart(2, '0')}`;

  const reasons = new Set<PayrollHoldReason>();

  if (!Number.isFinite(member.salary) || Number(member.salary) <= 0) {
    reasons.add('missing_base_salary');
  }

  if (member.status === 'on_leave') reasons.add('status_on_leave');
  if (member.status === 'frozen') reasons.add('status_frozen');
  if (member.status === 'vacation') reasons.add('status_vacation');

  const hireDate = (member.hireDate || '').slice(0, 10);
  if (hireDate) {
    if (hireDate > periodEnd) {
      reasons.add('not_yet_hired');
    } else if (hireDate > periodStart && hireDate <= periodEnd) {
      reasons.add('mid_month_hire');
    }
  }

  const terminationDate = (member.terminationDate || '').slice(0, 10);
  if (terminationDate) {
    if (terminationDate < periodStart) {
      reasons.add('terminated_before_period');
    } else if (terminationDate >= periodStart && terminationDate < periodEnd) {
      reasons.add('mid_month_exit');
    }
  }

  if (member.notes && /unpaid\s*leave|sans\s*solde|cong[eé]\s+sans\s+solde/i.test(member.notes)) {
    reasons.add('unpaid_leave_logged');
  }

  const effectiveByDate = resolveEffectiveAttendanceByDate(attendanceLogs, member.id);
  for (const [dateStr, entry] of effectiveByDate.entries()) {
    if (dateStr < periodStart || dateStr > periodEnd) continue;
    if (entry.status === 'absent_unjustified') {
      reasons.add('absent_unjustified_logged');
    } else if (entry.status === 'half_day') {
      reasons.add('half_day_logged');
    } else if (entry.status === 'vacation') {
      reasons.add('unpaid_leave_logged');
    }
    if (entry.log.notes && /unpaid\s*leave|sans\s*solde|cong[eé]\s+sans\s+solde/i.test(entry.log.notes)) {
      reasons.add('unpaid_leave_logged');
    }
  }

  const holdReasons = Array.from(reasons);
  return {
    isBlocked: holdReasons.length > 0,
    holdReasons,
    periodStart,
    periodEnd,
  };
}

/**
 * Allocates a per-business sequential MAT-NNNN matricule, preserving any
 * previously assigned matricule and scanning existing slips/staff so numbers
 * never collide or depend on legacy gym-prefixed identifiers.
 */
export function allocateNextStaffMatricule(params: {
  member: Pick<StaffMember, 'id' | 'businessId' | 'matricule'>;
  existingSlip?: Pick<StaffPayrollSlipRecord, 'matricule'> | null;
  allStaff: Array<Pick<StaffMember, 'id' | 'businessId' | 'matricule'>>;
  allSlips: Array<Pick<StaffPayrollSlipRecord, 'staffId' | 'matricule' | 'payrollRunId'>>;
  allocatedThisRun: Set<string>;
  businessId?: string;
}): string {
  const existing =
    params.existingSlip?.matricule?.trim() || params.member.matricule?.trim();
  if (existing && !/^MAT-GYM-/i.test(existing)) {
    params.allocatedThisRun.add(existing);
    return existing;
  }

  const bizStaffIds = new Set(
    params.allStaff
      .filter((s) => !params.businessId || !s.businessId || s.businessId === params.businessId)
      .map((s) => s.id)
  );

  let maxNum = 0;
  const collectNum = (val?: string | null) => {
    if (!val) return;
    const match = val.match(/^MAT-(\d{1,8})$/i);
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  };

  for (const s of params.allStaff) {
    if (!params.businessId || !s.businessId || s.businessId === params.businessId) {
      collectNum(s.matricule);
    }
  }
  for (const sl of params.allSlips) {
    if (bizStaffIds.size === 0 || bizStaffIds.has(sl.staffId)) {
      collectNum(sl.matricule);
    }
  }
  for (const used of params.allocatedThisRun) {
    collectNum(used);
  }

  let candidateNum = maxNum + 1;
  let candidate = `MAT-${String(candidateNum).padStart(4, '0')}`;
  while (params.allocatedThisRun.has(candidate)) {
    candidateNum += 1;
    candidate = `MAT-${String(candidateNum).padStart(4, '0')}`;
  }
  params.allocatedThisRun.add(candidate);
  return candidate;
}

export function buildStatutoryRateSnapshot(rate: StatutoryRateSet | null | undefined): StatutoryRateSnapshot | null {
  if (!rate) return null;
  return {
    versionId: rate.id,
    versionCode: rate.versionCode,
    effectiveFrom: rate.effectiveFrom ?? null,
    verificationStatus: rate.verificationStatus,
    cnasSalarialRate: rate.cnasSalarialRate,
    cnasPatronalRate: rate.cnasPatronalRate,
    irgBrackets: rate.irgBrackets ? rate.irgBrackets.map((b) => ({ ...b })) : null,
    irgAbatementRate: rate.irgAbatementRate,
    irgAbatementMinDzd: rate.irgAbatementMinDzd,
    irgAbatementMaxDzd: rate.irgAbatementMaxDzd,
    irgExemptionThresholdDzd: rate.irgExemptionThresholdDzd,
    irgTransitionalMaxDzd: rate.irgTransitionalMaxDzd,
    irgTransitionalConfig: rate.irgTransitionalConfig ? { ...rate.irgTransitionalConfig } : null,
    snmgDzd: rate.snmgDzd ?? null,
    overtimeMultiplier50: rate.overtimeMultiplier50,
    overtimeMultiplier100: rate.overtimeMultiplier100,
    roundingMode: rate.roundingMode ?? 'half_away_from_zero',
    roundingModeVerified: Boolean(rate.roundingModeVerified),
    calculationVersion: PAYROLL_CALCULATION_VERSION,
  };
}

/**
 * Calculates Algerian IRG (Impôt sur le Revenu Global) according to Barème 2022
 * (Décret exécutif n° 21-507 / Loi de Finances)
 */
export function calculateIrg2022(
  taxableGross: number,
  rateSet?: StatutoryRateSet | null,
  roundingModeOverride?: PayrollRoundingMode
): {
  finalIrg: number;
  theoreticalIrg: number;
  rebate: number;
} {
  const roundingMode: PayrollRoundingMode =
    roundingModeOverride ?? rateSet?.roundingMode ?? 'half_away_from_zero';
  // Statutory IRG taxable base is truncated to whole dinars
  const brutImp = Math.floor(Math.max(0, taxableGross));

  const exemptionThreshold = rateSet?.irgExemptionThresholdDzd ?? 30000;
  const transitionalMax = rateSet?.irgTransitionalMaxDzd ?? 35000;
  const abatementRate = rateSet?.irgAbatementRate ?? 0.4;
  const abatementMin = rateSet?.irgAbatementMinDzd ?? 1000;
  const abatementMax = rateSet?.irgAbatementMaxDzd ?? 1500;

  if (brutImp <= exemptionThreshold) {
    return { finalIrg: 0, theoreticalIrg: 0, rebate: 0 };
  }

  let tax = 0;
  const brackets =
    rateSet?.irgBrackets && rateSet.irgBrackets.length > 0
      ? rateSet.irgBrackets
      : [
          { min_dzd: 0, max_dzd: 20000, rate: 0 },
          { min_dzd: 20001, max_dzd: 40000, rate: 0.23 },
          { min_dzd: 40001, max_dzd: 80000, rate: 0.27 },
          { min_dzd: 80001, max_dzd: 160000, rate: 0.3 },
          { min_dzd: 160001, max_dzd: null, rate: 0.35 },
        ];

  for (const b of brackets) {
    const lowerFloor = b.min_dzd > 0 ? b.min_dzd - 1 : 0;
    if (brutImp > lowerFloor && b.rate > 0) {
      const capped = b.max_dzd != null ? Math.min(brutImp, b.max_dzd) : brutImp;
      const slice = Math.max(0, capped - lowerFloor);
      tax += slice * b.rate;
    }
  }

  const theoreticalIrg = roundPayrollAmount(tax, roundingMode);

  let rebate = theoreticalIrg * abatementRate;
  if (rebate < abatementMin) rebate = Math.min(abatementMin, theoreticalIrg);
  if (rebate > abatementMax) rebate = abatementMax;

  const roundedRebate = roundPayrollAmount(rebate, roundingMode);
  const irgAfterRebate = Math.max(0, theoreticalIrg - roundedRebate);

  if (
    transitionalMax > exemptionThreshold &&
    brutImp > exemptionThreshold &&
    brutImp < transitionalMax
  ) {
    const span = transitionalMax - exemptionThreshold;
    const transitionalIrg = Math.max(
      0,
      roundPayrollAmount((irgAfterRebate * (brutImp - exemptionThreshold)) / span, roundingMode)
    );
    return {
      finalIrg: transitionalIrg,
      theoreticalIrg,
      rebate: roundPayrollAmount(theoreticalIrg - transitionalIrg, roundingMode),
    };
  }

  return {
    finalIrg: roundPayrollAmount(irgAfterRebate, roundingMode),
    theoreticalIrg,
    rebate: roundedRebate,
  };
}

/**
 * Full Algerian Gross-to-Net Payroll Computation Engine (Zero hidden monetary defaults)
 */
export function calculateAlgerianGrossToNet(input: AlgerianPayrollInput): AlgerianPayrollResult {
  const rateSet = input.statutoryRateSet ?? null;
  const roundingMode: PayrollRoundingMode =
    input.roundingMode ?? rateSet?.roundingMode ?? 'half_away_from_zero';
  const now = new Date();
  const refMonth = input.periodMonth ?? now.getMonth() + 1;
  const refYear = input.periodYear ?? now.getFullYear();

  const standardDays =
    input.standardDays !== undefined && input.standardDays > 0
      ? input.standardDays
      : computeWorkingDaysInMonth(refMonth, refYear);
  const unexcusedAbsenceDays = Math.max(0, input.unexcusedAbsenceDays ?? 0);
  const workedDays = Math.max(0, (input.workedDays ?? standardDays) - unexcusedAbsenceDays);

  const rawBaseSalary = Number(input.baseSalary);
  const baseSalary = Number.isFinite(rawBaseSalary) && rawBaseSalary > 0 ? rawBaseSalary : 0;
  const isUuidRate = Boolean(rateSet?.id && /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(rateSet.id));
  const snmgDzd = rateSet?.snmgDzd ?? null;
  const missingStatutoryParams = snmgDzd === null ? ['snmg_dzd'] : [];

  const warnings: string[] = [];
  if (!rateSet || !rateSet.roundingModeVerified) {
    warnings.push('rounding_mode_unverified');
  }
  if (!input.primesNonImposables || input.primesNonImposables.length === 0) {
    warnings.push('allowances_not_configured');
  }
  if (input.standardDays === undefined && (!input.periodMonth || !input.periodYear)) {
    warnings.push('standard_days_calendar_inferred');
  }

  if (baseSalary <= 0) {
    warnings.push('missing_base_salary');
    return {
      baseSalary: 0,
      actualBaseSalary: 0,
      workedDays: 0,
      standardDays,
      hourlyRate: 0,
      overtimeAmount: 0,
      primesCotisables: [],
      totalPrimesCotisables: 0,
      salaireBrutCotisable: 0,
      cnasSalarial: 0,
      cnasPatronal: 0,
      salaireBrutImposable: 0,
      irgTax: 0,
      theoreticalIrg: 0,
      irgRebate: 0,
      primesNonImposables: [],
      totalPrimesNonImposables: 0,
      requestedAdvances: Math.max(0, input.advancesDeducted ?? 0),
      acomptesDeduits: 0,
      advanceCarryover: Math.max(0, input.advancesDeducted ?? 0),
      autresRetenues: 0,
      totalRetenues: 0,
      netAPayer: 0,
      coutTotalEmployeur: 0,
      rateSetId: isUuidRate ? rateSet!.id : null,
      rateBasis: isUuidRate && !rateSet?.isLegacyBaseline ? 'versioned' : 'legacy',
      rateVersionCode: rateSet?.versionCode ?? 'DZ-CODE-BASELINE-UNVERIFIED',
      rateVerificationStatus: rateSet?.verificationStatus ?? 'unverified',
      rateSnapshot: buildStatutoryRateSnapshot(rateSet),
      snmgDzd,
      belowSnmgWarning: false,
      missingStatutoryParams,
      roundingMode,
      calculationVersion: PAYROLL_CALCULATION_VERSION,
      warnings,
      isBlocked: true,
      holdReasons: ['missing_base_salary'],
    };
  }

  const hourlyRate =
    input.hourlyRate !== undefined
      ? Math.max(0, input.hourlyRate)
      : standardDays > 0
      ? baseSalary / (standardDays * 8)
      : 0;

  const actualBaseSalary =
    standardDays > 0
      ? roundPayrollAmount((baseSalary / standardDays) * workedDays, roundingMode)
      : baseSalary;

  const ot50Hours = Math.max(0, input.overtimeHours50 ?? 0);
  const ot100Hours = Math.max(0, input.overtimeHours100 ?? 0);
  const ot50Mult = rateSet?.overtimeMultiplier50 ?? 1.5;
  const ot100Mult = rateSet?.overtimeMultiplier100 ?? 2.0;
  const overtimeAmount = roundPayrollAmount(
    ot50Hours * hourlyRate * ot50Mult + ot100Hours * hourlyRate * ot100Mult,
    roundingMode
  );

  const primesCotisables = [...(input.primesCotisables ?? [])];
  if (overtimeAmount > 0) {
    primesCotisables.push({ label: 'Heures Supplémentaires', amount: overtimeAmount });
  }
  const totalPrimesCotisables = primesCotisables.reduce((sum, p) => sum + p.amount, 0);

  const salaireBrutCotisable = actualBaseSalary + totalPrimesCotisables;

  const cnasSalarialRate = rateSet?.cnasSalarialRate ?? 0.09;
  const cnasPatronalRate = rateSet?.cnasPatronalRate ?? 0.26;
  const cnasSalarial = roundPayrollAmount(salaireBrutCotisable * cnasSalarialRate, roundingMode);
  const cnasPatronal = roundPayrollAmount(salaireBrutCotisable * cnasPatronalRate, roundingMode);

  const salaireBrutImposable = Math.max(0, salaireBrutCotisable - cnasSalarial);

  const { finalIrg, theoreticalIrg, rebate } = calculateIrg2022(
    salaireBrutImposable,
    rateSet,
    roundingMode
  );

  // Zero fabricated Panier (600) or Transport (4000) allowances; only apply explicitly configured allowances
  const primesNonImposables =
    input.primesNonImposables && input.primesNonImposables.length > 0
      ? [...input.primesNonImposables]
      : [];
  const totalPrimesNonImposables = primesNonImposables.reduce((sum, p) => sum + p.amount, 0);

  const autresRetenues = Math.max(0, input.otherDeductions ?? 0);
  const netBeforeAdvances = Math.max(
    0,
    salaireBrutImposable - finalIrg + totalPrimesNonImposables - autresRetenues
  );
  const requestedAdvances = Math.max(0, input.advancesDeducted ?? 0);
  const acomptesDeduits = Math.min(requestedAdvances, netBeforeAdvances);
  const advanceCarryover = Math.max(0, requestedAdvances - acomptesDeduits);

  const totalRetenues = cnasSalarial + finalIrg + acomptesDeduits + autresRetenues;
  const netAPayer = Math.max(0, netBeforeAdvances - acomptesDeduits);
  const coutTotalEmployeur = salaireBrutCotisable + cnasPatronal + totalPrimesNonImposables;
  const belowSnmgWarning = snmgDzd !== null && baseSalary > 0 && baseSalary < snmgDzd;

  return {
    baseSalary,
    actualBaseSalary,
    workedDays,
    standardDays,
    hourlyRate: roundPayrollAmount(hourlyRate, roundingMode),
    overtimeAmount,
    primesCotisables,
    totalPrimesCotisables,
    salaireBrutCotisable,
    cnasSalarial,
    cnasPatronal,
    salaireBrutImposable,
    irgTax: finalIrg,
    theoreticalIrg,
    irgRebate: rebate,
    primesNonImposables,
    totalPrimesNonImposables,
    requestedAdvances,
    acomptesDeduits,
    advanceCarryover,
    autresRetenues,
    totalRetenues,
    netAPayer,
    coutTotalEmployeur,
    rateSetId: isUuidRate ? rateSet!.id : null,
    rateBasis: isUuidRate && !rateSet?.isLegacyBaseline ? 'versioned' : 'legacy',
    rateVersionCode: rateSet?.versionCode ?? 'DZ-CODE-BASELINE-UNVERIFIED',
    rateVerificationStatus: rateSet?.verificationStatus ?? 'unverified',
    rateSnapshot: buildStatutoryRateSnapshot(rateSet),
    snmgDzd,
    belowSnmgWarning,
    missingStatutoryParams,
    roundingMode,
    calculationVersion: PAYROLL_CALCULATION_VERSION,
    warnings,
    isBlocked: false,
    holdReasons: [],
  };
}

/**
 * Converts a numeric DZD amount to formal legal French text for Algerian payslips
 */
export function numberToAlgerianWordsFR(amount: number): string {
  const units = ['', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf'];
  const teens = ['dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize', 'dix-sept', 'dix-huit', 'dix-neuf'];
  const tens = ['', 'dix', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante', 'soixante-dix', 'quatre-vingts', 'quatre-vingt-dix'];

  const n = Math.floor(Math.abs(amount));
  if (n === 0) return 'Zéro dinar algérien';

  function convertHundreds(val: number): string {
    let str = '';
    const h = Math.floor(val / 100);
    const r = val % 100;

    if (h === 1) str += 'cent ';
    else if (h > 1) str += units[h] + ' cents ';

    if (r >= 10 && r < 20) {
      str += teens[r - 10] + ' ';
    } else {
      const t = Math.floor(r / 10);
      const u = r % 10;
      if (t === 7 || t === 9) {
        str += tens[t - 1] + '-' + teens[u] + ' ';
      } else {
        if (t > 0) str += tens[t] + (u === 1 ? ' et ' : u > 0 ? '-' : ' ');
        if (u > 0 && u !== 1) str += units[u] + ' ';
        else if (u === 1 && t !== 1) str += 'un ';
      }
    }
    return str.trim();
  }

  const millions = Math.floor(n / 1000000);
  const thousands = Math.floor((n % 1000000) / 1000);
  const remainder = n % 1000;

  let result = '';
  if (millions > 0) {
    result += (millions === 1 ? 'un million ' : convertHundreds(millions) + ' millions ');
  }
  if (thousands > 0) {
    result += (thousands === 1 ? 'mille ' : convertHundreds(thousands) + ' mille ');
  }
  if (remainder > 0) {
    result += convertHundreds(remainder);
  }

  return result.trim().charAt(0).toUpperCase() + result.trim().slice(1) + ' dinars algériens';
}

export function numberToAlgerianWordsEN(amount: number): string {
  const units = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
  const teens = ['ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
  const tens = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

  const n = Math.floor(Math.abs(amount));
  if (n === 0) return 'Zero Algerian dinars';

  function convertHundreds(val: number): string {
    const parts: string[] = [];
    const h = Math.floor(val / 100);
    const r = val % 100;
    if (h > 0) parts.push(`${units[h]} hundred`);
    if (r >= 10 && r < 20) {
      parts.push(teens[r - 10]);
    } else if (r > 0) {
      const t = Math.floor(r / 10);
      const u = r % 10;
      if (t > 0 && u > 0) parts.push(`${tens[t]}-${units[u]}`);
      else if (t > 0) parts.push(tens[t]);
      else parts.push(units[u]);
    }
    return parts.join(' ');
  }

  const millions = Math.floor(n / 1_000_000);
  const thousands = Math.floor((n % 1_000_000) / 1000);
  const remainder = n % 1000;
  const segments: string[] = [];
  if (millions > 0) segments.push(`${convertHundreds(millions)} million`);
  if (thousands > 0) segments.push(`${convertHundreds(thousands)} thousand`);
  if (remainder > 0) segments.push(convertHundreds(remainder));
  const text = segments.join(' ').trim();
  return `${text.charAt(0).toUpperCase()}${text.slice(1)} Algerian ${n === 1 ? 'dinar' : 'dinars'}`;
}

export function numberToAlgerianWordsAR(amount: number): string {
  const n = Math.floor(Math.abs(amount));
  if (n === 0) return 'صفر دينار جزائري';
  const ones = ['', 'واحد', 'اثنان', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة'];
  const teens = ['عشرة', 'أحد عشر', 'اثنا عشر', 'ثلاثة عشر', 'أربعة عشر', 'خمسة عشر', 'ستة عشر', 'سبعة عشر', 'ثمانية عشر', 'تسعة عشر'];
  const tens = ['', 'عشرة', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'];
  const hundreds = ['', 'مائة', 'مائتان', 'ثلاثمائة', 'أربعمائة', 'خمسمائة', 'ستمائة', 'سبعمائة', 'ثمانمائة', 'تسعمائة'];

  function convertUnder1000(val: number): string {
    const parts: string[] = [];
    const h = Math.floor(val / 100);
    const r = val % 100;
    if (h > 0) parts.push(hundreds[h]);
    if (r >= 10 && r < 20) {
      parts.push(teens[r - 10]);
    } else if (r > 0) {
      const t = Math.floor(r / 10);
      const u = r % 10;
      if (u > 0 && t > 0) parts.push(`${ones[u]} و${tens[t]}`);
      else if (t > 0) parts.push(tens[t]);
      else parts.push(ones[u]);
    }
    return parts.join(' و');
  }

  const millions = Math.floor(n / 1_000_000);
  const thousands = Math.floor((n % 1_000_000) / 1000);
  const remainder = n % 1000;
  const segments: string[] = [];
  if (millions > 0) {
    if (millions === 1) segments.push('مليون');
    else if (millions === 2) segments.push('مليونان');
    else segments.push(`${convertUnder1000(millions)} ${millions <= 10 ? 'ملايين' : 'مليون'}`);
  }
  if (thousands > 0) {
    if (thousands === 1) segments.push('ألف');
    else if (thousands === 2) segments.push('ألفان');
    else segments.push(`${convertUnder1000(thousands)} ${thousands <= 10 ? 'آلاف' : 'ألف'}`);
  }
  if (remainder > 0) segments.push(convertUnder1000(remainder));
  return `${segments.join(' و')} دينار جزائري`;
}

export function numberToAlgerianWords(amount: number, language: string = 'fr'): string {
  if (language === 'ar') return numberToAlgerianWordsAR(amount);
  if (language === 'en') return numberToAlgerianWordsEN(amount);
  return numberToAlgerianWordsFR(amount);
}

