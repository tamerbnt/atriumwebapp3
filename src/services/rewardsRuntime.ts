import type {
  BusinessCategory,
  CrmParty,
  RewardEventItemSnapshot,
  RewardEventRecord,
  RewardLedgerEntry,
  RewardProgram,
  RewardReferral,
  RewardRule,
  RewardsPolicyConfig,
  RewardTier,
  RewardTriggerType,
  RewardVoucher,
  RewardWallet,
} from '../types/index';
import type { ScfPostingDraft } from '../utils/scfAccountingEngine';
import {
  buildRewardScfPostingDraft,
  evaluateRewardRulesForEvent,
  getDefaultRewardsPolicy,
  isRewardsActiveForBusiness,
} from '../utils/rewardsEngine';
import { centimesToDzd, dzdToCentimes } from '../utils/money';

export function buildRewardWalletScopeKey(
  policy: RewardsPolicyConfig,
  accountId: string,
  businessId: string,
  branchId?: string
): string {
  if (policy.walletScope === 'branch' && branchId) {
    return `branch:${branchId}`;
  }
  if (policy.walletScope === 'account_group' && accountId) {
    return `acc:${accountId}`;
  }
  return `biz:${businessId}`;
}

export function resolveEffectiveRewardsPolicy(params: {
  policies: RewardsPolicyConfig[];
  configPolicy?: RewardsPolicyConfig | null;
  businessId: string;
  branchId?: string;
  category: BusinessCategory;
  accountId?: string;
}): RewardsPolicyConfig {
  const { policies, configPolicy, businessId, branchId, category, accountId } = params;
  const branchMatch = branchId
    ? policies.find((p) => p.businessId === businessId && p.branchId === branchId)
    : undefined;
  if (branchMatch) return branchMatch;

  const bizMatch = policies.find((p) => p.businessId === businessId && !p.branchId);
  if (bizMatch) return bizMatch;

  if (configPolicy) return configPolicy;
  return getDefaultRewardsPolicy(businessId, category, accountId);
}

export function findOrInitRewardWallet(params: {
  wallets: RewardWallet[];
  party: CrmParty;
  accountId: string;
  businessId: string;
  branchId?: string;
  policy: RewardsPolicyConfig;
  nowIso: string;
  generateId: () => string;
}): { wallet: RewardWallet; isNew: boolean } {
  const scopeKey = buildRewardWalletScopeKey(
    params.policy,
    params.accountId,
    params.businessId,
    params.branchId
  );
  const existing = params.wallets.find(
    (w) =>
      w.partyId === params.party.id &&
      w.scopeKey === scopeKey &&
      !w.deletedAt
  );
  if (existing) return { wallet: existing, isNew: false };

  const created: RewardWallet = {
    id: params.generateId(),
    accountId: params.accountId,
    businessId: params.businessId,
    branchId: params.policy.walletScope === 'branch' ? params.branchId : undefined,
    partyId: params.party.id,
    scopeKey,
    prepaidAvoirCentimes: Math.max(0, Math.round(params.party.walletBalanceCentimes || 0)),
    rewardCreditCentimes: 0,
    pointsBalance: Math.max(0, Math.round(params.party.loyaltyPoints || 0)),
    stampsByProgram: {},
    reservedAvoirCentimes: 0,
    reservedCreditCentimes: 0,
    reservedPoints: 0,
    lifetimeEarnedPoints: Math.max(0, Math.round(params.party.loyaltyPoints || 0)),
    lifetimeRedeemedCentimes: 0,
    version: 1,
    createdAt: params.nowIso,
    updatedAt: params.nowIso,
  };
  return { wallet: created, isNew: true };
}

export function computeStaffDailyManualGrantCentimes(params: {
  ledgerEntries: RewardLedgerEntry[];
  staffId?: string;
  businessId: string;
  todayPrefix: string;
}): number {
  if (!params.staffId) return 0;
  let total = 0;
  for (const row of params.ledgerEntries) {
    if (
      row.businessId === params.businessId &&
      row.staffId === params.staffId &&
      row.entryType === 'manual_grant' &&
      row.createdAt.slice(0, 10) === params.todayPrefix
    ) {
      if (row.currencyKind === 'reward_credit' || row.currencyKind === 'prepaid_avoir') {
        total += Math.max(0, row.centimesDelta);
      } else {
        total += Math.max(0, row.units * Math.max(0, row.unitValueCentimes));
      }
    }
  }
  return total;
}

export function processRewardEventPipeline(params: {
  accountId: string;
  businessId: string;
  branchId?: string;
  category: BusinessCategory;
  sourceVertical: RewardEventRecord['sourceVertical'];
  eventType: RewardTriggerType;
  party: CrmParty | null;
  amountCentimes: number;
  excludedCentimes?: number;
  items?: RewardEventItemSnapshot[];
  sourceRecordType?: string;
  sourceRecordId?: string;
  idempotencyKey: string;
  staffId?: string;
  occurredAt?: string;
  payload?: Record<string, unknown>;
  policy: RewardsPolicyConfig;
  programs: RewardProgram[];
  rules: RewardRule[];
  tiers: RewardTier[];
  wallets: RewardWallet[];
  ledgerEntries: RewardLedgerEntry[];
  vouchers: RewardVoucher[];
  referrals: RewardReferral[];
  existingEvents: RewardEventRecord[];
  generateId: () => string;
}): {
  duplicate: boolean;
  eventRecord: RewardEventRecord;
  walletUpsert?: RewardWallet;
  newLedgerEntries: RewardLedgerEntry[];
  updatedPrograms: RewardProgram[];
  newVouchers: RewardVoucher[];
  updatedParty?: CrmParty;
  qualifiedReferral?: RewardReferral;
  scfDraft?: ScfPostingDraft;
} {
  const nowIso = params.occurredAt || new Date().toISOString();
  const existing = params.existingEvents.find(
    (e) => e.businessId === params.businessId && e.idempotencyKey === params.idempotencyKey
  );
  if (existing) {
    return {
      duplicate: true,
      eventRecord: existing,
      newLedgerEntries: [],
      updatedPrograms: [],
      newVouchers: [],
    };
  }

  const excludedCentimes = Math.max(0, Math.round(params.excludedCentimes || 0));
  const amountCentimes = Math.max(0, Math.round(params.amountCentimes || 0));

  const baseEvent: RewardEventRecord = {
    id: params.generateId(),
    accountId: params.accountId,
    businessId: params.businessId,
    branchId: params.branchId,
    idempotencyKey: params.idempotencyKey,
    eventType: params.eventType,
    sourceVertical: params.sourceVertical,
    partyId: params.party?.id,
    sourceRecordType: params.sourceRecordType,
    sourceRecordId: params.sourceRecordId,
    amountCentimes,
    excludedCentimes,
    items: params.items || [],
    staffId: params.staffId,
    occurredAt: nowIso,
    status: 'ignored',
    matchedRuleIds: [],
    payload: params.payload || {},
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  if (!params.party || !isRewardsActiveForBusiness(params.category, params.policy)) {
    return {
      duplicate: false,
      eventRecord: baseEvent,
      newLedgerEntries: [],
      updatedPrograms: [],
      newVouchers: [],
    };
  }

  const { wallet } = findOrInitRewardWallet({
    wallets: params.wallets,
    party: params.party,
    accountId: params.accountId,
    businessId: params.businessId,
    branchId: params.branchId,
    policy: params.policy,
    nowIso,
    generateId: params.generateId,
  });

  const activeTier = wallet.currentTierId
    ? params.tiers.find((t) => t.id === wallet.currentTierId && t.isActive && !t.deletedAt) || null
    : null;

  const priorPartyLedger = params.ledgerEntries.filter((l) => l.partyId === params.party!.id);

  const grants = evaluateRewardRulesForEvent({
    category: params.category,
    policy: params.policy,
    programs: params.programs,
    rules: params.rules,
    event: baseEvent,
    party: params.party,
    tier: activeTier,
    priorPartyLedger,
  });

  if (grants.length === 0) {
    return {
      duplicate: false,
      eventRecord: baseEvent,
      newLedgerEntries: [],
      updatedPrograms: [],
      newVouchers: [],
    };
  }

  let nextWallet: RewardWallet = { ...wallet, stampsByProgram: { ...(wallet.stampsByProgram || {}) } };
  const newLedgerEntries: RewardLedgerEntry[] = [];
  const newVouchers: RewardVoucher[] = [];
  const programSpendDeltas = new Map<string, number>();
  let totalScfLiabilityCentimes = 0;

  for (const grant of grants) {
    if (grant.currencyKind === 'points') {
      nextWallet.pointsBalance += grant.units;
      nextWallet.lifetimeEarnedPoints += grant.units;
    } else if (grant.currencyKind === 'stamps') {
      const prevStamps = Number(nextWallet.stampsByProgram[grant.programId] || 0);
      nextWallet.stampsByProgram[grant.programId] = prevStamps + grant.units;
    } else if (grant.currencyKind === 'reward_credit') {
      nextWallet.rewardCreditCentimes += grant.centimes;
    }

    const balanceAfterUnits =
      grant.currencyKind === 'points'
        ? nextWallet.pointsBalance
        : grant.currencyKind === 'stamps'
        ? Number(nextWallet.stampsByProgram[grant.programId] || 0)
        : 0;
    const balanceAfterCentimes = nextWallet.rewardCreditCentimes + nextWallet.prepaidAvoirCentimes;

    newLedgerEntries.push({
      id: params.generateId(),
      accountId: params.accountId,
      businessId: params.businessId,
      branchId: params.branchId,
      issuingBranchId: params.branchId,
      walletId: nextWallet.id,
      partyId: params.party.id,
      programId: grant.programId,
      ruleId: grant.ruleId,
      ruleVersion: grant.ruleVersion,
      eventId: baseEvent.id,
      entryType: 'earn',
      currencyKind: grant.currencyKind,
      units: grant.units,
      remainingUnits: grant.currencyKind === 'reward_credit' ? grant.centimes : grant.units,
      centimesDelta: grant.currencyKind === 'reward_credit' ? grant.centimes : 0,
      unitValueCentimes: grant.unitValueCentimes,
      balanceAfterUnits,
      balanceAfterCentimes,
      idempotencyKey: `${params.idempotencyKey}_${grant.ruleId}`,
      expiresAt: grant.expiresAt,
      reasonCode: params.eventType,
      note: params.sourceRecordId ? `${params.sourceRecordType || 'doc'}:${params.sourceRecordId}` : undefined,
      staffId: params.staffId,
      createdAt: nowIso,
    });

    totalScfLiabilityCentimes += grant.liabilityCentimes;
    programSpendDeltas.set(
      grant.programId,
      (programSpendDeltas.get(grant.programId) || 0) + grant.liabilityCentimes
    );

    const matchedRule = params.rules.find((r) => r.id === grant.ruleId);
    if (matchedRule?.ruleSpec.grant.kind === 'voucher') {
      const rawCode = `ATR-${Math.random().toString(36).slice(2, 6).toUpperCase()}-${Date.now().toString(36).slice(-3).toUpperCase()}`;
      newVouchers.push({
        id: params.generateId(),
        accountId: params.accountId,
        businessId: params.businessId,
        branchId: params.branchId,
        partyId: params.party.id,
        programId: grant.programId,
        ruleId: grant.ruleId,
        codeDisplay: rawCode,
        codeHash: rawCode,
        rewardKind: 'credit_centimes',
        rewardValue: Math.max(0, grant.unitValueCentimes || 50000),
        targetItemId: matchedRule.ruleSpec.grant.targetItemId,
        maxUses: 1,
        usedCount: 0,
        status: 'active',
        issuedAt: nowIso,
        expiresAt: grant.expiresAt,
        version: 1,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }
  }

  // Automatic tier promotion check based on lifetime earned + spend
  const eligibleTiers = params.tiers
    .filter((t) => t.businessId === params.businessId && t.isActive && !t.deletedAt)
    .sort((a, b) => b.rankOrder - a.rankOrder);
  const lifetimeSpendCentimes =
    nextWallet.lifetimeRedeemedCentimes + amountCentimes + dzdToCentimes(centimesToDzd(nextWallet.lifetimeEarnedPoints * (params.policy.pointUnitValueCentimes || 0)));
  for (const t of eligibleTiers) {
    if (lifetimeSpendCentimes >= t.minLifetimeSpendCentimes) {
      nextWallet.currentTierId = t.id;
      break;
    }
  }

  nextWallet = {
    ...nextWallet,
    version: (nextWallet.version ?? 1) + 1,
    updatedAt: nowIso,
  };

  const updatedPrograms: RewardProgram[] = [];
  for (const [progId, delta] of programSpendDeltas.entries()) {
    const prog = params.programs.find((p) => p.id === progId);
    if (!prog) continue;
    const nextSpent = prog.spentCentimes + delta;
    const shouldPause =
      prog.autoPauseOnBudget &&
      prog.budgetCapCentimes != null &&
      nextSpent >= prog.budgetCapCentimes;
    updatedPrograms.push({
      ...prog,
      spentCentimes: nextSpent,
      status: shouldPause ? 'paused' : prog.status,
      version: (prog.version ?? 1) + 1,
      updatedAt: nowIso,
    });
  }

  const updatedParty: CrmParty = {
    ...params.party,
    loyaltyPoints: nextWallet.pointsBalance,
    walletBalanceCentimes: nextWallet.prepaidAvoirCentimes,
    updatedAt: nowIso,
    version: (params.party.version ?? 1) + 1,
  };

  const pendingReferral = params.referrals.find(
    (r) => r.businessId === params.businessId && r.refereePartyId === params.party!.id && r.status === 'pending' && !r.deletedAt
  );
  const qualifiedReferral =
    pendingReferral && amountCentimes > 0
      ? {
          ...pendingReferral,
          status: 'qualified' as const,
          qualifyingEventId: baseEvent.id,
          qualifiedAt: nowIso,
          updatedAt: nowIso,
          version: (pendingReferral.version ?? 1) + 1,
        }
      : undefined;

  const scfLines =
    totalScfLiabilityCentimes > 0
      ? buildRewardScfPostingDraft({
          kind: 'grant',
          amountCentimes: totalScfLiabilityCentimes,
          policy: params.policy,
          reference: params.sourceRecordId || baseEvent.id.slice(0, 8).toUpperCase(),
        })
      : [];

  const scfDraft: ScfPostingDraft | undefined =
    scfLines.length > 0
      ? {
          journalCode: 'OD',
          entryDate: nowIso.slice(0, 10),
          pieceRef: params.sourceRecordId || baseEvent.id.slice(0, 8).toUpperCase(),
          libelle: `Rewards Accrual (${params.eventType})`,
          sourceVertical: params.sourceVertical,
          sourceEventType: 'manual',
          sourceDocId: baseEvent.id,
          idempotencyKey: `scf_rew_grant_${baseEvent.id}`,
          currency: 'DZD',
          fxRate: 1,
          lines: scfLines.map((l) => ({
            accountCode: l.accountCode,
            accountLabel: l.label,
            debitCentimes: l.debitCentimes,
            creditCentimes: l.creditCentimes,
            memo: l.label,
          })),
        }
      : undefined;

  return {
    duplicate: false,
    eventRecord: {
      ...baseEvent,
      status: 'processed',
      matchedRuleIds: grants.map((g) => g.ruleId),
      updatedAt: nowIso,
    },
    walletUpsert: nextWallet,
    newLedgerEntries,
    updatedPrograms,
    newVouchers,
    updatedParty,
    qualifiedReferral,
    scfDraft,
  };
}
