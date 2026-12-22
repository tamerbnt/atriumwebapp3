import { getSupabaseClient } from '../client';
import { normalizeSubscriptionStatus } from '../../../utils/rules';
import { canAttemptBackendRequest } from '../backendCircuitBreaker';

const inFlightSubscriptionFetches = new Map<string, Promise<EffectiveSubscriptionPayload | null>>();
import type {
  AccountSubscription,
  BusinessCategory,
  CanonicalSubscriptionStatus,
  SubscriptionBillingCycle,
  SubscriptionPlan,
  SubscriptionPlanCategoryOverride,
  SubscriptionPlanFeatures,
  SubscriptionPlanLimits,
  SubscriptionUsageSnapshot,
} from '../../../types/index';

export const OFFLINE_LEASE_DAYS = 7;
export const OFFLINE_LEASE_MS = OFFLINE_LEASE_DAYS * 24 * 60 * 60 * 1000;

export type LicenseEntitlementResource =
  | 'businesses'
  | 'branches'
  | 'devices'
  | 'staff'
  | 'websites'
  | 'cross_branch_reports'
  | 'shared_members'
  | 'branch_website'
  | 'custom_website'
  | (string & {});

export interface LicenseEntitlementResult {
  allowed: boolean;
  reason:
    | 'OK'
    | 'UNAUTHORIZED'
    | 'NO_SUBSCRIPTION'
    | 'SUBSCRIPTION_INACTIVE'
    | 'TRIAL_EXPIRED'
    | 'SUBSCRIPTION_EXPIRED'
    | 'GRACE_EXPIRED'
    | 'OFFLINE_LEASE_EXPIRED'
    | 'PLAN_FEATURE_LOCKED'
    | 'LIMIT_REACHED'
    | 'INVALID_RESOURCE';
  plan_name: string | null;
  plan_code?: string | null;
  tier_rank: number;
  status: string;
  is_lifetime: boolean;
  limit_value: number;
  current_count: number;
  write_allowed?: boolean;
  source?: 'plan' | 'category_override' | 'account_override' | 'system';
}

export interface LicensePlanSnapshot {
  id?: string | null;
  code?: string | null;
  name?: string | null;
  tier_rank?: number | null;
  sort_order?: number | null;
  catalog_version?: number | null;
  is_active?: boolean | null;
  is_public?: boolean | null;
  max_businesses?: number | null;
  max_branches?: number | null;
  max_devices?: number | null;
  max_staff?: number | null;
  max_websites?: number | null;
  cross_branch_reports?: boolean | null;
  shared_members?: boolean | null;
  branch_website_included?: boolean | null;
  custom_website_included?: boolean | null;
  is_free_tier?: boolean | null;
  trial_days?: number | null;
  grace_period_days?: number | null;
  lifetime_allowed?: boolean | null;
  monthly_price_dzd?: number | null;
  yearly_price_dzd?: number | null;
  lifetime_price_dzd?: number | null;
  currency?: string | null;
  price_label?: string | null;
  limits?: SubscriptionPlanLimits | null;
  features?: SubscriptionPlanFeatures | null;
  category_overrides?: Record<string, SubscriptionPlanCategoryOverride> | null;
  display_meta?: Record<string, unknown> | null;
  updated_at?: string | null;
}

export interface LicenseSubscriptionSnapshot {
  id?: string | null;
  account_id?: string | null;
  plan_id?: string | null;
  status?: string | null;
  raw_status?: string | null;
  is_lifetime?: boolean | null;
  billing_cycle?: string | null;
  trial_started_at?: string | null;
  trial_ends_at?: string | null;
  current_period_start?: string | null;
  current_period_end?: string | null;
  period_anchor_day?: number | null;
  grace_started_at?: string | null;
  grace_ends_at?: string | null;
  cancelled_at?: string | null;
  cancel_at_period_end?: boolean | null;
  last_verified_at?: string | null;
  pending_plan_id?: string | null;
  pending_billing_cycle?: string | null;
  pending_effective_at?: string | null;
  activated_by_voucher?: string | null;
  effective_limits?: SubscriptionPlanLimits | null;
  effective_features?: SubscriptionPlanFeatures | null;
  usage?: SubscriptionUsageSnapshot | null;
  write_allowed?: boolean | null;
  server_now?: string | null;
  subscription_plans?: LicensePlanSnapshot | null;
}

export interface EffectiveSubscriptionPayload {
  found: boolean;
  server_now?: string;
  account_id?: string;
  id?: string;
  subscription_id?: string;
  plan_id?: string;
  plan_code?: string;
  plan_name?: string;
  tier_rank?: number;
  sort_order?: number;
  catalog_version?: number;
  status?: CanonicalSubscriptionStatus | string;
  raw_status?: string;
  stored_status?: string;
  is_lifetime?: boolean;
  lifetime_allowed?: boolean;
  is_free_tier?: boolean;
  billing_cycle?: SubscriptionBillingCycle | string;
  trial_started_at?: string | null;
  trial_ends_at?: string | null;
  default_trial_days?: number | null;
  grace_period_days?: number | null;
  current_period_start?: string | null;
  current_period_end?: string | null;
  period_anchor_day?: number | null;
  grace_started_at?: string | null;
  grace_ends_at?: string | null;
  cancelled_at?: string | null;
  cancel_at_period_end?: boolean;
  last_verified_at?: string | null;
  pending_plan_id?: string | null;
  pending_billing_cycle?: string | null;
  pending_effective_at?: string | null;
  activated_by_voucher?: string | null;
  write_allowed?: boolean;
  plan?: LicensePlanSnapshot | null;
  limits?: SubscriptionPlanLimits;
  features?: SubscriptionPlanFeatures;
  effective_limits?: SubscriptionPlanLimits;
  effective_features?: SubscriptionPlanFeatures;
  display_meta?: Record<string, unknown>;
  usage?: SubscriptionUsageSnapshot;
  overrides?: Array<{
    override_key: string;
    override_value: unknown;
    reason?: string;
    expires_at?: string | null;
  }>;
}

export interface RedeemVoucherResponse {
  success: boolean;
  code?: string;
  message?: string;
  idempotent?: boolean;
  idempotent_replay?: boolean;
  already_active?: boolean;
  retryAfterSeconds?: number;
  remainingAttempts?: number;
  plan?: {
    id?: string;
    code?: string;
    name?: string;
    tier_rank?: number;
    is_lifetime?: boolean;
    billing_cycle?: string;
    current_period_start?: string | null;
    current_period_end?: string | null;
  } | null;
  effective_subscription?: EffectiveSubscriptionPayload | null;
}

const KNOWN_FEATURE_KEYS = new Set<string>([
  'cross_branch_reports',
  'shared_members',
  'branch_website',
  'custom_website',
]);

const KNOWN_LIMIT_KEYS = new Set<string>([
  'businesses',
  'branches',
  'devices',
  'staff',
  'websites',
]);

export function mapPlanFromDb(row: LicensePlanSnapshot): SubscriptionPlan {
  const limits: SubscriptionPlanLimits = {
    businesses: Number(row.limits?.businesses ?? row.max_businesses ?? 1),
    branches: Number(row.limits?.branches ?? row.max_branches ?? 1),
    devices: Number(row.limits?.devices ?? row.max_devices ?? 1),
    staff: Number(row.limits?.staff ?? row.max_staff ?? 3),
    websites: Number(row.limits?.websites ?? row.max_websites ?? (row.branch_website_included ? 1 : 0)),
    ...(row.limits || {}),
  };

  const features: SubscriptionPlanFeatures = {
    cross_branch_reports: Boolean(row.features?.cross_branch_reports ?? row.cross_branch_reports),
    shared_members: Boolean(row.features?.shared_members ?? row.shared_members),
    branch_website: Boolean(row.features?.branch_website ?? row.branch_website_included),
    custom_website: Boolean(row.features?.custom_website ?? row.custom_website_included),
    ...(row.features || {}),
  };

  const tierRaw = Number(row.tier_rank ?? 0);
  const tierRank = Math.min(4, Math.max(0, tierRaw)) as 0 | 1 | 2 | 3 | 4;

  return {
    id: String(row.id || row.code || `plan_rank_${tierRank}`),
    code: row.code ?? undefined,
    name: String(row.name || 'Free Web'),
    tierRank,
    sortOrder: row.sort_order != null ? Number(row.sort_order) : tierRank,
    catalogVersion: row.catalog_version != null ? Number(row.catalog_version) : 1,
    isActive: row.is_active !== false,
    isPublic: row.is_public !== false,
    maxBusinesses: Number(limits.businesses ?? 1),
    maxBranches: Number(limits.branches ?? 1),
    maxDevices: Number(limits.devices ?? 1),
    maxStaff: Number(limits.staff ?? 3),
    maxWebsites: Number(limits.websites ?? 0),
    crossBranchReports: Boolean(features.cross_branch_reports),
    sharedMembers: Boolean(features.shared_members),
    branchWebsiteIncluded: Boolean(features.branch_website),
    customWebsiteIncluded: Boolean(features.custom_website),
    isFreeTier: Boolean(row.is_free_tier ?? tierRank === 0),
    trialDays: Number(row.trial_days ?? (tierRank === 0 ? 14 : 0)),
    gracePeriodDays: Number(row.grace_period_days ?? 7),
    lifetimeAllowed: row.lifetime_allowed !== undefined && row.lifetime_allowed !== null
      ? Boolean(row.lifetime_allowed)
      : tierRank >= 1 && tierRank <= 3,
    monthlyPriceDzd: row.monthly_price_dzd != null ? Number(row.monthly_price_dzd) : undefined,
    yearlyPriceDzd: row.yearly_price_dzd != null ? Number(row.yearly_price_dzd) : undefined,
    lifetimePriceDzd: row.lifetime_price_dzd != null ? Number(row.lifetime_price_dzd) : null,
    currency: row.currency || 'DZD',
    priceLabel: row.price_label || '',
    limits,
    features,
    categoryOverrides: row.category_overrides || undefined,
    displayMeta: row.display_meta || undefined,
    updatedAt: row.updated_at ?? undefined,
  };
}

export function mapEffectiveSubscriptionToAccountSubscription(
  payload: EffectiveSubscriptionPayload,
  fallbackAccountId = '',
  clientNowMs = Date.now()
): AccountSubscription | null {
  if (!payload || payload.found === false) return null;

  const rawLimits = payload.effective_limits || payload.limits;
  const rawFeatures = payload.effective_features || payload.features;

  const planRow: LicensePlanSnapshot = payload.plan || {
    id: payload.plan_id,
    code: payload.plan_code,
    name: payload.plan_name,
    tier_rank: payload.tier_rank,
    sort_order: payload.sort_order,
    catalog_version: payload.catalog_version,
    is_free_tier: payload.is_free_tier,
    trial_days: payload.default_trial_days,
    grace_period_days: payload.grace_period_days,
    lifetime_allowed: payload.lifetime_allowed,
    limits: rawLimits,
    features: rawFeatures,
    display_meta: payload.display_meta,
  };

  const basePlan = mapPlanFromDb(planRow);
  const mergedLimits: SubscriptionPlanLimits = {
    ...(basePlan.limits || {}),
    ...(rawLimits || {}),
  };
  const mergedFeatures: SubscriptionPlanFeatures = {
    ...(basePlan.features || {}),
    ...(rawFeatures || {}),
  };

  const serverNowMs = payload.server_now ? Date.parse(payload.server_now) : NaN;
  const serverNowOffsetMs = Number.isFinite(serverNowMs) ? serverNowMs - clientNowMs : 0;
  const effectiveNowMs = Number.isFinite(serverNowMs) ? serverNowMs : clientNowMs;

  const rawStatus = normalizeSubscriptionStatus(
    payload.status || payload.raw_status || payload.stored_status
  );
  const uiStatus: AccountSubscription['status'] =
    rawStatus === 'trialing' ? 'trial' : rawStatus === 'grace_period' ? 'grace' : rawStatus;

  return {
    id: String(payload.subscription_id || payload.id || `sub_${payload.account_id || fallbackAccountId}`),
    accountId: String(payload.account_id || fallbackAccountId),
    planId: String(payload.plan_id || basePlan.id),
    status: uiStatus,
    rawStatus,
    isLifetime: Boolean(payload.is_lifetime),
    billingCycle: (payload.billing_cycle as SubscriptionBillingCycle) || undefined,
    trialStartedAt: payload.trial_started_at ?? undefined,
    trialEndsAt: payload.trial_ends_at ?? undefined,
    currentPeriodStart: payload.current_period_start ?? undefined,
    currentPeriodEnd: payload.current_period_end ?? undefined,
    periodAnchorDay: payload.period_anchor_day ?? undefined,
    graceStartedAt: payload.grace_started_at ?? undefined,
    graceEndsAt: payload.grace_ends_at ?? undefined,
    cancelledAt: payload.cancelled_at ?? undefined,
    cancelAtPeriodEnd: Boolean(payload.cancel_at_period_end),
    lastVerifiedAt: payload.last_verified_at ?? new Date(effectiveNowMs).toISOString(),
    pendingPlanId: payload.pending_plan_id ?? undefined,
    pendingBillingCycle: (payload.pending_billing_cycle as SubscriptionBillingCycle) ?? undefined,
    pendingEffectiveAt: payload.pending_effective_at ?? undefined,
    serverNowOffsetMs,
    offlineLeaseExpiresAt: new Date(effectiveNowMs + OFFLINE_LEASE_MS).toISOString(),
    writeAllowed: payload.write_allowed !== false,
    effectiveLimits: mergedLimits,
    effectiveFeatures: mergedFeatures,
    usage: payload.usage || undefined,
    activatedByVoucher: payload.activated_by_voucher ?? undefined,
    plan: {
      ...basePlan,
      maxBusinesses: Number(mergedLimits.businesses ?? basePlan.maxBusinesses),
      maxBranches: Number(mergedLimits.branches ?? basePlan.maxBranches),
      maxDevices: Number(mergedLimits.devices ?? basePlan.maxDevices),
      maxStaff: Number(mergedLimits.staff ?? basePlan.maxStaff),
      maxWebsites: Number(mergedLimits.websites ?? basePlan.maxWebsites ?? 0),
      crossBranchReports: Boolean(mergedFeatures.cross_branch_reports ?? basePlan.crossBranchReports),
      sharedMembers: Boolean(mergedFeatures.shared_members ?? basePlan.sharedMembers),
      branchWebsiteIncluded: Boolean(mergedFeatures.branch_website ?? basePlan.branchWebsiteIncluded),
      customWebsiteIncluded: Boolean(mergedFeatures.custom_website ?? basePlan.customWebsiteIncluded),
      limits: mergedLimits,
      features: mergedFeatures,
    },
  };
}

export function isOfflineLeaseValid(
  offlineLeaseExpiresAt?: string | null,
  nowMs = Date.now()
): boolean {
  if (!offlineLeaseExpiresAt) return true; // Local-only / demo mode has no cloud lease
  const leaseMs = Date.parse(offlineLeaseExpiresAt);
  if (!Number.isFinite(leaseMs)) return false;
  return leaseMs >= nowMs;
}

export function accountSubscriptionToSnapshot(
  subscription: AccountSubscription | null | undefined,
  category?: BusinessCategory | null
): LicenseSubscriptionSnapshot | null {
  if (!subscription || !subscription.plan) return null;
  const plan = subscription.plan;
  const catOverride = category ? plan.categoryOverrides?.[category] : undefined;

  const mergedLimits: SubscriptionPlanLimits = {
    businesses: plan.maxBusinesses,
    branches: plan.maxBranches,
    devices: plan.maxDevices,
    staff: plan.maxStaff,
    websites: plan.maxWebsites ?? (plan.branchWebsiteIncluded ? 1 : 0),
    ...(plan.limits || {}),
    ...(catOverride?.limits || {}),
    ...(subscription.effectiveLimits || {}),
  };

  const mergedFeatures: SubscriptionPlanFeatures = {
    cross_branch_reports: plan.crossBranchReports,
    shared_members: plan.sharedMembers,
    branch_website: Boolean(plan.branchWebsiteIncluded),
    custom_website: Boolean(plan.customWebsiteIncluded),
    ...(plan.features || {}),
    ...(catOverride?.features || {}),
    ...(subscription.effectiveFeatures || {}),
  };

  return {
    id: subscription.id,
    account_id: subscription.accountId,
    plan_id: subscription.planId,
    status: subscription.rawStatus || normalizeSubscriptionStatus(subscription.status),
    is_lifetime: subscription.isLifetime,
    billing_cycle: subscription.billingCycle,
    trial_started_at: subscription.trialStartedAt ?? null,
    trial_ends_at: subscription.trialEndsAt ?? null,
    current_period_start: subscription.currentPeriodStart ?? null,
    current_period_end: subscription.currentPeriodEnd ?? null,
    grace_started_at: subscription.graceStartedAt ?? null,
    grace_ends_at: subscription.graceEndsAt ?? null,
    cancelled_at: subscription.cancelledAt ?? null,
    cancel_at_period_end: subscription.cancelAtPeriodEnd ?? false,
    last_verified_at: subscription.lastVerifiedAt ?? null,
    effective_limits: mergedLimits,
    effective_features: mergedFeatures,
    usage: subscription.usage ?? null,
    subscription_plans: {
      id: plan.id,
      code: plan.code ?? null,
      name: plan.name,
      tier_rank: plan.tierRank,
      max_businesses: Number(mergedLimits.businesses ?? 1),
      max_branches: Number(mergedLimits.branches ?? 1),
      max_devices: Number(mergedLimits.devices ?? 1),
      max_staff: Number(mergedLimits.staff ?? 3),
      max_websites: Number(mergedLimits.websites ?? 0),
      cross_branch_reports: Boolean(mergedFeatures.cross_branch_reports),
      shared_members: Boolean(mergedFeatures.shared_members),
      branch_website_included: Boolean(mergedFeatures.branch_website),
      custom_website_included: Boolean(mergedFeatures.custom_website),
      is_free_tier: plan.isFreeTier,
      trial_days: plan.trialDays,
      grace_period_days: plan.gracePeriodDays ?? 7,
      lifetime_allowed: plan.lifetimeAllowed ?? null,
      limits: mergedLimits,
      features: mergedFeatures,
      category_overrides: plan.categoryOverrides ?? null,
    },
  };
}

/**
 * Pure deterministic license entitlement evaluator mirroring server RPC
 * `check_account_license_entitlement` for unit verification & offline cache reads.
 */
export function evaluateLicenseEntitlement(
  subscription: LicenseSubscriptionSnapshot | null | undefined,
  resource: LicenseEntitlementResource,
  currentCount = 0,
  nowMs = Date.now(),
  options?: {
    category?: BusinessCategory | null;
    offlineLeaseExpiresAt?: string | null;
    requireOfflineLease?: boolean;
  }
): LicenseEntitlementResult {
  const safeCount = Math.max(0, Math.floor(Number(currentCount) || 0));
  if (!subscription || !subscription.subscription_plans) {
    return {
      allowed: false,
      reason: 'NO_SUBSCRIPTION',
      plan_name: null,
      tier_rank: 0,
      status: 'none',
      is_lifetime: false,
      limit_value: 0,
      current_count: safeCount,
      write_allowed: false,
    };
  }

  const plan = subscription.subscription_plans;
  const planName = plan.name ?? null;
  const planCode = plan.code ?? null;
  const tierRank = Number(plan.tier_rank ?? 0);
  const status = normalizeSubscriptionStatus(subscription.status);
  const isLifetime = Boolean(subscription.is_lifetime);
  const isFreeTier = Boolean(plan.is_free_tier);

  if (options?.requireOfflineLease && !isOfflineLeaseValid(options.offlineLeaseExpiresAt, nowMs)) {
    return {
      allowed: false,
      reason: 'OFFLINE_LEASE_EXPIRED',
      plan_name: planName,
      plan_code: planCode,
      tier_rank: tierRank,
      status,
      is_lifetime: isLifetime,
      limit_value: 0,
      current_count: safeCount,
      write_allowed: false,
    };
  }

  const graceMs = subscription.grace_ends_at ? Date.parse(subscription.grace_ends_at) : NaN;
  const inGrace = Number.isFinite(graceMs) && graceMs >= nowMs;

  if (status === 'suspended' || status === 'cancelled') {
    return {
      allowed: false,
      reason: 'SUBSCRIPTION_INACTIVE',
      plan_name: planName,
      plan_code: planCode,
      tier_rank: tierRank,
      status,
      is_lifetime: isLifetime,
      limit_value: 0,
      current_count: safeCount,
      write_allowed: false,
    };
  }

  if (status === 'grace_period' && !inGrace) {
    return {
      allowed: false,
      reason: 'GRACE_EXPIRED',
      plan_name: planName,
      plan_code: planCode,
      tier_rank: tierRank,
      status: 'expired',
      is_lifetime: isLifetime,
      limit_value: 0,
      current_count: safeCount,
      write_allowed: false,
    };
  }

  if (status === 'expired' && !inGrace) {
    return {
      allowed: false,
      reason: 'SUBSCRIPTION_EXPIRED',
      plan_name: planName,
      plan_code: planCode,
      tier_rank: tierRank,
      status: 'expired',
      is_lifetime: isLifetime,
      limit_value: 0,
      current_count: safeCount,
      write_allowed: false,
    };
  }

  if (!isLifetime && !isFreeTier && !inGrace) {
    const trialEndsMs = subscription.trial_ends_at ? Date.parse(subscription.trial_ends_at) : NaN;
    if (status === 'trialing' && Number.isFinite(trialEndsMs) && trialEndsMs < nowMs) {
      return {
        allowed: false,
        reason: 'TRIAL_EXPIRED',
        plan_name: planName,
        plan_code: planCode,
        tier_rank: tierRank,
        status: 'expired',
        is_lifetime: false,
        limit_value: 0,
        current_count: safeCount,
        write_allowed: false,
      };
    }

    const periodEndsMs = subscription.current_period_end
      ? Date.parse(subscription.current_period_end)
      : NaN;
    if (status === 'active' && Number.isFinite(periodEndsMs) && periodEndsMs < nowMs) {
      return {
        allowed: false,
        reason: 'SUBSCRIPTION_EXPIRED',
        plan_name: planName,
        plan_code: planCode,
        tier_rank: tierRank,
        status: 'expired',
        is_lifetime: false,
        limit_value: 0,
        current_count: safeCount,
        write_allowed: false,
      };
    }
  }

  // Dynamic resolution order: plan base -> category override -> account effective override
  const catOverride = options?.category ? plan.category_overrides?.[options.category] : undefined;

  const baseFeatures: SubscriptionPlanFeatures = {
    cross_branch_reports: Boolean(plan.cross_branch_reports),
    shared_members: Boolean(plan.shared_members),
    branch_website: Boolean(plan.branch_website_included),
    custom_website: Boolean(plan.custom_website_included),
    ...(plan.features || {}),
  };

  const baseLimits: SubscriptionPlanLimits = {
    businesses: Number(plan.max_businesses ?? 1),
    branches: Number(plan.max_branches ?? 1),
    devices: Number(plan.max_devices ?? 1),
    staff: Number(plan.max_staff ?? 3),
    websites: Number(plan.max_websites ?? (baseFeatures.branch_website ? 1 : 0)),
    ...(plan.limits || {}),
  };

  const resKey = String(resource);
  const isFeature =
    KNOWN_FEATURE_KEYS.has(resKey) ||
    typeof subscription.effective_features?.[resKey] === 'boolean' ||
    typeof catOverride?.features?.[resKey] === 'boolean' ||
    typeof baseFeatures[resKey] === 'boolean';

  if (isFeature) {
    let enabled = Boolean(baseFeatures[resKey]);
    let source: LicenseEntitlementResult['source'] = 'plan';

    if (typeof catOverride?.features?.[resKey] === 'boolean') {
      enabled = Boolean(catOverride.features[resKey]);
      source = 'category_override';
    }
    if (typeof subscription.effective_features?.[resKey] === 'boolean') {
      enabled = Boolean(subscription.effective_features[resKey]);
      source = 'account_override';
    }

    return {
      allowed: enabled,
      reason: enabled ? 'OK' : 'PLAN_FEATURE_LOCKED',
      plan_name: planName,
      plan_code: planCode,
      tier_rank: tierRank,
      status,
      is_lifetime: isLifetime,
      limit_value: enabled ? 1 : 0,
      current_count: safeCount,
      write_allowed: true,
      source,
    };
  }

  const isLimit =
    KNOWN_LIMIT_KEYS.has(resKey) ||
    typeof subscription.effective_limits?.[resKey] === 'number' ||
    typeof catOverride?.limits?.[resKey] === 'number' ||
    typeof baseLimits[resKey] === 'number';

  if (!isLimit) {
    return {
      allowed: false,
      reason: 'INVALID_RESOURCE',
      plan_name: planName,
      plan_code: planCode,
      tier_rank: tierRank,
      status,
      is_lifetime: isLifetime,
      limit_value: 0,
      current_count: safeCount,
      write_allowed: true,
    };
  }

  let limit = Number(baseLimits[resKey] ?? 0);
  let source: LicenseEntitlementResult['source'] = 'plan';

  if (typeof catOverride?.limits?.[resKey] === 'number') {
    limit = Number(catOverride.limits[resKey]);
    source = 'category_override';
  }
  if (typeof subscription.effective_limits?.[resKey] === 'number') {
    limit = Number(subscription.effective_limits[resKey]);
    source = 'account_override';
  }

  // -1 means unlimited
  const allowed = limit < 0 ? true : safeCount < limit;
  return {
    allowed,
    reason: allowed ? 'OK' : 'LIMIT_REACHED',
    plan_name: planName,
    plan_code: planCode,
    tier_rank: tierRank,
    status,
    is_lifetime: isLifetime,
    limit_value: limit,
    current_count: safeCount,
    write_allowed: true,
    source,
  };
}

export const licenseService = {
  async fetchPlanCatalog(): Promise<SubscriptionPlan[]> {
    const client = getSupabaseClient();
    if (!client) return [];

    const { data, error } = await client
      .from('subscription_plans')
      .select(
        'id, code, name, tier_rank, sort_order, catalog_version, is_active, is_public, max_businesses, max_branches, max_devices, max_staff, max_websites, cross_branch_reports, shared_members, branch_website_included, custom_website_included, is_free_tier, trial_days, grace_period_days, lifetime_allowed, monthly_price_dzd, yearly_price_dzd, lifetime_price_dzd, currency, price_label, limits, features, category_overrides, display_meta, updated_at'
      )
      .eq('is_active', true)
      .order('sort_order', { ascending: true });

    if (error || !Array.isArray(data)) {
      if (error) {
        console.warn('[licenseService] fetchPlanCatalog failed:', error);
      }
      return [];
    }
    return data.map((row) => mapPlanFromDb(row as LicensePlanSnapshot));
  },

  async fetchEffectiveSubscription(
    accountId: string,
    category?: BusinessCategory | null
  ): Promise<EffectiveSubscriptionPayload | null> {
    const client = getSupabaseClient();
    if (!client || !accountId) return null;
    if (!canAttemptBackendRequest()) return null;

    const dedupKey = `${accountId}::${category || '__all__'}`;
    const existing = inFlightSubscriptionFetches.get(dedupKey);
    if (existing) return existing;

    const promise = (async () => {
      const rpcFn = client.rpc.bind(client) as unknown as (
        fn: string,
        args: Record<string, unknown>
      ) => Promise<{ data: unknown; error: { message: string } | null }>;

      const { data, error } = await rpcFn('get_effective_subscription', {
        p_account_id: accountId,
        p_category: category || null,
      });

      if (error) {
        console.warn('[licenseService] fetchEffectiveSubscription failed:', error);
        return null;
      }

      if (data && typeof data === 'object' && (data as EffectiveSubscriptionPayload).found === true) {
        return data as EffectiveSubscriptionPayload;
      }
      return null;
    })();

    inFlightSubscriptionFetches.set(dedupKey, promise);
    try {
      return await promise;
    } finally {
      inFlightSubscriptionFetches.delete(dedupKey);
    }
  },

  async redeemVoucher(
    accountId: string,
    voucherCode: string,
    idempotencyKey?: string
  ): Promise<RedeemVoucherResponse> {
    const client = getSupabaseClient();
    if (!client) {
      throw new Error('Supabase is not configured');
    }

    const normalizedCode = voucherCode.trim().toUpperCase();
    const { data: sessionData } = await client.auth.getSession();
    const accessToken = sessionData?.session?.access_token;

    // Prefer the rate-limited server endpoint so IP + user/account lockouts apply.
    // Only fall back to direct RPC if the API route is missing (404) or unreachable.
    if (accessToken && typeof fetch === 'function') {
      let shouldFallbackToRpc = false;
      try {
        const res = await fetch('/api/license/redeem', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({
            accountId,
            voucherCode: normalizedCode,
            idempotencyKey: idempotencyKey || undefined,
          }),
        });

        if (res.status === 404) {
          shouldFallbackToRpc = true;
        } else {
          const payload = (await res.json().catch(() => null)) as RedeemVoucherResponse | null;
          if (!res.ok || !payload || payload.success !== true) {
            return {
              success: false,
              code: payload?.code || (res.status === 429 ? 'VOUCHER_RATE_LIMITED' : undefined),
              message:
                payload?.message ||
                (res.status === 429
                  ? 'Too many failed license attempts. Please wait 15 minutes before trying again.'
                  : 'Invalid or already redeemed voucher code.'),
              retryAfterSeconds: payload?.retryAfterSeconds,
              remainingAttempts: payload?.remainingAttempts,
              plan: payload?.plan ?? null,
              effective_subscription: payload?.effective_subscription ?? null,
            };
          }
          return {
            success: true,
            code: payload.code,
            message: payload.message,
            idempotent: Boolean(payload.idempotent || payload.idempotent_replay),
            idempotent_replay: Boolean(payload.idempotent_replay),
            already_active: Boolean(payload.already_active || payload.idempotent_replay || payload.idempotent),
            plan: payload.plan ?? null,
            effective_subscription: payload.effective_subscription ?? null,
          };
        }
      } catch {
        shouldFallbackToRpc = true;
      }

      if (!shouldFallbackToRpc) {
        return {
          success: false,
          message: 'Unable to verify voucher with licensing server.',
        };
      }
    }

    const rpcFn = client.rpc.bind(client) as unknown as (
      fn: string,
      args: Record<string, unknown>
    ) => Promise<{ data: unknown; error: { message: string } | null }>;

    const { data, error } = await rpcFn('redeem_license_voucher', {
      p_account_id: accountId,
      p_voucher_code: normalizedCode,
      p_idempotency_key: idempotencyKey || null,
    });

    if (error) {
      throw new Error(error.message);
    }

    const parsed = (data && typeof data === 'object' ? data : null) as RedeemVoucherResponse | null;
    if (!parsed || parsed.success !== true) {
      return {
        success: false,
        code: parsed?.code,
        message: parsed?.message || 'Invalid or already redeemed voucher code.',
        plan: parsed?.plan ?? null,
        effective_subscription: parsed?.effective_subscription ?? null,
      };
    }

    return {
      success: true,
      code: parsed.code,
      message: parsed.message,
      idempotent: Boolean(parsed.idempotent || parsed.idempotent_replay),
      idempotent_replay: Boolean(parsed.idempotent_replay),
      already_active: Boolean(parsed.already_active || parsed.idempotent_replay || parsed.idempotent),
      plan: parsed.plan ?? null,
      effective_subscription: parsed.effective_subscription ?? null,
    };
  },

  async fetchSubscription(accountId: string): Promise<LicenseSubscriptionSnapshot | null> {
    const client = getSupabaseClient();
    if (!client) return null;

    const { data, error } = await client
      .from('account_subscriptions')
      .select(
        'id, account_id, plan_id, status, is_lifetime, billing_cycle, trial_started_at, trial_ends_at, current_period_start, current_period_end, period_anchor_day, grace_started_at, grace_ends_at, cancelled_at, cancel_at_period_end, last_verified_at, pending_plan_id, pending_billing_cycle, pending_effective_at, activated_by_voucher, created_at, updated_at, subscription_plans(id, code, name, tier_rank, sort_order, catalog_version, is_active, is_public, max_businesses, max_branches, max_devices, max_staff, max_websites, cross_branch_reports, shared_members, branch_website_included, custom_website_included, is_free_tier, trial_days, grace_period_days, lifetime_allowed, monthly_price_dzd, yearly_price_dzd, lifetime_price_dzd, currency, price_label, limits, features, category_overrides, display_meta, updated_at)'
      )
      .eq('account_id', accountId)
      .maybeSingle();

    if (error) {
      console.warn('[licenseService] fetchSubscription failed:', error);
      return null;
    }
    return (data as unknown as LicenseSubscriptionSnapshot) || null;
  },

  async checkAccountEntitlement(
    accountId: string,
    resource: LicenseEntitlementResource,
    currentCount = 0
  ): Promise<LicenseEntitlementResult | null> {
    const client = getSupabaseClient();
    if (!client) return null;

    const rpcFn = client.rpc.bind(client) as unknown as (
      fn: string,
      args: Record<string, unknown>
    ) => Promise<{ data: unknown; error: { message: string } | null }>;

    const { data, error } = await rpcFn('check_account_license_entitlement', {
      p_account_id: accountId,
      p_resource: resource,
      p_current_count: Math.max(0, Math.floor(currentCount)),
    });

    if (error) {
      console.warn('[licenseService] checkAccountEntitlement failed:', error);
      return null;
    }
    return (data as LicenseEntitlementResult) || null;
  },

  async fetchSubscriptionEvents(accountId: string, limit = 25) {
    const client = getSupabaseClient();
    if (!client || !accountId) return [];

    const { data, error } = await client
      .from('subscription_events')
      .select('id, source, event_type, actor_user_id, from_status, to_status, from_plan_id, to_plan_id, billing_cycle, voucher_id, period_start, period_end, metadata, created_at')
      .eq('account_id', accountId)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) {
      console.warn('[licenseService] fetchSubscriptionEvents failed:', error);
      return [];
    }
    return data || [];
  },
};

