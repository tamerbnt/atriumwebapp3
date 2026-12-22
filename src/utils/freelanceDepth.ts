import type {
  ActiveTimerState,
  CurrencyCode,
  FreelanceAutoEntrepreneurConfig,
  FreelanceClientContract,
  FreelanceContractTemplate,
  FreelanceExpense,
  FreelanceInvoice,
  FreelancePhotoShoot,
  FreelanceRecurrenceInterval,
  FreelanceTranslationEntry,
  PhotoGalleryStatus,
  ReminderRule,
  TimeLogEntry,
  TranslationPricingUnit,
} from '../types/index';

export const DEFAULT_FREELANCE_FX_RATES_TO_DZD: Record<CurrencyCode, number> = {
  DZD: 1,
  EUR: 145,
  USD: 135,
};

export interface FreelanceFxRatesConfig {
  eurToDzdRate?: number | null;
  usdToDzdRate?: number | null;
}

export type FreelanceFxRatesInput =
  | FreelanceFxRatesConfig
  | Partial<Record<CurrencyCode, number>>;

export function getConfiguredFreelanceFxRates(
  configured?: FreelanceFxRatesInput | null
): Record<CurrencyCode, number> {
  const cfg = configured as
    | (FreelanceFxRatesConfig & Partial<Record<CurrencyCode, number>>)
    | null
    | undefined;
  const eurRaw = Number(cfg?.eurToDzdRate ?? cfg?.EUR);
  const usdRaw = Number(cfg?.usdToDzdRate ?? cfg?.USD);
  return {
    DZD: 1,
    EUR: Number.isFinite(eurRaw) && eurRaw > 0 ? eurRaw : DEFAULT_FREELANCE_FX_RATES_TO_DZD.EUR,
    USD: Number.isFinite(usdRaw) && usdRaw > 0 ? usdRaw : DEFAULT_FREELANCE_FX_RATES_TO_DZD.USD,
  };
}

export function resolveFreelanceFxRate(
  currency?: CurrencyCode | string | null,
  explicitRate?: number | null,
  configuredRates?: FreelanceFxRatesInput | null
): number {
  const cur = (currency || 'DZD') as CurrencyCode;
  if (cur === 'DZD') return 1;
  const parsed = Number(explicitRate);
  if (Number.isFinite(parsed) && parsed > 0) return parsed;
  const tenantRates = getConfiguredFreelanceFxRates(configuredRates);
  return tenantRates[cur] || 1;
}

export function computeInvoiceDzdEquivalent(
  amount: number,
  currency?: CurrencyCode | string | null,
  fxRateToDzd?: number | null
): number {
  const val = Number(amount || 0);
  if (!Number.isFinite(val)) return 0;
  const rate = resolveFreelanceFxRate(currency, fxRateToDzd);
  return Math.round(val * rate * 100) / 100;
}

export function computeInvoiceDzdEquivalentCentimes(
  amount: number,
  currency?: CurrencyCode | string | null,
  fxRateToDzd?: number | null
): number {
  const val = Number(amount || 0);
  if (!Number.isFinite(val)) return 0;
  const rate = resolveFreelanceFxRate(currency, fxRateToDzd);
  return Math.round(val * rate * 100);
}

export function convertFreelanceAmountToTarget(
  amount: number,
  fromCurrency?: CurrencyCode | string | null,
  targetCurrency: CurrencyCode | string = 'DZD',
  configuredRates?: FreelanceFxRatesInput | null,
  explicitFromRateToDzd?: number | null
): number {
  const val = Number(amount || 0);
  if (!Number.isFinite(val) || val === 0) return 0;
  const from = ((fromCurrency || 'DZD') as string).toUpperCase() as CurrencyCode;
  const target = ((targetCurrency || 'DZD') as string).toUpperCase() as CurrencyCode;
  if (from === target) return val;
  const fromRateToDzd = resolveFreelanceFxRate(from, explicitFromRateToDzd, configuredRates);
  const amountDzd = val * fromRateToDzd;
  if (target === 'DZD') return amountDzd;
  const targetRateToDzd = resolveFreelanceFxRate(target, undefined, configuredRates);
  return targetRateToDzd > 0 ? amountDzd / targetRateToDzd : amountDzd;
}

export function computeAuthoritativeElapsedSeconds(
  timer: Pick<
    ActiveTimerState,
    'isRunning' | 'isPaused' | 'startedAt' | 'accumulatedSeconds' | 'elapsedSeconds'
  >,
  nowMs = Date.now()
): number {
  const base = Math.max(
    0,
    Math.floor(Number(timer.accumulatedSeconds ?? timer.elapsedSeconds ?? 0))
  );
  if (timer.isRunning && !timer.isPaused && timer.startedAt) {
    const startMs = Date.parse(timer.startedAt);
    if (Number.isFinite(startMs)) {
      const delta = Math.max(0, Math.floor((nowMs - startMs) / 1000));
      return Number(timer.accumulatedSeconds ?? 0) + delta;
    }
  }
  return base;
}

export interface SplitTimeLogSegment {
  date: string;
  startedAt: string;
  endedAt: string;
  durationSeconds: number;
}

export function splitCrossMidnightTimeSpan(
  startIso: string,
  endIso: string
): SplitTimeLogSegment[] {
  const startMs = Date.parse(startIso);
  const endMs = Date.parse(endIso);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
    return [];
  }

  const segments: SplitTimeLogSegment[] = [];
  let cursorMs = startMs;
  while (cursorMs < endMs) {
    const d = new Date(cursorMs);
    const nextMidnightMs = Date.UTC(
      d.getUTCFullYear(),
      d.getUTCMonth(),
      d.getUTCDate() + 1,
      0,
      0,
      0,
      0
    );
    const segEndMs = Math.min(endMs, nextMidnightMs);
    const durationSeconds = Math.max(0, Math.round((segEndMs - cursorMs) / 1000));
    if (durationSeconds > 0) {
      segments.push({
        date: new Date(cursorMs).toISOString().slice(0, 10),
        startedAt: new Date(cursorMs).toISOString(),
        endedAt: new Date(segEndMs).toISOString(),
        durationSeconds,
      });
    }
    cursorMs = segEndMs;
  }
  return segments;
}

export function reconcileRemoteActiveTimer(
  local: ActiveTimerState,
  remote: ActiveTimerState
): ActiveTimerState {
  const localTs = Date.parse(local.lastHeartbeatAt || local.startedAt || '') || 0;
  const remoteTs = Date.parse(remote.lastHeartbeatAt || remote.startedAt || '') || 0;
  const localVer = Number(local.version || 0);
  const remoteVer = Number(remote.version || 0);

  const pickRemote =
    remoteVer > localVer || (remoteVer === localVer && remoteTs >= localTs);
  const chosen = pickRemote ? remote : local;
  return {
    ...chosen,
    elapsedSeconds: computeAuthoritativeElapsedSeconds(chosen),
  };
}

export function validateTimeLogMutation(
  log: Pick<TimeLogEntry, 'isInvoiced'>,
  options?: { allowUninvoicing?: boolean }
): { allowed: true } | { allowed: false; code: 'INVOICED_TIME_LOG_IMMUTABLE' } {
  if (log.isInvoiced && !options?.allowUninvoicing) {
    return { allowed: false, code: 'INVOICED_TIME_LOG_IMMUTABLE' };
  }
  return { allowed: true };
}

export function validateInvoiceCurrencyUpdate(
  invoice: Pick<FreelanceInvoice, 'status' | 'currency' | 'fxRateToDzd'>,
  nextCurrency?: CurrencyCode,
  nextFxRate?: number
):
  | { allowed: true }
  | { allowed: false; code: 'NON_DRAFT_INVOICE_CURRENCY_LOCKED' | 'INVALID_FX_RATE' } {
  if (nextFxRate !== undefined && (!Number.isFinite(nextFxRate) || nextFxRate <= 0)) {
    return { allowed: false, code: 'INVALID_FX_RATE' };
  }
  if (invoice.status !== 'Draft') {
    const currencyChanged = nextCurrency !== undefined && nextCurrency !== invoice.currency;
    const currentFx = resolveFreelanceFxRate(invoice.currency, invoice.fxRateToDzd);
    const fxChanged =
      nextFxRate !== undefined && Math.abs(nextFxRate - currentFx) > 1e-9;
    if (currencyChanged || fxChanged) {
      return { allowed: false, code: 'NON_DRAFT_INVOICE_CURRENCY_LOCKED' };
    }
  }
  return { allowed: true };
}

export function normalizeFreelanceRecurrenceInterval(
  interval?: string | null
): FreelanceRecurrenceInterval {
  const norm = String(interval || '').trim().toLowerCase();
  if (norm === 'annual' || norm === 'yearly') return 'yearly';
  if (norm === 'weekly') return 'weekly';
  if (norm === 'quarterly') return 'quarterly';
  return 'monthly';
}

export function computeNextRecurrenceDate(
  issueDate: string,
  interval: FreelanceRecurrenceInterval | 'annual' | string
): string {
  const parsed = Date.parse(`${issueDate.slice(0, 10)}T00:00:00Z`);
  const base = Number.isFinite(parsed) ? new Date(parsed) : new Date();
  const y = base.getUTCFullYear();
  const m = base.getUTCMonth();
  const day = base.getUTCDate();
  const normalizedInterval = normalizeFreelanceRecurrenceInterval(interval);

  let target: Date;
  switch (normalizedInterval) {
    case 'weekly':
      target = new Date(Date.UTC(y, m, day + 7));
      break;
    case 'quarterly': {
      const targetMonth = m + 3;
      const lastDay = new Date(Date.UTC(y, targetMonth + 1, 0)).getUTCDate();
      target = new Date(Date.UTC(y, targetMonth, Math.min(day, lastDay)));
      break;
    }
    case 'yearly': {
      const lastDay = new Date(Date.UTC(y + 1, m + 1, 0)).getUTCDate();
      target = new Date(Date.UTC(y + 1, m, Math.min(day, lastDay)));
      break;
    }
    case 'monthly':
    default: {
      const targetMonth = m + 1;
      const lastDay = new Date(Date.UTC(y, targetMonth + 1, 0)).getUTCDate();
      target = new Date(Date.UTC(y, targetMonth, Math.min(day, lastDay)));
      break;
    }
  }
  return target.toISOString().slice(0, 10);
}

export function buildRecurringDraftFromInvoice(
  source: FreelanceInvoice,
  nextInvoiceNumber: string,
  issueDate: string,
  defaultTermsDays = 15
): Omit<FreelanceInvoice, 'id' | 'tenantId' | 'facilityId' | 'createdAt'> {
  const srcIssueMs = Date.parse(`${source.issueDate.slice(0, 10)}T00:00:00Z`);
  const srcDueMs = Date.parse(`${source.dueDate.slice(0, 10)}T00:00:00Z`);
  const fallbackTerms = Math.max(0, Number(defaultTermsDays ?? 15));
  const termDays =
    Number.isFinite(srcIssueMs) && Number.isFinite(srcDueMs) && srcDueMs >= srcIssueMs
      ? Math.round((srcDueMs - srcIssueMs) / 86400000)
      : fallbackTerms;
  const issueMs = Date.parse(`${issueDate.slice(0, 10)}T00:00:00Z`);
  const dueDate = new Date(
    (Number.isFinite(issueMs) ? issueMs : Date.now()) + termDays * 86400000
  )
    .toISOString()
    .slice(0, 10);

  const fxRateToDzd = resolveFreelanceFxRate(source.currency, source.fxRateToDzd);
  const totalAmountDzdCentimes = computeInvoiceDzdEquivalentCentimes(
    source.totalAmount,
    source.currency,
    fxRateToDzd
  );
  const normalizedInterval = source.recurrenceInterval
    ? normalizeFreelanceRecurrenceInterval(source.recurrenceInterval)
    : undefined;
  const nextRecurrenceDate = normalizedInterval
    ? computeNextRecurrenceDate(issueDate, normalizedInterval)
    : undefined;

  return {
    accountId: source.accountId,
    businessId: source.businessId,
    branchId: source.branchId,
    staffId: source.staffId,
    clientId: source.clientId,
    clientName: source.clientName,
    clientCompany: source.clientCompany,
    clientEmail: source.clientEmail,
    invoiceNumber: nextInvoiceNumber,
    currency: source.currency,
    fxRateToDzd,
    totalAmountDzdCentimes,
    issueDate: issueDate.slice(0, 10),
    dueDate,
    status: 'Draft',
    items: source.items.map((item) => ({ ...item })),
    subtotal: source.subtotal,
    taxPercent: source.taxPercent,
    taxAmount: source.taxAmount,
    totalAmount: source.totalAmount,
    isRecurring: source.isRecurring,
    recurrenceInterval: normalizedInterval,
    nextRecurrenceDate,
    notes: source.notes,
    paymentDetails: source.paymentDetails ? { ...source.paymentDetails } : undefined,
  };
}

export interface AutoEntrepreneurTurnoverSummary {
  year: number;
  activeConfig: FreelanceAutoEntrepreneurConfig;
  isUnverified: boolean;
  collectedTurnoverDzd: number;
  deductibleExpensesDzd: number;
  annualCeilingDzd: number;
  utilizationPct: number;
  remainingHeadroomDzd: number;
  isApproachingCeiling: boolean;
  isOverCeiling: boolean;
  estimatedContributionDzd: number;
  estimatedTaxDzd: number;
  estimatedTotalDueDzd: number;
}

export function evaluateAutoEntrepreneurTurnover(params: {
  invoices: FreelanceInvoice[];
  expenses?: FreelanceExpense[];
  configs?: FreelanceAutoEntrepreneurConfig[];
  defaultCeilingDzd?: number;
  year?: number;
  asOfDate?: string;
}): AutoEntrepreneurTurnoverSummary {
  const year = params.year ?? new Date().getFullYear();
  const asOfDate = params.asOfDate ?? `${year}-12-31`;
  const configuredCeilingDzd = Math.max(1, Number(params.defaultCeilingDzd || 5000000));
  const configs = (params.configs || [])
    .filter((c) => !c.effectiveFrom || c.effectiveFrom <= asOfDate)
    .sort((a, b) => {
      if (a.verificationStatus !== b.verificationStatus) {
        return a.verificationStatus === 'verified' ? -1 : 1;
      }
      return (b.effectiveFrom || '').localeCompare(a.effectiveFrom || '');
    });

  const activeConfig: FreelanceAutoEntrepreneurConfig = configs[0] || {
    id: 'ae_default_unverified',
    effectiveFrom: `${year}-01-01`,
    annualTurnoverCeilingDzd: configuredCeilingDzd,
    contributionRatePct: 5,
    taxRatePct: 0.5,
    verificationStatus: 'unverified',
    createdAt: `${year}-01-01T00:00:00Z`,
  };

  const yearPrefix = `${year}-`;
  const collectedTurnoverDzd = Math.round(
    (params.invoices || [])
      .filter((inv) => {
        if (inv.status !== 'Paid') return false;
        const refDate = (inv.paidAt || inv.issueDate || '').slice(0, 10);
        return refDate.startsWith(yearPrefix);
      })
      .reduce((sum, inv) => {
        if (typeof inv.totalAmountDzdCentimes === 'number' && inv.totalAmountDzdCentimes > 0) {
          return sum + inv.totalAmountDzdCentimes / 100;
        }
        return sum + computeInvoiceDzdEquivalent(inv.totalAmount, inv.currency, inv.fxRateToDzd);
      }, 0)
  );

  const deductibleExpensesDzd = Math.round(
    (params.expenses || [])
      .filter((e) => e.isTaxDeductible && (e.date || '').startsWith(yearPrefix))
      .reduce((sum, e) => sum + computeInvoiceDzdEquivalent(e.amount, e.currency), 0)
  );

  const annualCeilingDzd = Math.max(
    1,
    Number(activeConfig.annualTurnoverCeilingDzd || configuredCeilingDzd)
  );
  const utilizationPct = Math.round((collectedTurnoverDzd / annualCeilingDzd) * 1000) / 10;
  const remainingHeadroomDzd = Math.max(0, annualCeilingDzd - collectedTurnoverDzd);
  const isOverCeiling = collectedTurnoverDzd > annualCeilingDzd;
  const isApproachingCeiling = !isOverCeiling && utilizationPct >= 80;
  const estimatedContributionDzd = Math.round(
    collectedTurnoverDzd * (Number(activeConfig.contributionRatePct || 0) / 100)
  );
  const estimatedTaxDzd = Math.round(
    collectedTurnoverDzd * (Number(activeConfig.taxRatePct || 0) / 100)
  );

  return {
    year,
    activeConfig,
    isUnverified: activeConfig.verificationStatus !== 'verified',
    collectedTurnoverDzd,
    deductibleExpensesDzd,
    annualCeilingDzd,
    utilizationPct,
    remainingHeadroomDzd,
    isApproachingCeiling,
    isOverCeiling,
    estimatedContributionDzd,
    estimatedTaxDzd,
    estimatedTotalDueDzd: estimatedContributionDzd + estimatedTaxDzd,
  };
}

export interface FreelanceOverdueReminderCandidate {
  invoiceId: string;
  invoiceNumber: string;
  clientId: string;
  clientName: string;
  clientEmail: string;
  dueDate: string;
  daysOverdue: number;
  ruleId: string;
  channels: ReminderRule['channels'];
}

export function evaluateFreelanceOverdueReminders(
  invoices: FreelanceInvoice[],
  rules: ReminderRule[],
  asOfDate = new Date().toISOString().slice(0, 10)
): FreelanceOverdueReminderCandidate[] {
  const overdueRules = (rules || []).filter(
    (r) => r.isEnabled && r.eventType === 'invoice_overdue'
  );
  if (overdueRules.length === 0) return [];

  const asOfMs = Date.parse(`${asOfDate.slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(asOfMs)) return [];

  const candidates: FreelanceOverdueReminderCandidate[] = [];
  for (const inv of invoices || []) {
    if (inv.status === 'Paid' || inv.status === 'Draft') continue;
    const dueMs = Date.parse(`${(inv.dueDate || '').slice(0, 10)}T00:00:00Z`);
    if (!Number.isFinite(dueMs)) continue;
    const daysOverdue = Math.floor((asOfMs - dueMs) / 86400000);
    if (daysOverdue <= 0) continue;

    for (const rule of overdueRules) {
      if (daysOverdue >= Math.max(1, Number(rule.leadDays || 1))) {
        candidates.push({
          invoiceId: inv.id,
          invoiceNumber: inv.invoiceNumber,
          clientId: inv.clientId,
          clientName: inv.clientName,
          clientEmail: inv.clientEmail,
          dueDate: inv.dueDate,
          daysOverdue,
          ruleId: rule.id,
          channels: rule.channels,
        });
        break;
      }
    }
  }
  return candidates;
}

export function buildDefaultFreelanceContractTemplates(ctx?: {
  accountId?: string;
  businessId?: string;
  branchId?: string;
}): FreelanceContractTemplate[] {
  const now = '2026-01-01T00:00:00Z';
  const base = {
    accountId: ctx?.accountId,
    businessId: ctx?.businessId,
    branchId: ctx?.branchId,
    isSystemPreset: true,
    createdAt: now,
  };
  const standardVars = [
    'provider_name',
    'client_name',
    'client_company',
    'scope_summary',
    'contract_value',
    'currency',
    'effective_date',
  ];

  return [
    {
      ...base,
      id: 'tpl_freelance_service_agreement',
      templateKey: 'service_agreement_default',
      category: 'service_agreement',
      title: 'Master Service Agreement (MSA)',
      variablesSchema: standardVars,
      bodyTemplate:
        'MASTER SERVICE AGREEMENT\nEffective Date: {{effective_date}}\nProvider: {{provider_name}}\nClient: {{client_name}} ({{client_company}})\n\n1. Scope of Services\n{{scope_summary}}\n\n2. Compensation\nTotal contract value: {{contract_value}} {{currency}}.\n\n3. Intellectual Property & Confidentiality\nAll deliverables transfer upon full settlement.',
    },
    {
      ...base,
      id: 'tpl_freelance_nda',
      templateKey: 'nda_mutual_default',
      category: 'nda',
      title: 'Mutual Non-Disclosure Agreement (NDA)',
      variablesSchema: standardVars,
      bodyTemplate:
        'MUTUAL NON-DISCLOSURE AGREEMENT\nEffective Date: {{effective_date}}\nBetween {{provider_name}} and {{client_name}} ({{client_company}}).\n\nPurpose: {{scope_summary}}\nReference Value: {{contract_value}} {{currency}}.\nBoth parties agree to keep proprietary materials strictly confidential.',
    },
    {
      ...base,
      id: 'tpl_freelance_retainer_sow',
      templateKey: 'retainer_sow_default',
      category: 'retainer_sow',
      title: 'Monthly Retainer Statement of Work (SOW)',
      variablesSchema: standardVars,
      bodyTemplate:
        'RETAINER STATEMENT OF WORK\nEffective Date: {{effective_date}}\nConsultant: {{provider_name}}\nClient: {{client_name}} — {{client_company}}\n\nDeliverables & Cadence:\n{{scope_summary}}\n\nMonthly Fee: {{contract_value}} {{currency}}.',
    },
    {
      ...base,
      id: 'tpl_freelance_translation_terms',
      templateKey: 'translation_terms_default',
      category: 'translation_terms',
      title: 'Sworn Translation Engagement Terms',
      variablesSchema: standardVars,
      bodyTemplate:
        'SWORN TRANSLATION ENGAGEMENT\nDate: {{effective_date}}\nTranslator: {{provider_name}}\nClient: {{client_name}} ({{client_company}})\nDocument Scope: {{scope_summary}}\nQuoted Fee: {{contract_value}} {{currency}}.',
    },
    {
      ...base,
      id: 'tpl_freelance_photo_release',
      templateKey: 'photography_release_default',
      category: 'photography_release',
      title: 'Photography & Commercial Licensing Release',
      variablesSchema: standardVars,
      bodyTemplate:
        'PHOTOGRAPHY LICENSING & SHOOT RELEASE\nShoot Date: {{effective_date}}\nPhotographer: {{provider_name}}\nClient: {{client_name}} ({{client_company}})\nProduction Scope: {{scope_summary}}\nPackage Fee: {{contract_value}} {{currency}}.',
    },
  ];
}

export function renderFreelanceContractBody(
  bodyTemplate: string,
  variables: Record<string, string | number | undefined>
): { renderedBody: string; missingVariables: string[] } {
  const missingSet = new Set<string>();
  const renderedBody = (bodyTemplate || '').replace(
    /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g,
    (match, key: string) => {
      const val = variables[key];
      if (val === undefined || val === null || String(val).trim() === '') {
        missingSet.add(key);
        return match;
      }
      return String(val);
    }
  );
  return {
    renderedBody,
    missingVariables: Array.from(missingSet),
  };
}

export function buildNextContractNumber(
  existing: Array<Pick<FreelanceClientContract, 'contractNumber'>>,
  year = new Date().getFullYear()
): string {
  const prefix = `CTR-${year}-`;
  let maxSeq = 0;
  for (const item of existing || []) {
    if (item.contractNumber && item.contractNumber.startsWith(prefix)) {
      const n = Number(item.contractNumber.slice(prefix.length));
      if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(3, '0')}`;
}

export function computeTranslationQuote(params: {
  pricingUnit: TranslationPricingUnit;
  unitCount: number;
  unitRate: number;
}): { totalAmount: number; unitCount: number; unitRate: number } {
  const rate = Math.max(0, Number(params.unitRate) || 0);
  const count =
    params.pricingUnit === 'fixed' ? 1 : Math.max(0, Number(params.unitCount) || 0);
  const totalAmount = Math.round(count * rate * 100) / 100;
  return {
    totalAmount,
    unitCount: count,
    unitRate: rate,
  };
}

export function formatNextSwornRegisterNumber(
  existing: Array<Pick<FreelanceTranslationEntry, 'registerNumber'>>,
  year = new Date().getFullYear()
): string {
  const prefix = `REG-${year}-`;
  let maxSeq = 0;
  for (const item of existing || []) {
    if (item.registerNumber && item.registerNumber.startsWith(prefix)) {
      const n = Number(item.registerNumber.slice(prefix.length));
      if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(4, '0')}`;
}

function parseClockMinutes(hhmm: string): number | null {
  const parts = (hhmm || '').trim().split(':');
  if (parts.length < 2) return null;
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return null;
  }
  return h * 60 + m;
}

export function detectPhotoShootOverlap(
  candidate: {
    id?: string;
    shootDate: string;
    startTime: string;
    endTime: string;
    galleryStatus?: PhotoGalleryStatus;
  },
  existing: FreelancePhotoShoot[]
): {
  hasConflict: boolean;
  reason?: 'INVALID_WINDOW' | 'OVERLAP';
  conflictingShoot?: FreelancePhotoShoot;
} {
  if (candidate.galleryStatus === 'cancelled') {
    return { hasConflict: false };
  }
  const candStart = parseClockMinutes(candidate.startTime);
  const candEnd = parseClockMinutes(candidate.endTime);
  if (candStart === null || candEnd === null || candEnd <= candStart) {
    return { hasConflict: true, reason: 'INVALID_WINDOW' };
  }

  for (const shoot of existing || []) {
    if (candidate.id && shoot.id === candidate.id) continue;
    if (shoot.galleryStatus === 'cancelled') continue;
    if (shoot.shootDate !== candidate.shootDate) continue;
    const sStart = parseClockMinutes(shoot.startTime);
    const sEnd = parseClockMinutes(shoot.endTime);
    if (sStart === null || sEnd === null) continue;
    // Half-open interval [start, end) overlap check
    if (candStart < sEnd && sStart < candEnd) {
      return {
        hasConflict: true,
        reason: 'OVERLAP',
        conflictingShoot: shoot,
      };
    }
  }
  return { hasConflict: false };
}

const GALLERY_STAGE_ORDER: Record<Exclude<PhotoGalleryStatus, 'cancelled'>, number> = {
  scheduled: 0,
  shot: 1,
  editing: 2,
  proofing: 3,
  watermarked_preview: 4,
  final_delivered: 5,
};

export function canTransitionGalleryStage(
  from: PhotoGalleryStatus,
  to: PhotoGalleryStatus
): boolean {
  if (from === to) return true;
  if (from === 'cancelled' || from === 'final_delivered') return false;
  if (to === 'cancelled') return true;
  return GALLERY_STAGE_ORDER[to] >= GALLERY_STAGE_ORDER[from];
}
