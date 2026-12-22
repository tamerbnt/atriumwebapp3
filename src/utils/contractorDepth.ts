/**
 * Atrium ERP & CRM - Phase 3 Step 15 (7.15 construction_contractor) Depth Rules Engine
 * Pure, deterministic helpers for BTP & Electrical/Plumbing Contracting:
 * - Site Job Costing (budget vs actual across BOQ, Caisse/Requisitions, Subcontractor Statements, Equipment, Daily Payroll)
 * - BOQ Quantity Revision Guard (blocks reducing plannedQty < GREATEST(executedQty, billedQty) once DGP exists)
 * - Cumulative Billing Cap (previousCumul + periodGross <= contractAmount + approvedAvenants)
 * - Retention Release Eligibility & Cap (Provisional/Definitive handover or Bank Caution replacement)
 * - Overlapping CACOBATPH Weather Claim Date Detection per project
 * - Concrete 28-Day MPa Alert & Pour Sign-Off Lock
 * - Bank Guarantee Exposure, Site Stock Requisitions, Subcontractor Statement, Daily Worker Payroll, Tender Price Study & Electrical/Plumbing Intervention
 */

import { validateConcreteStrength } from './contractorRules';

export type ConcreteGrade = 'B15' | 'B20' | 'B25' | 'B30' | 'B35';

export function getConcreteGradeTargetMpa(grade: ConcreteGrade | string): number {
  switch (grade) {
    case 'B15':
      return 15;
    case 'B20':
      return 20;
    case 'B25':
      return 25;
    case 'B30':
      return 30;
    case 'B35':
      return 35;
    default:
      return 25;
  }
}

export interface SiteJobCostingInput {
  contractAmountDzd: number;
  approvedAvenantsDzd: number;
  boqExecutedDzd: number;
  caisseSpentDzd: number;
  materialRequisitionsDeliveredDzd: number;
  subcontractorStatementsGrossDzd: number;
  equipmentHoursCostDzd: number;
  dailyWorkerPayrollDzd: number;
}

export interface SiteJobCostingSummary {
  revisedContractBudgetDzd: number;
  boqExecutedDzd: number;
  materialsAndCaisseCostDzd: number;
  subcontractorCostDzd: number;
  equipmentCostDzd: number;
  laborPayrollCostDzd: number;
  totalActualCostDzd: number;
  grossMarginDzd: number;
  marginPercent: number;
  budgetConsumedPercent: number;
  isOverBudget: boolean;
}

export function computeSiteJobCosting(input: SiteJobCostingInput): SiteJobCostingSummary {
  const revisedBudget = Math.max(0, Math.round((input.contractAmountDzd || 0) + (input.approvedAvenantsDzd || 0)));
  const boqExecutedDzd = Math.max(0, Math.round(input.boqExecutedDzd || 0));
  const materialsAndCaisseCostDzd = Math.max(
    0,
    Math.round((input.caisseSpentDzd || 0) + (input.materialRequisitionsDeliveredDzd || 0))
  );
  const subcontractorCostDzd = Math.max(0, Math.round(input.subcontractorStatementsGrossDzd || 0));
  const equipmentCostDzd = Math.max(0, Math.round(input.equipmentHoursCostDzd || 0));
  const laborPayrollCostDzd = Math.max(0, Math.round(input.dailyWorkerPayrollDzd || 0));

  const totalActualCostDzd =
    materialsAndCaisseCostDzd + subcontractorCostDzd + equipmentCostDzd + laborPayrollCostDzd;

  const grossMarginDzd = boqExecutedDzd - totalActualCostDzd;
  const marginPercent = boqExecutedDzd > 0 ? Number(((grossMarginDzd / boqExecutedDzd) * 100).toFixed(2)) : 0;
  const budgetConsumedPercent =
    revisedBudget > 0 ? Number(((totalActualCostDzd / revisedBudget) * 100).toFixed(2)) : 0;

  return {
    revisedContractBudgetDzd: revisedBudget,
    boqExecutedDzd,
    materialsAndCaisseCostDzd,
    subcontractorCostDzd,
    equipmentCostDzd,
    laborPayrollCostDzd,
    totalActualCostDzd,
    grossMarginDzd,
    marginPercent,
    budgetConsumedPercent,
    isOverBudget: revisedBudget > 0 && totalActualCostDzd > revisedBudget,
  };
}

export interface BoqRevisionValidationResult {
  allowed: boolean;
  minimumAllowedQty: number;
  errorCode?: 'BELOW_EXECUTED_OR_BILLED_WITH_DGP' | 'INVALID_NEGATIVE_QTY';
  message: string;
}

export function validateBoqQuantityRevision(params: {
  proposedPlannedQty: number;
  executedQty: number;
  billedQty?: number;
  projectHasDecomptes: boolean;
}): BoqRevisionValidationResult {
  const proposed = Number(params.proposedPlannedQty ?? 0);
  const executed = Math.max(0, Number(params.executedQty ?? 0));
  const billed = Math.max(0, Number(params.billedQty ?? 0));
  const floor = Math.max(executed, billed);

  if (Number.isNaN(proposed) || proposed < 0) {
    return {
      allowed: false,
      minimumAllowedQty: floor,
      errorCode: 'INVALID_NEGATIVE_QTY',
      message: 'La quantité prévue au BPU/DQE ne peut pas être négative.',
    };
  }

  if (params.projectHasDecomptes && proposed < floor) {
    return {
      allowed: false,
      minimumAllowedQty: floor,
      errorCode: 'BELOW_EXECUTED_OR_BILLED_WITH_DGP',
      message: `Impossible de réduire la quantité prévue (${proposed}) sous le cumul exécuté/facturé (${floor}) alors que des décomptes DGP existent.`,
    };
  }

  return {
    allowed: true,
    minimumAllowedQty: params.projectHasDecomptes ? floor : 0,
    message: 'Révision quantitative autorisée.',
  };
}

export interface CumulativeBillingValidationResult {
  allowed: boolean;
  ceilingDzd: number;
  projectedCumulativeDzd: number;
  remainingRoomDzd: number;
  overflowDzd: number;
  errorCode?: 'NON_POSITIVE_AMOUNT' | 'EXCEEDS_CONTRACT_AND_AVENANTS';
  message: string;
}

export function validateCumulativeBillingCap(params: {
  previousCumulDzd: number;
  periodGrossDzd: number;
  contractAmountDzd: number;
  approvedAvenantsDzd?: number;
}): CumulativeBillingValidationResult {
  const prev = Math.max(0, Math.round(params.previousCumulDzd || 0));
  const period = Math.round(params.periodGrossDzd || 0);
  const ceiling = Math.max(0, Math.round((params.contractAmountDzd || 0) + (params.approvedAvenantsDzd || 0)));
  const projected = prev + Math.max(0, period);
  const remainingRoomDzd = Math.max(0, ceiling - prev);

  if (period <= 0) {
    return {
      allowed: false,
      ceilingDzd: ceiling,
      projectedCumulativeDzd: projected,
      remainingRoomDzd,
      overflowDzd: 0,
      errorCode: 'NON_POSITIVE_AMOUNT',
      message: 'Le montant brut du décompte de la période doit être strictement positif.',
    };
  }

  if (ceiling > 0 && projected > ceiling) {
    const overflow = projected - ceiling;
    return {
      allowed: false,
      ceilingDzd: ceiling,
      projectedCumulativeDzd: projected,
      remainingRoomDzd,
      overflowDzd: overflow,
      errorCode: 'EXCEEDS_CONTRACT_AND_AVENANTS',
      message: `Plafond dépassé: cumul (${projected.toLocaleString('fr-FR')} DZD) supérieur au marché + avenants approuvés (${ceiling.toLocaleString('fr-FR')} DZD).`,
    };
  }

  return {
    allowed: true,
    ceilingDzd: ceiling,
    projectedCumulativeDzd: projected,
    remainingRoomDzd: Math.max(0, ceiling - projected),
    overflowDzd: 0,
    message: 'Cumul conforme au plafond contractuel.',
  };
}

export interface RetentionReleaseEligibilityResult {
  eligible: boolean;
  totalHeldDzd: number;
  alreadyReleasedDzd: number;
  availableToReleaseDzd: number;
  errorCode?: 'HANDOVER_REQUIRED' | 'AMOUNT_EXCEEDS_HELD' | 'NON_POSITIVE_RELEASE';
  message: string;
}

export function computeRetentionReleaseEligibility(params: {
  totalRetentionHeldDzd: number;
  alreadyReleasedDzd: number;
  requestedReleaseDzd: number;
  handoverStage: 'None' | 'Provisional' | 'Definitive' | 'BankCaution' | string;
}): RetentionReleaseEligibilityResult {
  const totalHeldDzd = Math.max(0, Math.round(params.totalRetentionHeldDzd || 0));
  const alreadyReleasedDzd = Math.max(0, Math.round(params.alreadyReleasedDzd || 0));
  const availableToReleaseDzd = Math.max(0, totalHeldDzd - alreadyReleasedDzd);
  const requested = Math.round(params.requestedReleaseDzd || 0);

  if (!['Provisional', 'Definitive', 'BankCaution'].includes(params.handoverStage)) {
    return {
      eligible: false,
      totalHeldDzd,
      alreadyReleasedDzd,
      availableToReleaseDzd,
      errorCode: 'HANDOVER_REQUIRED',
      message: 'La mainlevée exige un PV de réception (Provisoire / Définitive) ou une caution bancaire de remplacement.',
    };
  }

  if (requested <= 0) {
    return {
      eligible: false,
      totalHeldDzd,
      alreadyReleasedDzd,
      availableToReleaseDzd,
      errorCode: 'NON_POSITIVE_RELEASE',
      message: 'Le montant à libérer doit être positif.',
    };
  }

  if (requested > availableToReleaseDzd) {
    return {
      eligible: false,
      totalHeldDzd,
      alreadyReleasedDzd,
      availableToReleaseDzd,
      errorCode: 'AMOUNT_EXCEEDS_HELD',
      message: `Montant demandé (${requested}) supérieur à la retenue disponible (${availableToReleaseDzd}).`,
    };
  }

  return {
    eligible: true,
    totalHeldDzd,
    alreadyReleasedDzd,
    availableToReleaseDzd,
    message: 'Mainlevée de retenue de garantie validée.',
  };
}

export interface WeatherClaimInterval {
  id: string;
  projectId: string;
  startDate: string;
  endDate: string;
  periodLabel?: string;
}

export function detectOverlappingWeatherClaimDates(
  candidate: { id?: string; projectId: string; startDate: string; endDate: string },
  existing: WeatherClaimInterval[]
): { hasOverlap: boolean; invalidRange: boolean; conflictingDossier?: WeatherClaimInterval; message: string } {
  if (!candidate.startDate || !candidate.endDate || candidate.endDate < candidate.startDate) {
    return {
      hasOverlap: false,
      invalidRange: true,
      message: 'La date de fin d’intempéries doit être supérieure ou égale à la date de début.',
    };
  }

  const conflict = existing.find(
    (item) =>
      item.id !== candidate.id &&
      item.projectId === candidate.projectId &&
      Boolean(item.startDate) &&
      Boolean(item.endDate) &&
      item.startDate <= candidate.endDate &&
      item.endDate >= candidate.startDate
  );

  if (conflict) {
    return {
      hasOverlap: true,
      invalidRange: false,
      conflictingDossier: conflict,
      message: `Chevauchement détecté avec le dossier CACOBATPH (${conflict.periodLabel || conflict.id}: ${conflict.startDate} → ${conflict.endDate}).`,
    };
  }

  return {
    hasOverlap: false,
    invalidRange: false,
    message: 'Période CACOBATPH sans chevauchement.',
  };
}

export interface ConcreteSignoffEvaluation {
  targetMpa: number;
  strength28DaysMpa?: number;
  alertLevel: 'PENDING' | 'OK' | 'CRITICAL';
  canSignOffPour: boolean;
  signoffStatus: 'Pending' | 'SignedOff' | 'Blocked';
  message: string;
}

export function evaluateConcrete28DaySignoff(params: {
  concreteGrade: ConcreteGrade | string;
  strength28DaysMpa?: number | null;
}): ConcreteSignoffEvaluation {
  const targetMpa = getConcreteGradeTargetMpa(params.concreteGrade);
  if (params.strength28DaysMpa === undefined || params.strength28DaysMpa === null || Number.isNaN(Number(params.strength28DaysMpa))) {
    return {
      targetMpa,
      alertLevel: 'PENDING',
      canSignOffPour: false,
      signoffStatus: 'Pending',
      message: `En attente de l'écrasement à 28 jours (seuil requis: ${targetMpa} MPa).`,
    };
  }

  const measured = Number(params.strength28DaysMpa);
  const check = validateConcreteStrength(measured, targetMpa, 28);
  if (!check.isConforming) {
    return {
      targetMpa,
      strength28DaysMpa: measured,
      alertLevel: 'CRITICAL',
      canSignOffPour: false,
      signoffStatus: 'Blocked',
      message: `ALERTE CRITIQUE: ${measured} MPa < ${targetMpa} MPa (${params.concreteGrade}). Réception du lot de béton bloquée.`,
    };
  }

  return {
    targetMpa,
    strength28DaysMpa: measured,
    alertLevel: 'OK',
    canSignOffPour: true,
    signoffStatus: 'SignedOff',
    message: check.requiredAction,
  };
}

export function computeBankGuaranteeExposure(
  guarantees: Array<{ guaranteeType: string; amountDzd: number; status: string; expiryDate?: string }>,
  referenceDate = '2026-11-28'
): {
  totalActiveExposureDzd: number;
  expiringSoonCount: number;
  byTypeDzd: Record<string, number>;
} {
  const byTypeDzd: Record<string, number> = {
    soumission: 0,
    bonne_execution: 0,
    avance: 0,
    retenue_substitution: 0,
  };
  let totalActiveExposureDzd = 0;
  let expiringSoonCount = 0;

  const refMs = new Date(referenceDate).getTime();
  const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;

  for (const g of guarantees) {
    if (g.status !== 'Active') continue;
    const amt = Math.max(0, Math.round(g.amountDzd || 0));
    totalActiveExposureDzd += amt;
    byTypeDzd[g.guaranteeType] = (byTypeDzd[g.guaranteeType] || 0) + amt;
    if (g.expiryDate) {
      const expMs = new Date(g.expiryDate).getTime();
      if (!Number.isNaN(expMs) && !Number.isNaN(refMs) && expMs - refMs <= thirtyDaysMs) {
        expiringSoonCount += 1;
      }
    }
  }

  return { totalActiveExposureDzd, expiringSoonCount, byTypeDzd };
}

export function computeSubcontractorStatement(params: {
  grossWorkDzd: number;
  previousCumulDzd: number;
  retentionPercent: number;
  retentionReleased?: boolean;
}): {
  periodGrossDzd: number;
  retentionHeldDzd: number;
  netPayableDzd: number;
} {
  const gross = Math.max(0, Math.round(params.grossWorkDzd || 0));
  const prev = Math.max(0, Math.round(params.previousCumulDzd || 0));
  const periodGrossDzd = Math.max(0, gross - prev);
  const pct = Math.max(0, Math.min(20, params.retentionPercent ?? 5));
  const retentionHeldDzd = params.retentionReleased ? 0 : Math.round(periodGrossDzd * (pct / 100));
  const netPayableDzd = Math.max(0, periodGrossDzd - retentionHeldDzd);
  return { periodGrossDzd, retentionHeldDzd, netPayableDzd };
}

export function computeDailyWorkerPayrollLine(params: {
  daysWorked: number;
  dailyRateDzd: number;
  overtimeHours?: number;
  overtimeHourlyRateDzd?: number;
}): { totalGrossDzd: number } {
  const base = Math.max(0, params.daysWorked || 0) * Math.max(0, params.dailyRateDzd || 0);
  const otHours = Math.max(0, params.overtimeHours || 0);
  const defaultHourly = Math.round((params.dailyRateDzd || 0) / 8);
  const otRate = params.overtimeHourlyRateDzd !== undefined ? params.overtimeHourlyRateDzd : Math.round(defaultHourly * 1.5);
  return {
    totalGrossDzd: Math.round(base + otHours * Math.max(0, otRate)),
  };
}

export function computeTenderPriceStudy(params: {
  dryCostDzd: number;
  overheadPct: number;
  marginPct: number;
  bidBondRatePct?: number;
}): {
  overheadDzd: number;
  costPriceDzd: number;
  marginDzd: number;
  bidAmountDzd: number;
  bidBondDzd: number;
} {
  const dry = Math.max(0, Math.round(params.dryCostDzd || 0));
  const overheadDzd = Math.round(dry * (Math.max(0, params.overheadPct || 0) / 100));
  const costPriceDzd = dry + overheadDzd;
  const marginDzd = Math.round(costPriceDzd * (Math.max(0, params.marginPct || 0) / 100));
  const bidAmountDzd = costPriceDzd + marginDzd;
  const bondPct = params.bidBondRatePct ?? 1;
  const bidBondDzd = Math.round(bidAmountDzd * (bondPct / 100));
  return { overheadDzd, costPriceDzd, marginDzd, bidAmountDzd, bidBondDzd };
}

export function computeMaterialSiteStock(params: {
  openingQty: number;
  deliveredQty: number;
  consumedQty: number;
}): { currentStockQty: number; isLowStock: boolean } {
  const currentStockQty = Math.max(
    0,
    Number(((params.openingQty || 0) + (params.deliveredQty || 0) - (params.consumedQty || 0)).toFixed(3))
  );
  return {
    currentStockQty,
    isLowStock: currentStockQty <= 5,
  };
}

export function computeElectricalPlumbingIntervention(params: {
  partsCostDzd: number;
  laborHours: number;
  hourlyRateDzd: number;
  tvaPercent?: number;
}): {
  laborCostDzd: number;
  totalHtDzd: number;
  tvaAmountDzd: number;
  totalTtcDzd: number;
} {
  const parts = Math.max(0, Math.round(params.partsCostDzd || 0));
  const laborCostDzd = Math.max(0, Math.round((params.laborHours || 0) * (params.hourlyRateDzd || 0)));
  const totalHtDzd = parts + laborCostDzd;
  const tvaPct = params.tvaPercent ?? 19;
  const tvaAmountDzd = Math.round(totalHtDzd * (tvaPct / 100));
  return {
    laborCostDzd,
    totalHtDzd,
    tvaAmountDzd,
    totalTtcDzd: totalHtDzd + tvaAmountDzd,
  };
}
