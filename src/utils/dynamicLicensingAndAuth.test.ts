import test, { describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  addAnchoredMonths,
  calculateExactDaysRemaining,
  normalizeSubscriptionStatus,
  validateVoucherCode,
} from './rules';
import {
  evaluateLicenseEntitlement,
  mapEffectiveSubscriptionToAccountSubscription,
  mapPlanFromDb,
  OFFLINE_LEASE_DAYS,
  OFFLINE_LEASE_MS,
} from '../lib/supabase/services/licenseService';
import { evaluateDynamicTenantEntitlement } from './workspaceEngine';
import { resolveMembershipUpgradeContext } from './membershipUpgradeContext';
import { PHASE2_5_RPCS } from '../config/featureFlags';
import { INITIAL_PLANS } from '../services/seedData';
import type { BusinessCategory, Branch, Business, Device, StaffMember } from '../types/index';

const ALL_16_CATEGORIES: BusinessCategory[] = [
  'membership_session',
  'appointment_service',
  'pos_inventory',
  'project_milestone',
  'rental_booking',
  'education_cohort',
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

describe('Dynamic Licensing, Period Math, Entitlements & Staff Auth Contracts', () => {
  test('normalizeSubscriptionStatus maps legacy and canonical DB statuses uniformly', () => {
    assert.equal(normalizeSubscriptionStatus('trial'), 'trialing');
    assert.equal(normalizeSubscriptionStatus('trialing'), 'trialing');
    assert.equal(normalizeSubscriptionStatus('grace'), 'grace_period');
    assert.equal(normalizeSubscriptionStatus('grace_period'), 'grace_period');
    assert.equal(normalizeSubscriptionStatus('active'), 'active');
    assert.equal(normalizeSubscriptionStatus('expired'), 'expired');
    assert.equal(normalizeSubscriptionStatus('suspended'), 'suspended');
    assert.equal(normalizeSubscriptionStatus('cancelled'), 'cancelled');
    assert.equal(normalizeSubscriptionStatus('canceled'), 'cancelled');
  });

  test('addAnchoredMonths handles month-end clamping and leap years without drift', () => {
    const jan31_2026 = new Date('2026-01-31T10:00:00.000Z');
    const feb28_2026 = addAnchoredMonths(jan31_2026, 1, 31);
    assert.equal(feb28_2026.toISOString(), '2026-02-28T10:00:00.000Z');

    // Anchored back to 31 for March
    const mar31_2026 = addAnchoredMonths(feb28_2026, 1, 31);
    assert.equal(mar31_2026.toISOString(), '2026-03-31T10:00:00.000Z');

    // Leap year 2028
    const jan31_2028 = new Date('2028-01-31T12:00:00.000Z');
    const feb29_2028 = addAnchoredMonths(jan31_2028, 1, 31);
    assert.equal(feb29_2028.toISOString(), '2028-02-29T12:00:00.000Z');

    // Yearly renewal across leap day
    const feb28_2029 = addAnchoredMonths(feb29_2028, 12, 29);
    assert.equal(feb28_2029.toISOString(), '2029-02-28T12:00:00.000Z');
  });

  test('calculateExactDaysRemaining distinguishes lifetime, missing/invalid, expired, and active', () => {
    const now = Date.parse('2026-12-18T00:00:00.000Z');
    assert.equal(calculateExactDaysRemaining(true, undefined, now), -1);
    assert.equal(calculateExactDaysRemaining(false, undefined, now), null);
    assert.equal(calculateExactDaysRemaining(false, 'not-a-date', now), null);
    assert.equal(calculateExactDaysRemaining(false, '2026-12-17T00:00:00.000Z', now), 0);
    assert.equal(calculateExactDaysRemaining(false, '2026-12-25T00:00:00.000Z', now), 7);
  });

  test('evaluateLicenseEntitlement enforces trialing, grace_period, expired, suspended, lifetime, and free tier accurately', () => {
    const now = Date.parse('2026-12-18T12:00:00.000Z');
    const paidPlan = {
      id: 'plan_growth',
      code: 'growth',
      name: 'Growth',
      tier_rank: 2,
      is_free_tier: false,
      max_businesses: 1,
      max_branches: 3,
      max_devices: 5,
      max_staff: 8,
      max_websites: 3,
      cross_branch_reports: true,
      shared_members: false,
      branch_website_included: true,
      custom_website_included: false,
    };

    // Active trialing
    const trialingOk = evaluateLicenseEntitlement(
      {
        status: 'trialing',
        trial_ends_at: '2026-12-28T12:00:00.000Z',
        subscription_plans: paidPlan,
      },
      'staff',
      7,
      now
    );
    assert.equal(trialingOk.allowed, true);
    assert.equal(trialingOk.status, 'trialing');

    // Expired trialing
    const trialingExpired = evaluateLicenseEntitlement(
      {
        status: 'trialing',
        trial_ends_at: '2026-12-17T12:00:00.000Z',
        subscription_plans: paidPlan,
      },
      'staff',
      1,
      now
    );
    assert.equal(trialingExpired.allowed, false);
    assert.equal(trialingExpired.reason, 'TRIAL_EXPIRED');

    // Active grace_period within window
    const graceOk = evaluateLicenseEntitlement(
      {
        status: 'grace_period',
        grace_ends_at: '2026-12-20T12:00:00.000Z',
        subscription_plans: paidPlan,
      },
      'branches',
      2,
      now
    );
    assert.equal(graceOk.allowed, true);

    // Grace period with missing grace_ends_at MUST fail closed
    const graceMissing = evaluateLicenseEntitlement(
      {
        status: 'grace_period',
        grace_ends_at: null,
        subscription_plans: paidPlan,
      },
      'branches',
      0,
      now
    );
    assert.equal(graceMissing.allowed, false);
    assert.equal(graceMissing.reason, 'GRACE_EXPIRED');

    // Active paid past current_period_end
    const activeExpired = evaluateLicenseEntitlement(
      {
        status: 'active',
        is_lifetime: false,
        current_period_end: '2026-12-10T12:00:00.000Z',
        subscription_plans: paidPlan,
      },
      'businesses',
      0,
      now
    );
    assert.equal(activeExpired.allowed, false);
    assert.equal(activeExpired.reason, 'SUBSCRIPTION_EXPIRED');

    // Suspended
    const suspended = evaluateLicenseEntitlement(
      { status: 'suspended', is_lifetime: true, subscription_plans: paidPlan },
      'staff',
      0,
      now
    );
    assert.equal(suspended.allowed, false);
    assert.equal(suspended.reason, 'SUBSCRIPTION_INACTIVE');

    // Lifetime active forever
    const lifetimeOk = evaluateLicenseEntitlement(
      {
        status: 'active',
        is_lifetime: true,
        current_period_end: '2020-01-01T00:00:00.000Z',
        subscription_plans: paidPlan,
      },
      'branches',
      2,
      now
    );
    assert.equal(lifetimeOk.allowed, true);

    // Offline lease expired
    const leaseExpired = evaluateLicenseEntitlement(
      { status: 'active', is_lifetime: true, subscription_plans: paidPlan },
      'staff',
      1,
      now,
      {
        requireOfflineLease: true,
        offlineLeaseExpiresAt: new Date(now - 1000).toISOString(),
      }
    );
    assert.equal(leaseExpired.allowed, false);
    assert.equal(leaseExpired.reason, 'OFFLINE_LEASE_EXPIRED');
  });

  test('dynamic overrides resolve in order: plan base -> category_overrides -> account effective overrides across all 16 categories', () => {
    const basePlan = mapPlanFromDb({
      id: 'plan_ess',
      code: 'essential',
      name: 'Essential',
      tier_rank: 1,
      max_businesses: 1,
      max_branches: 1,
      max_devices: 2,
      max_staff: 3,
      max_websites: 1,
      cross_branch_reports: false,
      shared_members: false,
      branch_website_included: true,
      custom_website_included: false,
      category_overrides: {
        medical_clinic: {
          limits: { staff: 6 },
          features: { cross_branch_reports: true },
        },
        logistics_delivery: {
          limits: { devices: 4, future_warehouses: 2 },
          features: { future_api_access: true },
        },
      },
    });

    const sub = mapEffectiveSubscriptionToAccountSubscription({
      found: true,
      server_now: '2026-12-18T12:00:00.000Z',
      account_id: 'acc_1',
      subscription_id: 'sub_1',
      status: 'active',
      is_lifetime: false,
      billing_cycle: 'yearly',
      current_period_end: '2027-12-18T12:00:00.000Z',
      plan: {
        ...basePlan,
        tier_rank: basePlan.tierRank,
        max_businesses: basePlan.maxBusinesses,
        max_branches: basePlan.maxBranches,
        max_devices: basePlan.maxDevices,
        max_staff: basePlan.maxStaff,
        max_websites: basePlan.maxWebsites,
        cross_branch_reports: basePlan.crossBranchReports,
        shared_members: basePlan.sharedMembers,
        branch_website_included: basePlan.branchWebsiteIncluded,
        custom_website_included: basePlan.customWebsiteIncluded,
        category_overrides: basePlan.categoryOverrides,
      },
      effective_limits: { staff: 5 },
      effective_features: { branch_website: true },
    });

    assert.ok(sub);
    assert.equal(OFFLINE_LEASE_DAYS, 7);
    assert.equal(OFFLINE_LEASE_MS, 7 * 24 * 60 * 60 * 1000);
    assert.ok(sub.offlineLeaseExpiresAt);

    // Every category resolves cleanly with no crash or overlap error
    for (const cat of ALL_16_CATEGORIES) {
      const res = evaluateDynamicTenantEntitlement(sub, 'staff', 4, {
        category: cat,
        nowMs: Date.parse('2026-12-18T12:00:00.000Z'),
      });
      assert.equal(res.allowed, true, `Expected account override staff=5 to allow 4->5 for ${cat}`);
      assert.equal(res.limit, 5);
    }

    // Category-specific override for future dynamic feature & limit keys
    const futureRes = evaluateLicenseEntitlement(
      {
        status: 'active',
        is_lifetime: true,
        subscription_plans: {
          name: 'Essential',
          tier_rank: 1,
          category_overrides: basePlan.categoryOverrides,
        },
      },
      'future_api_access',
      0,
      Date.parse('2026-12-18T12:00:00.000Z'),
      { category: 'logistics_delivery' }
    );
    assert.equal(futureRes.allowed, true);
    assert.equal(futureRes.source, 'category_override');

    const limitRes = evaluateLicenseEntitlement(
      {
        status: 'active',
        is_lifetime: true,
        subscription_plans: {
          name: 'Essential',
          tier_rank: 1,
          category_overrides: basePlan.categoryOverrides,
        },
      },
      'future_warehouses',
      1,
      Date.parse('2026-12-18T12:00:00.000Z'),
      { category: 'logistics_delivery' }
    );
    assert.equal(limitRes.allowed, true);
    assert.equal(limitRes.limit_value, 2);
  });

  test('validateVoucherCode supports canonical cycles and rejects Scale lifetime', () => {
    assert.equal(validateVoucherCode('ATR-ESSENTIAL-MO-A1B2C3D4-E5F60718-9AABBCCD-DEEFF001').isValid, true);
    assert.equal(validateVoucherCode('ATR-GROWTH-YR-E5F6A7B8-C9D0E1F2-34567890-ABCDEF12').isValid, true);
    assert.equal(validateVoucherCode('ATR-BUSINESS-LIFE-99887766-55443322-1100AABB-CCDDEEFF').isValid, true);
    assert.equal(validateVoucherCode('ATR-SCALE-MO-11223344-55667788-99AABBCC-DDEEFF00').isValid, true);
    assert.equal(validateVoucherCode('ATR-SCALE-YR-55667788-99AABBCC-DDEEFF00-11223344').isValid, true);
    assert.equal(validateVoucherCode('ATR-SCALE-LIFE-55667788-99AABBCC-DDEEFF00-11223344').isValid, false);
  });

  test('resolveMembershipUpgradeContext ignores archived/inactive rows and detects expired active paid plan', () => {
    const expiredPaidSub = mapEffectiveSubscriptionToAccountSubscription({
      found: true,
      server_now: '2026-12-18T12:00:00.000Z',
      account_id: 'acc_u',
      subscription_id: 'sub_u',
      status: 'active',
      is_lifetime: false,
      billing_cycle: 'monthly',
      current_period_end: '2026-12-01T12:00:00.000Z',
      plan: {
        id: 'plan_growth',
        code: 'growth',
        name: 'Growth',
        tier_rank: 2,
        max_businesses: 1,
        max_branches: 3,
        max_devices: 5,
        max_staff: 8,
        cross_branch_reports: true,
      },
    })!;

    const businesses: Business[] = [
      { id: 'b1', accountId: 'acc_u', category: 'pos_inventory', name: 'Active', displayName: 'Active', isActive: true, createdAt: '' },
      { id: 'b2', accountId: 'acc_u', category: 'pos_inventory', name: 'Archived', displayName: 'Archived', isActive: false, archivedAt: '2026-11-01', createdAt: '' },
    ];
    const branches: Branch[] = [
      { id: 'br1', accountId: 'acc_u', businessId: 'b1', name: 'Main', code: 'M1', isMainBranch: true, isActive: true, createdAt: '' },
      { id: 'br2', accountId: 'acc_u', businessId: 'b1', name: 'Old', code: 'O1', isMainBranch: false, isActive: false, archivedAt: '2026-11-01', createdAt: '' },
    ];
    const devices: Device[] = [
      { id: 'd1', accountId: 'acc_u', branchId: 'br1', hardwareId: 'h1', label: 'POS 1', isActive: true, lastSeenAt: '', registeredAt: '' },
      { id: 'd2', accountId: 'acc_u', branchId: 'br1', hardwareId: 'h2', label: 'Old', isActive: false, lastSeenAt: '', registeredAt: '' },
    ];
    const staff: StaffMember[] = [
      { id: 's1', tenantId: 'acc_u', facilityId: 'br1', fullName: 'Owner', email: 'o@x.dz', phoneNumber: '', role: 'Owner', roleRank: 8, isActive: true, status: 'active', hireDate: '', salary: 0, paymentDay: 1, pinCode: '1234', allowedModules: [] },
      { id: 's2', tenantId: 'acc_u', facilityId: 'br1', fullName: 'Frozen', email: 'f@x.dz', phoneNumber: '', role: 'Staff', roleRank: 2, isActive: true, status: 'frozen', hireDate: '', salary: 0, paymentDay: 1, pinCode: '1234', allowedModules: [] },
    ];

    const ctx = resolveMembershipUpgradeContext({
      subscription: expiredPaidSub,
      businesses,
      branches,
      devices,
      staff,
      category: 'pos_inventory',
      reason: 'general',
      language: 'en',
    });

    assert.equal(ctx.isExpiredOrGrace, true);
    assert.equal(ctx.quotas.find((q) => q.key === 'businesses')?.used, 1);
    assert.equal(ctx.quotas.find((q) => q.key === 'branches')?.used, 1);
    assert.equal(ctx.quotas.find((q) => q.key === 'devices')?.used, 1);
    assert.equal(ctx.quotas.find((q) => q.key === 'staff')?.used, 1);
  });

  test('core licensing and atomic tenant RPCs are never quarantined in PHASE2_5_RPCS', () => {
    const coreRpcs = [
      'check_account_license_entitlement',
      'create_business_atomic',
      'create_branch_atomic',
      'update_business_details',
      'update_branch_details',
      'inspect_tenant_deletion_impact',
      'archive_or_delete_tenant_entity',
      'restore_tenant_entity',
    ];
    for (const rpc of coreRpcs) {
      assert.equal(PHASE2_5_RPCS.has(rpc), false, `${rpc} must not be quarantined`);
    }
  });

  test('SQL migration and rollback satisfy all production security, dynamic catalog, and auth contracts', () => {
    const upPath = path.resolve(
      process.cwd(),
      'supabase/migrations/202612180002_dynamic_licensing_and_staff_auth.sql'
    );
    const downPath = path.resolve(
      process.cwd(),
      'supabase/rollbacks/202612180002_dynamic_licensing_and_staff_auth.down.sql'
    );
    assert.equal(fs.existsSync(upPath), true, 'Up migration must exist');
    assert.equal(fs.existsSync(downPath), true, 'Down rollback must exist');

    const sql = fs.readFileSync(upPath, 'utf-8');
    // Required dynamic catalog & ledger tables
    for (const marker of [
      'account_entitlement_overrides',
      'subscription_events',
      'staff_invites',
      'category_overrides',
      'catalog_version',
      'uq_staff_auth_user_active',
      'WHERE auth_user_id IS NOT NULL AND deleted_at IS NULL',
      'add_anchored_months',
      'get_effective_subscription',
      'resolve_auth_context',
      'claim_staff_invite',
      'fn_enforce_license_quota_trigger',
      'fn_guard_voucher_lifetime_allowed',
      'pg_advisory_xact_lock',
      'DOWNGRADE_BLOCKED',
      'LIFETIME_ACTIVE',
      'OWNER_REQUIRED',
      'effective_subscription',
      'DROP COLUMN IF EXISTS success',
      'FOR SELECT',
    ]) {
      assert.ok(sql.includes(marker), `Migration SQL missing required contract marker: ${marker}`);
    }
  });

  test('cross-layer contracts match across SQL migration, server.ts, authService, licenseService, and INITIAL_PLANS', () => {
    const sql = fs.readFileSync(
      path.resolve(process.cwd(), 'supabase/migrations/202612180002_dynamic_licensing_and_staff_auth.sql'),
      'utf-8'
    );
    const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf-8');
    const authSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/lib/supabase/services/authService.ts'),
      'utf-8'
    );

    // 1. claim_staff_invite parameter name must be p_token everywhere
    assert.ok(sql.includes('FUNCTION public.claim_staff_invite(p_token text)'));
    assert.equal(authSrc.includes('p_invite_token'), false, 'authService must not send p_invite_token');
    assert.equal(serverSrc.includes('p_invite_token'), false, 'server.ts must not send p_invite_token');
    assert.ok(authSrc.includes('p_token:'));
    assert.ok(serverSrc.includes('p_token:'));

    // 2. staff_invites schema must match server.ts queries (no phantom status / invited_by columns)
    assert.ok(sql.includes('invited_by_user_id uuid'));
    assert.ok(sql.includes('revoked_at timestamptz'));
    assert.ok(serverSrc.includes('invited_by_user_id:'));
    assert.ok(serverSrc.includes("update({ revoked_at:"));
    assert.equal(/\.insert\(\{[^}]*\bstatus:\s*'pending'/s.test(serverSrc), false);
    assert.equal(/\.insert\(\{[^}]*\binvited_by:/s.test(serverSrc), false);

    // 3. resolve_auth_context returns canonical state & disabled branch
    for (const key of ["'state'", "'role_kind'", "'role'", "'branch_id'", "'disabled'", "'invite_id'", "'account_name'"]) {
      assert.ok(sql.includes(key), `resolve_auth_context missing key ${key}`);
    }

    // 4. redeem_license_voucher uses v_has_existing instead of stale FOUND after INSERT
    assert.ok(sql.includes('v_has_existing boolean := false;'));
    assert.ok(sql.includes('v_has_existing := FOUND;'));
    assert.ok(sql.includes('CASE WHEN v_has_existing THEN v_existing.plan_id ELSE NULL END'));

    // 5. get_effective_subscription returns aliases AND raw SQL-shaped payload maps cleanly
    for (const key of ["'subscription_id'", "'effective_limits'", "'effective_features'", "'raw_status'", "'default_trial_days'", "'plan'"]) {
      assert.ok(sql.includes(key), `get_effective_subscription missing key ${key}`);
    }
    const sqlShapedPayload = {
      found: true,
      id: 'sub_sql_1',
      account_id: 'acc_sql_1',
      plan_id: 'plan_growth',
      plan_code: 'growth',
      plan_name: 'Growth',
      tier_rank: 2,
      status: 'trialing',
      stored_status: 'trialing',
      billing_cycle: 'trial',
      is_lifetime: false,
      default_trial_days: 21,
      grace_period_days: 5,
      trial_ends_at: '2027-01-08T00:00:00.000Z',
      limits: { businesses: 1, branches: 4, devices: 5, staff: 12, websites: 3 },
      features: { branch_website: true, custom_website: false, cross_branch_reports: true, shared_members: false },
      server_now: '2026-12-18T00:00:00.000Z',
    };
    const mapped = mapEffectiveSubscriptionToAccountSubscription(sqlShapedPayload);
    assert.ok(mapped);
    assert.equal(mapped.id, 'sub_sql_1');
    assert.equal(mapped.status, 'trial');
    assert.equal(mapped.rawStatus, 'trialing');
    assert.equal(mapped.plan.trialDays, 21);
    assert.equal(mapped.plan.gracePeriodDays, 5);
    assert.equal(mapped.plan.maxBranches, 4);
    assert.equal(mapped.plan.maxStaff, 12);

    // 6. INITIAL_PLANS: only Free tier grants a 14-day trial; all paid plans have trialDays = 0 (license key required)
    const freePlan = INITIAL_PLANS.find((p) => p.isFreeTier);
    assert.equal(freePlan?.trialDays, 14);
    for (const paid of INITIAL_PLANS.filter((p) => !p.isFreeTier)) {
      assert.equal(paid.trialDays, 0, `Paid plan ${paid.name} must have trialDays = 0 (license key required)`);
    }

    // 7. Weak legacy XXXX-XXXX voucher format must be rejected
    assert.equal(validateVoucherCode('ATR-GROWTH-YR-ABCD-1234').isValid, false);
    assert.equal(
      validateVoucherCode('ATR-GROWTH-YR-01234567-89ABCDEF-01234567-89ABCDEF').isValid,
      true
    );

    // 8. Migration 202612220001 enforces free-only 14-day trial, hash-only verify_voucher_code, and LICENSE_KEY_REQUIRED
    const freeTrialMigPath = path.join(
      process.cwd(),
      'supabase',
      'migrations',
      '202612220001_free_trial_only_and_voucher_security.sql'
    );
    const freeTrialMigSql = fs.readFileSync(freeTrialMigPath, 'utf-8');
    assert.ok(freeTrialMigSql.includes('PAID_PLAN_TRIAL_NOT_ALLOWED'));
    assert.ok(freeTrialMigSql.includes('LICENSE_KEY_REQUIRED'));
    assert.ok(freeTrialMigSql.includes('v.code_hash = v_code_hash'));
    assert.ok(freeTrialMigSql.includes('REVOKE EXECUTE ON FUNCTION public.verify_voucher_code(text) FROM PUBLIC, anon'));
  });

  test('enforces license system security hardening migration, server rate limits, and client contracts', () => {
    const hardeningMigPath = path.join(
      process.cwd(),
      'supabase',
      'migrations',
      '202612260001_license_system_security_hardening.sql'
    );
    const hardeningRollbackPath = path.join(
      process.cwd(),
      'supabase',
      'rollbacks',
      '202612260001_license_system_security_hardening.down.sql'
    );
    const migSql = fs.readFileSync(hardeningMigPath, 'utf-8');
    const downSql = fs.readFileSync(hardeningRollbackPath, 'utf-8');

    // Exact signature revokes & service_role-only grants
    assert.ok(migSql.includes('REVOKE EXECUTE ON FUNCTION public.verify_voucher_code(text) FROM PUBLIC, anon, authenticated'));
    assert.ok(migSql.includes('REVOKE EXECUTE ON FUNCTION public.verify_license_key(text, text, text) FROM PUBLIC, anon, authenticated'));
    assert.ok(migSql.includes('REVOKE EXECUTE ON FUNCTION public.check_subscription_status(text) FROM PUBLIC, anon, authenticated'));
    assert.ok(migSql.includes('REVOKE EXECUTE ON FUNCTION public.admin_activate_account(text, integer, text, text) FROM PUBLIC, anon, authenticated'));

    // Per-account idempotency uniqueness + matching ON CONFLICT target
    assert.ok(migSql.includes('uq_subscription_events_account_idem'));
    assert.ok(migSql.includes('ON CONFLICT (account_id, idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING'));
    assert.ok(downSql.includes('DROP INDEX IF EXISTS public.uq_subscription_events_account_idem'));

    // Hash-only lookup, plaintext cleanup, complete rejection logging, active plan & email checks
    assert.ok(migSql.includes('WHERE v.code_hash = v_code_hash'));
    assert.ok(migSql.includes('SET code = NULL'));
    for (const reason of [
      'MISCONFIGURED_VOUCHER',
      'PLAN_MISSING',
      'PLAN_INACTIVE',
      'LIFETIME_NOT_ALLOWED',
      'EMAIL_MISMATCH',
      'DOWNGRADE_BLOCKED',
      'LIFETIME_ACTIVE',
    ]) {
      assert.ok(migSql.includes(`'${reason}'`), `Missing failure reason logging for ${reason}`);
    }

    // Rate-limit check must precede idempotency replay inside redeem_license_voucher
    const redeemIdx = migSql.indexOf('CREATE OR REPLACE FUNCTION public.redeem_license_voucher');
    assert.ok(redeemIdx >= 0);
    const redeemBody = migSql.slice(redeemIdx);
    const rateLimitPos = redeemBody.indexOf('IF v_failures >= 10 THEN');
    const replayPos = redeemBody.indexOf("'idempotent_replay', true");
    assert.ok(rateLimitPos > 0 && replayPos > rateLimitPos, 'Rate-limit check must run before idempotency replay');

    // Client licenseService uses valid subscription_events columns & hits /api/license/redeem
    const licSvcSrc = fs.readFileSync(
      path.join(process.cwd(), 'src', 'lib', 'supabase', 'services', 'licenseService.ts'),
      'utf-8'
    );
    assert.ok(licSvcSrc.includes('/api/license/redeem'));
    assert.ok(licSvcSrc.includes('actor_user_id'));
    assert.ok(licSvcSrc.includes('from_status'));
    assert.ok(licSvcSrc.includes('to_status'));
    assert.ok(!licSvcSrc.includes('previous_status'));
    assert.ok(!licSvcSrc.includes('next_status'));
    assert.ok(licSvcSrc.includes('idempotent_replay'));
    assert.ok(licSvcSrc.includes('already_active'));

    // tenantService routes voucher onboarding through /api/license/onboard
    const tenantSvcSrc = fs.readFileSync(
      path.join(process.cwd(), 'src', 'lib', 'supabase', 'services', 'tenantService.ts'),
      'utf-8'
    );
    assert.ok(tenantSvcSrc.includes('/api/license/onboard'));

    // server.ts defines persistent rate-limited license endpoints
    const serverSrc = fs.readFileSync(path.join(process.cwd(), 'server.ts'), 'utf-8');
    assert.ok(serverSrc.includes("app.post('/api/license/redeem'"));
    assert.ok(serverSrc.includes("app.post('/api/license/onboard'"));
    assert.ok(serverSrc.includes('license:redeem:fail:ip:'));
    assert.ok(serverSrc.includes('license:redeem:fail:user:'));
    assert.ok(serverSrc.includes('license:redeem:fail:acct:'));
  });
});
