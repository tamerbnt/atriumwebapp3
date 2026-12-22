import type {
  Sale,
  ServiceItem,
  StaffMember,
  StylistPayout,
  UnifiedPaymentMethod,
} from '../types/index';

export function resolveSalonCommissionRate(params: {
  service?: Pick<ServiceItem, 'commissionRate'> | null;
  staff?: Pick<StaffMember, 'serviceCommissionRate'> | null;
  defaultCommissionPercent?: number | null;
}): number {
  const candidates = [
    params.service?.commissionRate,
    params.staff?.serviceCommissionRate,
    params.defaultCommissionPercent,
    40,
  ];
  for (const c of candidates) {
    if (c !== undefined && c !== null && Number.isFinite(Number(c))) {
      return Math.max(0, Math.min(100, Number(c)));
    }
  }
  return 40;
}

export function resolveSalonRetailCommissionRate(params: {
  staff?: Pick<StaffMember, 'retailCommissionRate' | 'categoryProperties'> | null;
  defaultRetailCommissionPercent?: number | null;
}): number {
  const propRate = (params.staff?.categoryProperties as Record<string, unknown> | undefined)
    ?.retailCommissionRate;
  const candidates = [
    params.staff?.retailCommissionRate,
    propRate,
    params.defaultRetailCommissionPercent,
    10,
  ];
  for (const c of candidates) {
    if (c !== undefined && c !== null && Number.isFinite(Number(c))) {
      return Math.max(0, Math.min(100, Number(c)));
    }
  }
  return 10;
}

export function recomputeStylistPayoutTotal(
  payout: StylistPayout,
  updates?: Partial<
    Pick<
      StylistPayout,
      'commissionRate' | 'retailCommissionRate' | 'manualAdjustmentDzd' | 'notes' | 'status' | 'paymentMethod' | 'paidAt' | 'paymentId' | 'payrollRunId'
    >
  >
): StylistPayout {
  const commissionRate =
    updates?.commissionRate !== undefined
      ? Math.max(0, Math.min(100, Number(updates.commissionRate || 0)))
      : Number(payout.commissionRate || 0);
  const commissionAmount =
    updates?.commissionRate !== undefined
      ? Math.round((Number(payout.totalServiceRevenue || 0) * commissionRate) / 100)
      : Number(payout.commissionAmount || 0);

  const retailCommissionRate =
    updates?.retailCommissionRate !== undefined
      ? Math.max(0, Math.min(100, Number(updates.retailCommissionRate || 0)))
      : payout.retailCommissionRate;
  const retailCommissionAmount =
    updates?.retailCommissionRate !== undefined
      ? Math.round((Number(payout.retailSalesRevenue || 0) * Number(retailCommissionRate || 0)) / 100)
      : Number(payout.retailCommissionAmount || 0);

  const manualAdjustmentDzd =
    updates?.manualAdjustmentDzd !== undefined
      ? Math.round(Number(updates.manualAdjustmentDzd || 0))
      : Math.round(Number(payout.manualAdjustmentDzd || 0));

  const totalPayout = Math.max(0, Math.round(commissionAmount + retailCommissionAmount + manualAdjustmentDzd));

  return {
    ...payout,
    ...updates,
    commissionRate,
    commissionAmount,
    retailCommissionRate,
    retailCommissionAmount,
    manualAdjustmentDzd,
    totalPayout,
  };
}

function getMonthBoundsIso(dateIso: string): { periodStart: string; periodEnd: string } {
  const clean = (dateIso || new Date().toISOString()).slice(0, 10);
  const [yStr, mStr] = clean.split('-');
  const y = Number(yStr) || new Date().getUTCFullYear();
  const m = Number(mStr) || new Date().getUTCMonth() + 1;
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const mm = String(m).padStart(2, '0');
  return {
    periodStart: `${y}-${mm}-01`,
    periodEnd: `${y}-${mm}-${String(lastDay).padStart(2, '0')}`,
  };
}

export function accrueStylistServiceCommission(params: {
  payouts: StylistPayout[];
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  staffName: string;
  serviceRevenueDzd: number;
  commissionRate: number;
  commissionBaseDzd?: number;
  dateIso?: string;
  generateId: () => string;
}): { nextPayouts: StylistPayout[]; touchedPayout: StylistPayout | null } {
  if (!params.staffId || !params.staffName) {
    return { nextPayouts: params.payouts, touchedPayout: null };
  }
  const revenue = Math.max(0, Number(params.serviceRevenueDzd || 0));
  const rate = Math.max(0, Math.min(100, Number(params.commissionRate || 0)));
  const commissionBase = Math.max(0, Number(params.commissionBaseDzd ?? revenue));
  const deltaCommission = Math.round((commissionBase * rate) / 100);
  const { periodStart, periodEnd } = getMonthBoundsIso(params.dateIso || new Date().toISOString());

  const idx = params.payouts.findIndex(
    (p) =>
      p.staffId === params.staffId &&
      (!p.branchId || p.branchId === params.branchId) &&
      p.status === 'Pending' &&
      !p.payrollRunId
  );

  if (idx >= 0) {
    const existing = params.payouts[idx];
    const nextServiceCount = Number(existing.totalServicesCount || 0) + 1;
    const nextServiceRev = Number(existing.totalServiceRevenue || 0) + revenue;
    const nextCommAmount = Number(existing.commissionAmount || 0) + deltaCommission;
    const effectiveRate = nextServiceRev > 0 ? Math.round((nextCommAmount / nextServiceRev) * 1000) / 10 : rate;
    const updated: StylistPayout = recomputeStylistPayoutTotal({
      ...existing,
      totalServicesCount: nextServiceCount,
      totalServiceRevenue: nextServiceRev,
      commissionRate: effectiveRate,
      commissionAmount: nextCommAmount,
    });
    const nextPayouts = params.payouts.map((p, i) => (i === idx ? updated : p));
    return { nextPayouts, touchedPayout: updated };
  }

  const created: StylistPayout = {
    id: params.generateId(),
    accountId: params.accountId,
    businessId: params.businessId,
    branchId: params.branchId,
    staffId: params.staffId,
    staffName: params.staffName,
    periodStart,
    periodEnd,
    totalServicesCount: 1,
    totalServiceRevenue: revenue,
    commissionRate: rate,
    commissionAmount: deltaCommission,
    retailSalesCount: 0,
    retailSalesRevenue: 0,
    retailCommissionAmount: 0,
    manualAdjustmentDzd: 0,
    totalPayout: deltaCommission,
    status: 'Pending',
  };
  return { nextPayouts: [created, ...params.payouts], touchedPayout: created };
}

export function accrueStylistRetailCommission(params: {
  payouts: StylistPayout[];
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  staffName: string;
  retailRevenueDzd: number;
  retailCommissionRate: number;
  dateIso?: string;
  generateId: () => string;
}): { nextPayouts: StylistPayout[]; touchedPayout: StylistPayout | null } {
  const revenue = Math.max(0, Number(params.retailRevenueDzd || 0));
  if (!params.staffId || !params.staffName || revenue <= 0) {
    return { nextPayouts: params.payouts, touchedPayout: null };
  }
  const rate = Math.max(0, Math.min(100, Number(params.retailCommissionRate || 0)));
  const deltaCommission = Math.round((revenue * rate) / 100);
  const { periodStart, periodEnd } = getMonthBoundsIso(params.dateIso || new Date().toISOString());

  const idx = params.payouts.findIndex(
    (p) =>
      p.staffId === params.staffId &&
      (!p.branchId || p.branchId === params.branchId) &&
      p.status === 'Pending' &&
      !p.payrollRunId
  );

  if (idx >= 0) {
    const existing = params.payouts[idx];
    const updated: StylistPayout = recomputeStylistPayoutTotal({
      ...existing,
      retailSalesCount: Number(existing.retailSalesCount || 0) + 1,
      retailSalesRevenue: Number(existing.retailSalesRevenue || 0) + revenue,
      retailCommissionRate: rate,
      retailCommissionAmount: Number(existing.retailCommissionAmount || 0) + deltaCommission,
    });
    const nextPayouts = params.payouts.map((p, i) => (i === idx ? updated : p));
    return { nextPayouts, touchedPayout: updated };
  }

  const created: StylistPayout = {
    id: params.generateId(),
    accountId: params.accountId,
    businessId: params.businessId,
    branchId: params.branchId,
    staffId: params.staffId,
    staffName: params.staffName,
    periodStart,
    periodEnd,
    totalServicesCount: 0,
    totalServiceRevenue: 0,
    commissionRate: 0,
    commissionAmount: 0,
    retailSalesCount: 1,
    retailSalesRevenue: revenue,
    retailCommissionRate: rate,
    retailCommissionAmount: deltaCommission,
    manualAdjustmentDzd: 0,
    totalPayout: deltaCommission,
    status: 'Pending',
  };
  return { nextPayouts: [created, ...params.payouts], touchedPayout: created };
}

export function normalizeSalonSalePaymentMethod(method?: string): Sale['paymentMethod'] {
  const m = String(method || '').toLowerCase();
  if (m === 'baridimob' || m === 'banktransfer' || m === 'bank_transfer' || m === 'virement') {
    return 'BankTransfer';
  }
  if (m === 'dahabia_cib' || m === 'cib' || m === 'card' || m === 'carte') {
    return 'Card';
  }
  if (m === 'memberbalance' || m === 'member_balance' || m === 'wallet') {
    return 'MemberBalance';
  }
  return 'Cash';
}

export function normalizeSalonUnifiedPaymentMethod(method?: string): UnifiedPaymentMethod {
  const m = String(method || '').toLowerCase();
  if (m === 'baridimob') return 'baridimob';
  if (m === 'banktransfer' || m === 'bank_transfer' || m === 'virement') return 'bank_transfer';
  if (m === 'dahabia_cib' || m === 'cib' || m === 'card' || m === 'carte') return 'cib';
  if (m === 'memberbalance' || m === 'member_balance' || m === 'wallet') return 'member_balance';
  return 'cash';
}
