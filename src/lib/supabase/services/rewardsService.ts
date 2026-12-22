import { isPhase2_5RpcQuarantined, isRewardsModuleEnabled } from '../../../config/featureFlags';
import { getSupabaseClient, isUuid, toValidUuid } from '../client';
import { fetchAllPages } from '../pagination';
import { buildTraceEnvelope, recordSyncOutcome, syncCoordinator } from '../syncCoordinator';
import type {
  RewardEventItemSnapshot,
  RewardEventRecord,
  RewardLedgerEntry,
  RewardProgram,
  RewardRedemption,
  RewardReferral,
  RewardRule,
  RewardRuleSpec,
  RewardsPolicyConfig,
  RewardTier,
  RewardVoucher,
  RewardWallet,
} from '../../../types/index';

export interface RewardsHydrationPayload {
  policies: RewardsPolicyConfig[];
  programs: RewardProgram[];
  rules: RewardRule[];
  tiers: RewardTier[];
  wallets: RewardWallet[];
  ledgerEntries: RewardLedgerEntry[];
  vouchers: RewardVoucher[];
  redemptions: RewardRedemption[];
  referrals: RewardReferral[];
  events: RewardEventRecord[];
}

interface DynamicSelectQuery {
  eq: (col: string, val: string) => {
    order: (col: string, opts: { ascending: boolean }) => {
      range: (from: number, to: number) => PromiseLike<{
        data: Record<string, unknown>[] | null;
        error: { message: string } | null;
        count?: number | null;
      }>;
    };
  };
}

interface DynamicFromApi {
  from: (table: string) => {
    select: (cols: string) => DynamicSelectQuery;
  };
  rpc: (
    fn: string,
    args: Record<string, unknown>
  ) => Promise<{ data: unknown; error: { message: string } | null }>;
}

const DEFAULT_RULE_SPEC: RewardRuleSpec = {
  conditions: {},
  grant: { kind: 'points', mode: 'per_1000_dzd', value: 1, unitValueCentimes: 1000 },
  limits: {},
};

const mapProgramFromDb = (r: Record<string, unknown>): RewardProgram => ({
  id: String(r.id),
  accountId: String(r.account_id),
  businessId: String(r.business_id),
  branchId: r.branch_id ? String(r.branch_id) : undefined,
  categoryContext: String(r.category_context || 'pos_inventory') as RewardProgram['categoryContext'],
  name: String(r.name || ''),
  description: r.description ? String(r.description) : undefined,
  audienceFilter:
    (r.audience_filter as RewardProgram['audienceFilter']) || {},
  scope: (r.scope || 'business') as RewardProgram['scope'],
  crossBranchRedeem: Boolean(r.cross_branch_redeem ?? true),
  budgetCapCentimes: r.budget_cap_centimes != null ? Number(r.budget_cap_centimes) : undefined,
  spentCentimes: Number(r.spent_centimes ?? 0),
  autoPauseOnBudget: Boolean(r.auto_pause_on_budget ?? true),
  killSwitchActive: Boolean(r.kill_switch_active ?? false),
  status: (r.status || 'draft') as RewardProgram['status'],
  activeFrom: r.active_from ? String(r.active_from) : undefined,
  activeTo: r.active_to ? String(r.active_to) : undefined,
  version: r.version != null ? Number(r.version) : undefined,
  createdByStaffId: r.created_by_staff_id ? String(r.created_by_staff_id) : undefined,
  createdAt: String(r.created_at || new Date().toISOString()),
  updatedAt: String(r.updated_at || new Date().toISOString()),
  deletedAt: r.deleted_at ? String(r.deleted_at) : undefined,
});

const mapRuleFromDb = (r: Record<string, unknown>): RewardRule => {
  const rawSpec = (r.rule_spec && typeof r.rule_spec === 'object'
    ? r.rule_spec
    : DEFAULT_RULE_SPEC) as Partial<RewardRuleSpec>;
  const rawLimits = (r.limits_spec && typeof r.limits_spec === 'object'
    ? r.limits_spec
    : rawSpec.limits || {}) as RewardRule['limitsSpec'];
  return {
    id: String(r.id),
    accountId: String(r.account_id),
    businessId: String(r.business_id),
    branchId: r.branch_id ? String(r.branch_id) : undefined,
    programId: String(r.program_id),
    linkedFormuleId: r.linked_formule_id ? String(r.linked_formule_id) : undefined,
    recipeKey: r.recipe_key ? String(r.recipe_key) : undefined,
    name: String(r.name || ''),
    triggerType: String(r.trigger_type || 'sale_paid') as RewardRule['triggerType'],
    ruleVersion: Number(r.rule_version ?? 1),
    ruleSpec: {
      conditions: rawSpec.conditions || {},
      grant: rawSpec.grant || DEFAULT_RULE_SPEC.grant,
      limits: rawLimits,
    },
    limitsSpec: rawLimits,
    stackingMode: (r.stacking_mode || 'stack') as RewardRule['stackingMode'],
    priority: Number(r.priority ?? 100),
    isActive: Boolean(r.is_active ?? true),
    version: r.version != null ? Number(r.version) : undefined,
    createdAt: String(r.created_at || new Date().toISOString()),
    updatedAt: String(r.updated_at || new Date().toISOString()),
    deletedAt: r.deleted_at ? String(r.deleted_at) : undefined,
  };
};

const mapTierFromDb = (r: Record<string, unknown>): RewardTier => ({
  id: String(r.id),
  accountId: String(r.account_id),
  businessId: String(r.business_id),
  branchId: r.branch_id ? String(r.branch_id) : undefined,
  programId: r.program_id ? String(r.program_id) : undefined,
  name: String(r.name || ''),
  rankOrder: Number(r.rank_order ?? 1),
  minLifetimeSpendCentimes: Number(r.min_lifetime_spend_centimes ?? 0),
  minVisits: Number(r.min_visits ?? 0),
  pointsMultiplier: Number(r.points_multiplier ?? 1),
  perks: (r.perks && typeof r.perks === 'object' ? r.perks : {}) as RewardTier['perks'],
  isActive: Boolean(r.is_active ?? true),
  version: r.version != null ? Number(r.version) : undefined,
  createdAt: String(r.created_at || new Date().toISOString()),
  updatedAt: String(r.updated_at || new Date().toISOString()),
  deletedAt: r.deleted_at ? String(r.deleted_at) : undefined,
});

const mapWalletFromDb = (r: Record<string, unknown>): RewardWallet => ({
  id: String(r.id),
  accountId: String(r.account_id),
  businessId: String(r.business_id),
  branchId: r.branch_id ? String(r.branch_id) : undefined,
  partyId: String(r.party_id),
  scopeKey: String(r.scope_key || 'business'),
  prepaidAvoirCentimes: Number(r.prepaid_avoir_centimes ?? 0),
  rewardCreditCentimes: Number(r.reward_credit_centimes ?? 0),
  pointsBalance: Number(r.points_balance ?? 0),
  stampsByProgram:
    (r.stamps_by_program && typeof r.stamps_by_program === 'object'
      ? (r.stamps_by_program as Record<string, number>)
      : {}),
  reservedAvoirCentimes: Number(r.reserved_avoir_centimes ?? 0),
  reservedCreditCentimes: Number(r.reserved_credit_centimes ?? 0),
  reservedPoints: Number(r.reserved_points ?? 0),
  lifetimeEarnedPoints: Number(r.lifetime_earned_points ?? 0),
  lifetimeRedeemedCentimes: Number(r.lifetime_redeemed_centimes ?? 0),
  currentTierId: r.current_tier_id ? String(r.current_tier_id) : undefined,
  version: r.version != null ? Number(r.version) : undefined,
  createdAt: String(r.created_at || new Date().toISOString()),
  updatedAt: String(r.updated_at || new Date().toISOString()),
  deletedAt: r.deleted_at ? String(r.deleted_at) : undefined,
});

const mapLedgerEntryFromDb = (r: Record<string, unknown>): RewardLedgerEntry => ({
  id: String(r.id),
  accountId: String(r.account_id),
  businessId: String(r.business_id),
  branchId: r.branch_id ? String(r.branch_id) : undefined,
  issuingBranchId: r.issuing_branch_id ? String(r.issuing_branch_id) : undefined,
  redeemingBranchId: r.redeeming_branch_id ? String(r.redeeming_branch_id) : undefined,
  walletId: String(r.wallet_id),
  partyId: String(r.party_id),
  programId: r.program_id ? String(r.program_id) : undefined,
  ruleId: r.rule_id ? String(r.rule_id) : undefined,
  ruleVersion: r.rule_version != null ? Number(r.rule_version) : undefined,
  eventId: r.event_id ? String(r.event_id) : undefined,
  redemptionId: r.redemption_id ? String(r.redemption_id) : undefined,
  approvalRequestId: r.approval_request_id ? String(r.approval_request_id) : undefined,
  entryType: String(r.entry_type || 'earn') as RewardLedgerEntry['entryType'],
  currencyKind: String(r.currency_kind || 'points') as RewardLedgerEntry['currencyKind'],
  units: Number(r.units ?? 0),
  remainingUnits: Number(r.remaining_units ?? 0),
  centimesDelta: Number(r.centimes_delta ?? 0),
  unitValueCentimes: Number(r.unit_value_centimes ?? 0),
  balanceAfterUnits: Number(r.balance_after_units ?? 0),
  balanceAfterCentimes: Number(r.balance_after_centimes ?? 0),
  idempotencyKey: r.idempotency_key ? String(r.idempotency_key) : undefined,
  expiresAt: r.expires_at ? String(r.expires_at) : undefined,
  notificationSentAt: r.notification_sent_at ? String(r.notification_sent_at) : undefined,
  reasonCode: r.reason_code ? String(r.reason_code) : undefined,
  note: r.note ? String(r.note) : undefined,
  staffId: r.staff_id ? String(r.staff_id) : undefined,
  createdAt: String(r.created_at || new Date().toISOString()),
});

const mapVoucherFromDb = (r: Record<string, unknown>): RewardVoucher => ({
  id: String(r.id),
  accountId: String(r.account_id),
  businessId: String(r.business_id),
  branchId: r.branch_id ? String(r.branch_id) : undefined,
  partyId: r.party_id ? String(r.party_id) : undefined,
  programId: r.program_id ? String(r.program_id) : undefined,
  ruleId: r.rule_id ? String(r.rule_id) : undefined,
  codeDisplay: String(r.code_display || ''),
  codeHash: String(r.code_hash || ''),
  rewardKind: String(r.reward_kind || 'discount_fixed_centimes') as RewardVoucher['rewardKind'],
  rewardValue: Number(r.reward_value ?? 0),
  targetItemId: r.target_item_id ? String(r.target_item_id) : undefined,
  maxUses: Number(r.max_uses ?? 1),
  usedCount: Number(r.used_count ?? 0),
  status: String(r.status || 'active') as RewardVoucher['status'],
  issuedAt: String(r.issued_at || r.created_at || new Date().toISOString()),
  expiresAt: r.expires_at ? String(r.expires_at) : undefined,
  redeemedAt: r.redeemed_at ? String(r.redeemed_at) : undefined,
  redeemedBranchId: r.redeemed_branch_id ? String(r.redeemed_branch_id) : undefined,
  version: r.version != null ? Number(r.version) : undefined,
  createdAt: String(r.created_at || new Date().toISOString()),
  updatedAt: String(r.updated_at || new Date().toISOString()),
  deletedAt: r.deleted_at ? String(r.deleted_at) : undefined,
});

const mapRedemptionFromDb = (r: Record<string, unknown>): RewardRedemption => ({
  id: String(r.id),
  accountId: String(r.account_id),
  businessId: String(r.business_id),
  branchId: r.branch_id ? String(r.branch_id) : undefined,
  issuingBranchId: r.issuing_branch_id ? String(r.issuing_branch_id) : undefined,
  redeemingBranchId: r.redeeming_branch_id ? String(r.redeeming_branch_id) : undefined,
  walletId: String(r.wallet_id),
  partyId: String(r.party_id),
  voucherId: r.voucher_id ? String(r.voucher_id) : undefined,
  idempotencyKey: String(r.idempotency_key || ''),
  sourceDocType: String(r.source_doc_type || 'sale'),
  sourceDocId: String(r.source_doc_id || ''),
  avoirCentimes: Number(r.avoir_centimes ?? 0),
  creditCentimes: Number(r.credit_centimes ?? 0),
  pointsSpent: Number(r.points_spent ?? 0),
  stampsSpent: Number(r.stamps_spent ?? 0),
  discountCentimes: Number(r.discount_centimes ?? 0),
  status: String(r.status || 'reserved') as RewardRedemption['status'],
  reservedUntil: r.reserved_until ? String(r.reserved_until) : undefined,
  committedAt: r.committed_at ? String(r.committed_at) : undefined,
  reversedAt: r.reversed_at ? String(r.reversed_at) : undefined,
  reversalReason: r.reversal_reason ? String(r.reversal_reason) : undefined,
  staffId: r.staff_id ? String(r.staff_id) : undefined,
  version: r.version != null ? Number(r.version) : undefined,
  createdAt: String(r.created_at || new Date().toISOString()),
  updatedAt: String(r.updated_at || new Date().toISOString()),
  deletedAt: r.deleted_at ? String(r.deleted_at) : undefined,
});

const mapReferralFromDb = (r: Record<string, unknown>): RewardReferral => ({
  id: String(r.id),
  accountId: String(r.account_id),
  businessId: String(r.business_id),
  branchId: r.branch_id ? String(r.branch_id) : undefined,
  programId: r.program_id ? String(r.program_id) : undefined,
  referrerPartyId: String(r.referrer_party_id),
  refereePartyId: String(r.referee_party_id),
  referralCode: r.referral_code ? String(r.referral_code) : undefined,
  qualifyingEventId: r.qualifying_event_id ? String(r.qualifying_event_id) : undefined,
  rewardedLedgerEntryId: r.rewarded_ledger_entry_id ? String(r.rewarded_ledger_entry_id) : undefined,
  status: String(r.status || 'pending') as RewardReferral['status'],
  qualifiedAt: r.qualified_at ? String(r.qualified_at) : undefined,
  reversedAt: r.reversed_at ? String(r.reversed_at) : undefined,
  version: r.version != null ? Number(r.version) : undefined,
  createdAt: String(r.created_at || new Date().toISOString()),
  updatedAt: String(r.updated_at || new Date().toISOString()),
  deletedAt: r.deleted_at ? String(r.deleted_at) : undefined,
});

const mapEventFromDb = (r: Record<string, unknown>): RewardEventRecord => ({
  id: String(r.id),
  accountId: String(r.account_id),
  businessId: String(r.business_id),
  branchId: r.branch_id ? String(r.branch_id) : undefined,
  idempotencyKey: String(r.idempotency_key || ''),
  eventType: String(r.event_type || 'sale_paid') as RewardEventRecord['eventType'],
  sourceVertical: String(r.source_vertical || 'pos_inventory') as RewardEventRecord['sourceVertical'],
  partyId: r.party_id ? String(r.party_id) : undefined,
  sourceRecordType: r.source_record_type ? String(r.source_record_type) : undefined,
  sourceRecordId: r.source_record_id ? String(r.source_record_id) : undefined,
  amountCentimes: Number(r.amount_centimes ?? 0),
  excludedCentimes: Number(r.excluded_centimes ?? 0),
  items: Array.isArray(r.items) ? (r.items as RewardEventItemSnapshot[]) : [],
  staffId: r.staff_id ? String(r.staff_id) : undefined,
  occurredAt: String(r.occurred_at || r.created_at || new Date().toISOString()),
  status: String(r.status || 'processed') as RewardEventRecord['status'],
  matchedRuleIds: Array.isArray(r.matched_rule_ids) ? r.matched_rule_ids.map(String) : [],
  payload: (r.payload && typeof r.payload === 'object' ? (r.payload as Record<string, unknown>) : {}),
  createdAt: String(r.created_at || new Date().toISOString()),
  updatedAt: String(r.updated_at || new Date().toISOString()),
  deletedAt: r.deleted_at ? String(r.deleted_at) : undefined,
});

function asDynamicApi(client: NonNullable<ReturnType<typeof getSupabaseClient>>): DynamicFromApi {
  return client as unknown as DynamicFromApi;
}

export const rewardsService = {
  async fetchAllRewardsData(accountId: string): Promise<RewardsHydrationPayload> {
    const empty: RewardsHydrationPayload = {
      policies: [],
      programs: [],
      rules: [],
      tiers: [],
      wallets: [],
      ledgerEntries: [],
      vouchers: [],
      redemptions: [],
      referrals: [],
      events: [],
    };
    const client = getSupabaseClient();
    if (!client || !isUuid(accountId)) return empty;
    const api = asDynamicApi(client);

    const safeFetch = async (
      table: string,
      orderCol = 'updated_at'
    ): Promise<Record<string, unknown>[]> => {
      try {
        return await fetchAllPages<Record<string, unknown>>(
          (from, to) =>
            api
              .from(table)
              .select('*')
              .eq('account_id', accountId)
              .order(orderCol, { ascending: false })
              .range(from, to),
          { throwOnError: true }
        );
      } catch (err: any) {
        const code = String(err?.code || '');
        const msg = err instanceof Error ? err.message : String(err);
        const permanentError = ['42P01', 'PGRST205', '42501', '42703'].includes(code);
        console[permanentError ? 'error' : 'warn'](
          `[rewardsService] fetch ${table} failed${code ? ` (${code})` : ''}:`,
          msg
        );
        recordSyncOutcome(table, undefined, {
          success: false,
          queued: false,
          permanentError,
          error: msg,
        });
        return [];
      }
    };

    const [
      policiesRows,
      programsRows,
      rulesRows,
      tiersRows,
      walletsRows,
      ledgerRows,
      vouchersRows,
      redemptionsRows,
      referralsRows,
      eventsRows,
    ] = await Promise.all([
      safeFetch('reward_policies'),
      safeFetch('reward_programs'),
      safeFetch('reward_rules'),
      safeFetch('reward_tiers'),
      safeFetch('reward_wallets'),
      safeFetch('reward_ledger_entries', 'created_at'),
      safeFetch('reward_vouchers'),
      safeFetch('reward_redemptions'),
      safeFetch('reward_referrals'),
      safeFetch('reward_events', 'occurred_at'),
    ]);

    return {
      policies: policiesRows.map((r) => ({
        id: String(r.id),
        accountId: String(r.account_id),
        businessId: String(r.business_id),
        branchId: r.branch_id ? String(r.branch_id) : undefined,
        isEnabled: Boolean(r.is_enabled),
        walletScope: (r.wallet_scope || 'business') as RewardsPolicyConfig['walletScope'],
        crossBranchRedeem: Boolean(r.cross_branch_redeem),
        crossBranchSettlement: (r.cross_branch_settlement || 'issuing_branch') as RewardsPolicyConfig['crossBranchSettlement'],
        qrPublicVisibility: (r.qr_public_visibility || 'points_stamps_only') as RewardsPolicyConfig['qrPublicVisibility'],
        sharedPhonePolicy: (r.shared_phone_policy || 'per_person_wallet') as RewardsPolicyConfig['sharedPhonePolicy'],
        mergeBalancePolicy: (r.merge_balance_policy || 'auto_sum_with_threshold') as RewardsPolicyConfig['mergeBalancePolicy'],
        offlineRedemptionMode: (r.offline_redemption_mode || 'online_only') as RewardsPolicyConfig['offlineRedemptionMode'],
        offlineWalletCapCentimes: Number(r.offline_wallet_cap_centimes ?? 200000),
        defaultCurrencyMode: (r.default_currency_mode || 'points') as RewardsPolicyConfig['defaultCurrencyMode'],
        pointUnitValueCentimes: Number(r.point_unit_value_centimes ?? 1000),
        manualGrantPinRequired: Boolean(r.manual_grant_pin_required ?? true),
        manualGrantApprovalThresholdCentimes: Number(r.manual_grant_approval_threshold_centimes ?? 200000),
        staffDailyGrantCapCentimes: Number(r.staff_daily_grant_cap_centimes ?? 1000000),
        expiryNoticeDays: Number(r.expiry_notice_days ?? 14),
        blockSilentExpiry: Boolean(r.block_silent_expiry ?? true),
        notificationChannels: (r.notification_channels || {
          receipt: true,
          qr: true,
          whatsapp: false,
          email: false,
        }) as RewardsPolicyConfig['notificationChannels'],
        taxDiscountMode: (r.tax_discount_mode || 'pre_tax_discount') as RewardsPolicyConfig['taxDiscountMode'],
        scfLiabilityAccount: String(r.scf_liability_account || '419800'),
        scfExpenseAccount: String(r.scf_expense_account || '709000'),
        scfBreakageAccount: String(r.scf_breakage_account || '758000'),
        excludeChifaThirdParty: Boolean(r.exclude_chifa_third_party ?? true),
        excludeCarpaEscrow: Boolean(r.exclude_carpa_escrow ?? true),
        excludeRentalDeposits: Boolean(r.exclude_rental_deposits ?? true),
        excludeCodPrincipal: Boolean(r.exclude_cod_principal ?? true),
        regulatedVerticalUnlocked: Boolean(r.regulated_vertical_unlocked ?? false),
        regulatedUnlockAttestation: r.regulated_unlock_attestation ? String(r.regulated_unlock_attestation) : undefined,
        regulatedUnlockedByStaffId: r.regulated_unlocked_by_staff_id ? String(r.regulated_unlocked_by_staff_id) : undefined,
        regulatedUnlockedAt: r.regulated_unlocked_at ? String(r.regulated_unlocked_at) : undefined,
        version: r.version != null ? Number(r.version) : undefined,
        updatedAt: r.updated_at ? String(r.updated_at) : undefined,
      })),
      programs: programsRows.map(mapProgramFromDb),
      rules: rulesRows.map(mapRuleFromDb),
      tiers: tiersRows.map(mapTierFromDb),
      wallets: walletsRows.map(mapWalletFromDb),
      ledgerEntries: ledgerRows.map(mapLedgerEntryFromDb),
      vouchers: vouchersRows.map(mapVoucherFromDb),
      redemptions: redemptionsRows.map(mapRedemptionFromDb),
      referrals: referralsRows.map(mapReferralFromDb),
      events: eventsRows.map(mapEventFromDb),
    };
  },

  async upsertPolicy(policy: RewardsPolicyConfig, ctx: { accountId: string; businessId: string; branchId?: string; staffId?: string }) {
    const trace = buildTraceEnvelope({
      accountId: ctx.accountId,
      businessId: ctx.businessId,
      branchId: policy.branchId || ctx.branchId,
      staffId: ctx.staffId,
    });
    const payload = {
      id: policy.id ? toValidUuid(policy.id) : toValidUuid(`rpol_${ctx.businessId}`),
      account_id: trace.account_id,
      business_id: trace.business_id,
      branch_id: policy.branchId ? toValidUuid(policy.branchId) : null,
      is_enabled: policy.isEnabled,
      wallet_scope: policy.walletScope,
      cross_branch_redeem: policy.crossBranchRedeem,
      cross_branch_settlement: policy.crossBranchSettlement,
      qr_public_visibility: policy.qrPublicVisibility,
      shared_phone_policy: policy.sharedPhonePolicy,
      merge_balance_policy: policy.mergeBalancePolicy,
      offline_redemption_mode: policy.offlineRedemptionMode,
      offline_wallet_cap_centimes: policy.offlineWalletCapCentimes,
      default_currency_mode: policy.defaultCurrencyMode,
      point_unit_value_centimes: policy.pointUnitValueCentimes,
      manual_grant_pin_required: policy.manualGrantPinRequired,
      manual_grant_approval_threshold_centimes: policy.manualGrantApprovalThresholdCentimes,
      staff_daily_grant_cap_centimes: policy.staffDailyGrantCapCentimes,
      expiry_notice_days: policy.expiryNoticeDays,
      block_silent_expiry: policy.blockSilentExpiry,
      notification_channels: policy.notificationChannels,
      tax_discount_mode: policy.taxDiscountMode,
      scf_liability_account: policy.scfLiabilityAccount,
      scf_expense_account: policy.scfExpenseAccount,
      scf_breakage_account: policy.scfBreakageAccount,
      exclude_chifa_third_party: policy.excludeChifaThirdParty,
      exclude_carpa_escrow: policy.excludeCarpaEscrow,
      exclude_rental_deposits: policy.excludeRentalDeposits,
      exclude_cod_principal: policy.excludeCodPrincipal,
      regulated_vertical_unlocked: policy.regulatedVerticalUnlocked,
      regulated_unlock_attestation: policy.regulatedUnlockAttestation || null,
      regulated_unlocked_by_staff_id: policy.regulatedUnlockedByStaffId ? toValidUuid(policy.regulatedUnlockedByStaffId) : null,
      regulated_unlocked_at: policy.regulatedUnlockedAt || null,
      updated_at: new Date().toISOString(),
    };
    return syncCoordinator.mutateOrQueueUpsert('reward_policies', payload, {
      onConflict: policy.branchId ? 'id' : 'business_id',
      expectedVersion: policy.version,
      entityType: 'RewardPolicy',
      entityLabel: ctx.businessId,
      localData: payload,
    });
  },

  async upsertProgram(program: RewardProgram) {
    const payload = {
      id: toValidUuid(program.id),
      account_id: toValidUuid(program.accountId),
      business_id: toValidUuid(program.businessId),
      branch_id: program.branchId ? toValidUuid(program.branchId) : null,
      category_context: program.categoryContext,
      name: program.name,
      description: program.description || null,
      audience_filter: program.audienceFilter || {},
      scope: program.scope,
      cross_branch_redeem: program.crossBranchRedeem,
      budget_cap_centimes: program.budgetCapCentimes ?? null,
      spent_centimes: program.spentCentimes,
      auto_pause_on_budget: program.autoPauseOnBudget,
      kill_switch_active: program.killSwitchActive,
      status: program.status,
      active_from: program.activeFrom || null,
      active_to: program.activeTo || null,
      created_by_staff_id: program.createdByStaffId ? toValidUuid(program.createdByStaffId) : null,
      updated_at: program.updatedAt,
      deleted_at: program.deletedAt || null,
    };
    return syncCoordinator.mutateOrQueueUpsert('reward_programs', payload, {
      onConflict: 'id',
      expectedVersion: program.version,
      entityType: 'RewardProgram',
      entityLabel: program.name,
      localData: payload,
    });
  },

  async upsertRule(rule: RewardRule) {
    const payload = {
      id: toValidUuid(rule.id),
      account_id: toValidUuid(rule.accountId),
      business_id: toValidUuid(rule.businessId),
      branch_id: rule.branchId ? toValidUuid(rule.branchId) : null,
      program_id: toValidUuid(rule.programId),
      linked_formule_id: rule.linkedFormuleId || null,
      recipe_key: rule.recipeKey || null,
      name: rule.name,
      trigger_type: rule.triggerType,
      rule_version: rule.ruleVersion,
      rule_spec: rule.ruleSpec,
      limits_spec: rule.limitsSpec,
      stacking_mode: rule.stackingMode,
      priority: rule.priority,
      is_active: rule.isActive,
      updated_at: rule.updatedAt,
      deleted_at: rule.deletedAt || null,
    };
    return syncCoordinator.mutateOrQueueUpsert('reward_rules', payload, {
      onConflict: 'id',
      expectedVersion: rule.version,
      entityType: 'RewardRule',
      entityLabel: rule.name,
      localData: payload,
    });
  },

  async upsertEvent(ev: RewardEventRecord) {
    const payload = {
      id: toValidUuid(ev.id),
      account_id: toValidUuid(ev.accountId),
      business_id: toValidUuid(ev.businessId),
      branch_id: ev.branchId ? toValidUuid(ev.branchId) : null,
      idempotency_key: ev.idempotencyKey,
      event_type: ev.eventType,
      source_vertical: ev.sourceVertical,
      party_id: ev.partyId ? toValidUuid(ev.partyId) : null,
      source_record_type: ev.sourceRecordType || null,
      source_record_id: ev.sourceRecordId || null,
      amount_centimes: ev.amountCentimes,
      excluded_centimes: ev.excludedCentimes,
      items: ev.items,
      staff_id: ev.staffId ? toValidUuid(ev.staffId) : null,
      occurred_at: ev.occurredAt,
      status: ev.status,
      matched_rule_ids: ev.matchedRuleIds,
      payload: ev.payload,
      updated_at: ev.updatedAt,
    };
    return syncCoordinator.mutateOrQueueUpsert('reward_events', payload, {
      onConflict: 'id',
      entityType: 'RewardEvent',
      entityLabel: ev.eventType,
      localData: payload,
    });
  },

  async upsertWallet(wallet: RewardWallet) {
    const payload = {
      id: toValidUuid(wallet.id),
      account_id: toValidUuid(wallet.accountId),
      business_id: toValidUuid(wallet.businessId),
      branch_id: wallet.branchId ? toValidUuid(wallet.branchId) : null,
      party_id: toValidUuid(wallet.partyId),
      scope_key: wallet.scopeKey,
      prepaid_avoir_centimes: wallet.prepaidAvoirCentimes,
      reward_credit_centimes: wallet.rewardCreditCentimes,
      points_balance: wallet.pointsBalance,
      stamps_by_program: wallet.stampsByProgram,
      reserved_avoir_centimes: wallet.reservedAvoirCentimes,
      reserved_credit_centimes: wallet.reservedCreditCentimes,
      reserved_points: wallet.reservedPoints,
      lifetime_earned_points: wallet.lifetimeEarnedPoints,
      lifetime_redeemed_centimes: wallet.lifetimeRedeemedCentimes,
      current_tier_id: wallet.currentTierId ? toValidUuid(wallet.currentTierId) : null,
      updated_at: wallet.updatedAt,
    };
    return syncCoordinator.mutateOrQueueUpsert('reward_wallets', payload, {
      onConflict: 'id',
      expectedVersion: wallet.version,
      entityType: 'RewardWallet',
      entityLabel: wallet.partyId,
      localData: payload,
    });
  },

  async recordLedgerEntry(entry: RewardLedgerEntry) {
    const payload = {
      id: toValidUuid(entry.id),
      account_id: toValidUuid(entry.accountId),
      business_id: toValidUuid(entry.businessId),
      branch_id: entry.branchId ? toValidUuid(entry.branchId) : null,
      issuing_branch_id: entry.issuingBranchId ? toValidUuid(entry.issuingBranchId) : null,
      redeeming_branch_id: entry.redeemingBranchId ? toValidUuid(entry.redeemingBranchId) : null,
      wallet_id: toValidUuid(entry.walletId),
      party_id: toValidUuid(entry.partyId),
      program_id: entry.programId ? toValidUuid(entry.programId) : null,
      rule_id: entry.ruleId ? toValidUuid(entry.ruleId) : null,
      rule_version: entry.ruleVersion ?? null,
      event_id: entry.eventId ? toValidUuid(entry.eventId) : null,
      redemption_id: entry.redemptionId ? toValidUuid(entry.redemptionId) : null,
      approval_request_id: entry.approvalRequestId ? toValidUuid(entry.approvalRequestId) : null,
      entry_type: entry.entryType,
      currency_kind: entry.currencyKind,
      units: entry.units,
      remaining_units: entry.remainingUnits,
      centimes_delta: entry.centimesDelta,
      unit_value_centimes: entry.unitValueCentimes,
      balance_after_units: entry.balanceAfterUnits,
      balance_after_centimes: entry.balanceAfterCentimes,
      idempotency_key: entry.idempotencyKey || null,
      expires_at: entry.expiresAt || null,
      notification_sent_at: entry.notificationSentAt || null,
      reason_code: entry.reasonCode || null,
      note: entry.note || null,
      staff_id: entry.staffId ? toValidUuid(entry.staffId) : null,
      created_at: entry.createdAt,
    };
    return syncCoordinator.mutateOrQueueUpsert('reward_ledger_entries', payload, {
      onConflict: 'id',
      entityType: 'RewardLedgerEntry',
      entityLabel: entry.entryType,
      localData: payload,
    });
  },

  async upsertVoucher(voucher: RewardVoucher) {
    const payload = {
      id: toValidUuid(voucher.id),
      account_id: toValidUuid(voucher.accountId),
      business_id: toValidUuid(voucher.businessId),
      branch_id: voucher.branchId ? toValidUuid(voucher.branchId) : null,
      party_id: voucher.partyId ? toValidUuid(voucher.partyId) : null,
      program_id: voucher.programId ? toValidUuid(voucher.programId) : null,
      rule_id: voucher.ruleId ? toValidUuid(voucher.ruleId) : null,
      code_display: voucher.codeDisplay,
      code_hash: voucher.codeHash,
      reward_kind: voucher.rewardKind,
      reward_value: voucher.rewardValue,
      target_item_id: voucher.targetItemId || null,
      max_uses: voucher.maxUses,
      used_count: voucher.usedCount,
      status: voucher.status,
      issued_at: voucher.issuedAt,
      expires_at: voucher.expiresAt || null,
      redeemed_at: voucher.redeemedAt || null,
      redeemed_branch_id: voucher.redeemedBranchId ? toValidUuid(voucher.redeemedBranchId) : null,
      updated_at: voucher.updatedAt,
    };
    return syncCoordinator.mutateOrQueueUpsert('reward_vouchers', payload, {
      onConflict: 'id',
      entityType: 'RewardVoucher',
      entityLabel: voucher.codeDisplay,
      localData: payload,
    });
  },

  async reserveRpc(params: {
    businessId: string;
    branchId?: string;
    partyId: string;
    sourceDocType: string;
    sourceDocId: string;
    points?: number;
    creditCentimes?: number;
    avoirCentimes?: number;
    voucherId?: string;
    idempotencyKey: string;
    staffId?: string;
  }) {
    return syncCoordinator.rpcOrQueue(
      'rpc_reward_reserve',
      {
        p_business_id: toValidUuid(params.businessId),
        p_branch_id: params.branchId ? toValidUuid(params.branchId) : null,
        p_party_id: toValidUuid(params.partyId),
        p_source_doc_type: params.sourceDocType,
        p_source_doc_id: params.sourceDocId,
        p_points: params.points ?? 0,
        p_credit_centimes: params.creditCentimes ?? 0,
        p_avoir_centimes: params.avoirCentimes ?? 0,
        p_voucher_id: params.voucherId ? toValidUuid(params.voucherId) : null,
        p_idempotency_key: params.idempotencyKey,
        p_staff_id: params.staffId ? toValidUuid(params.staffId) : null,
      },
      {
        table: 'reward_redemptions',
        recordId: params.idempotencyKey,
        entityType: 'RewardRedemption',
        entityLabel: params.sourceDocId,
        localData: { ...params },
      }
    );
  },

  async commitRpc(redemptionId: string, staffId?: string) {
    return syncCoordinator.rpcOrQueue(
      'rpc_reward_commit',
      {
        p_redemption_id: toValidUuid(redemptionId),
        p_staff_id: staffId ? toValidUuid(staffId) : null,
      },
      {
        table: 'reward_redemptions',
        recordId: redemptionId,
        entityType: 'RewardRedemption',
        entityLabel: redemptionId,
        localData: { redemptionId, staffId },
      }
    );
  },

  async reverseRpc(redemptionId: string, reason: string, staffId?: string) {
    return syncCoordinator.rpcOrQueue(
      'rpc_reward_reverse',
      {
        p_redemption_id: toValidUuid(redemptionId),
        p_reason: reason,
        p_staff_id: staffId ? toValidUuid(staffId) : null,
      },
      {
        table: 'reward_redemptions',
        recordId: redemptionId,
        entityType: 'RewardRedemption',
        entityLabel: redemptionId,
        localData: { redemptionId, reason, staffId },
      }
    );
  },

  async processEventRpc(params: {
    businessId: string;
    branchId?: string;
    partyId: string;
    eventType: string;
    sourceVertical: string;
    amountCentimes: number;
    excludedCentimes?: number;
    sourceRecordType?: string;
    sourceRecordId?: string;
    idempotencyKey: string;
    staffId?: string;
  }) {
    return syncCoordinator.rpcOrQueue(
      'rpc_reward_process_event',
      {
        p_business_id: toValidUuid(params.businessId),
        p_branch_id: params.branchId ? toValidUuid(params.branchId) : null,
        p_party_id: toValidUuid(params.partyId),
        p_event_type: params.eventType,
        p_source_vertical: params.sourceVertical,
        p_amount_centimes: Math.round(params.amountCentimes),
        p_excluded_centimes: Math.round(params.excludedCentimes || 0),
        p_source_record_type: params.sourceRecordType || null,
        p_source_record_id: params.sourceRecordId || null,
        p_idempotency_key: params.idempotencyKey,
        p_staff_id: params.staffId ? toValidUuid(params.staffId) : null,
      },
      {
        table: 'reward_events',
        recordId: params.idempotencyKey,
        entityType: 'RewardEvent',
        entityLabel: params.eventType,
        localData: { ...params },
      }
    );
  },

  async manualGrantRpc(params: {
    businessId: string;
    branchId?: string;
    partyId: string;
    currencyKind: 'points' | 'credit' | 'avoir';
    units?: number;
    centimesDelta?: number;
    reasonCode?: string;
    note?: string;
    staffId?: string;
  }) {
    return syncCoordinator.rpcOrQueue(
      'rpc_reward_manual_grant',
      {
        p_business_id: toValidUuid(params.businessId),
        p_party_id: toValidUuid(params.partyId),
        p_currency_kind: params.currencyKind,
        p_units: params.units ?? 0,
        p_centimes_delta: Math.round(params.centimesDelta ?? 0),
        p_reason_code: params.reasonCode || 'manual_adjustment',
        p_note: params.note || null,
        p_branch_id: params.branchId ? toValidUuid(params.branchId) : null,
        p_staff_id: params.staffId ? toValidUuid(params.staffId) : null,
      },
      {
        table: 'reward_ledger_entries',
        recordId: `${params.partyId}:${Date.now()}`,
        entityType: 'RewardLedgerEntry',
        entityLabel: params.reasonCode || 'manual_grant',
        localData: { ...params },
      }
    );
  },

  async replay90dRpc(businessId: string, days = 90) {
    if (!isRewardsModuleEnabled() || isPhase2_5RpcQuarantined('rpc_reward_replay_90d')) {
      return null;
    }
    const client = getSupabaseClient();
    if (!client || !isUuid(businessId)) return null;
    try {
      const api = asDynamicApi(client);
      const { data, error } = await api.rpc('rpc_reward_replay_90d', {
        p_business_id: businessId,
        p_days: Math.max(1, Math.min(365, Math.round(days))),
      });
      if (error) throw error;
      return data;
    } catch (err: any) {
      const code = String(err?.code || '');
      const msg = err instanceof Error ? err.message : String(err);
      console.warn('[rewardsService] replay90dRpc failed:', msg, err);
      recordSyncOutcome('reward_ledger_entries', businessId, {
        success: false,
        queued: false,
        permanentError: ['42883', 'PGRST202', '42501'].includes(code),
        error: msg,
      });
      return null;
    }
  },
};
