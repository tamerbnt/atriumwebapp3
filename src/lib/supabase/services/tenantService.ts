import { isPhase2_5RpcQuarantined } from '../../../config/featureFlags';
import { getSupabaseClient, isUuid } from '../client';
import { fetchAllPages } from '../pagination';
import { mapBusinessFromDb, mapBranchFromDb } from '../mappers';
import type {
  Business,
  Branch,
  BranchOperationalStatus,
  BusinessCategory,
  TenantDeletionImpact,
} from '../../../types/index';

export interface OnboardParams {
  ownerId: string;
  fullName: string;
  email: string;
  businessName: string;
  branchName: string;
  category: BusinessCategory;
  voucherCode?: string;
  planCode?: string;
  billingCycle?: 'monthly' | 'yearly' | 'lifetime' | 'trial';
  modules?: string[] | null;
  phone?: string;
  address?: string;
  wilayaCode?: string;
  onboardingContext?: Record<string, unknown>;
  preferences?: Record<string, unknown>;
}

export interface CreateBusinessAtomicParams {
  accountId: string;
  name: string;
  category: BusinessCategory;
  address?: string;
  phone?: string;
  mainBranchName?: string;
  mainBranchCode?: string;
  businessId?: string;
  branchId?: string;
}

export interface CreateBranchAtomicParams {
  accountId: string;
  businessId: string;
  name: string;
  code?: string;
  address?: string;
  phone?: string;
  operationalStatus?: BranchOperationalStatus;
  capacityUnit?: string;
  capacityCount?: number;
  branchId?: string;
}

export const tenantService = {
  async onboardOwnerAccount(params: OnboardParams) {
    const client = getSupabaseClient();
    if (!client) {
      throw new Error('Supabase is not configured');
    }

    const rpcCaller = client.rpc.bind(client) as unknown as (
      fn: string,
      args: Record<string, unknown>
    ) => Promise<{ data: any; error: { message: string } | null }>;

    let resolvedOwnerId = params.ownerId;
    if (!isUuid(resolvedOwnerId)) {
      const { data: sessionData } = await client.auth.getSession();
      const sessionUid = sessionData?.session?.user?.id;
      if (sessionUid && isUuid(sessionUid)) {
        resolvedOwnerId = sessionUid;
      } else {
        throw new Error(
          'Authenticated user ID is missing or invalid. Please sign in again before completing onboarding.'
        );
      }
    }

    const hasVoucher = Boolean(params.voucherCode && params.voucherCode.trim());
    const baseArgs: Record<string, unknown> = {
      p_owner_id: resolvedOwnerId,
      p_full_name: params.fullName,
      p_email: params.email,
      p_business_name: params.businessName,
      p_branch_name: params.branchName,
      p_category: params.category,
      p_device_label: 'Web App',
      p_voucher_code: hasVoucher ? params.voucherCode!.trim() : null,
      p_modules: params.modules ?? null,
      p_plan_code: hasVoucher ? params.planCode || null : 'free_web',
      p_billing_cycle: hasVoucher ? params.billingCycle || null : 'trial',
    };

    const extendedArgs: Record<string, unknown> = {
      ...baseArgs,
      p_phone: params.phone || null,
      p_address: params.address || null,
      p_wilaya_code: params.wilayaCode || null,
      p_onboarding_context: params.onboardingContext || {},
      p_preferences: params.preferences || {},
    };

    if (hasVoucher && typeof fetch === 'function') {
      const { data: sessionData } = await client.auth.getSession();
      const accessToken = sessionData?.session?.access_token;
      if (accessToken) {
        let shouldFallback = false;
        try {
          const res = await fetch('/api/license/onboard', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${accessToken}`,
            },
            body: JSON.stringify(extendedArgs),
          });
          if (res.status === 404) {
            shouldFallback = true;
          } else {
            const payload = (await res.json().catch(() => null)) as Record<string, unknown> | null;
            if (!res.ok || !payload || payload.success !== true) {
              const errMsg =
                (typeof payload?.message === 'string' && payload.message) ||
                (typeof payload?.error === 'string' && payload.error) ||
                (res.status === 429
                  ? 'Too many failed license attempts. Please wait 15 minutes before trying again.'
                  : 'Invalid or already redeemed license key.');
              throw new Error(errMsg);
            }
            return payload;
          }
        } catch (err) {
          if (err instanceof TypeError) {
            shouldFallback = true;
          } else if (!shouldFallback) {
            throw err;
          }
        }
      }
    }

    let { data, error } = await rpcCaller('onboard_owner_account', extendedArgs);

    // Graceful fallback if the target Supabase project has not yet applied migration 202612180003
    if (error && /could not find the function|does not exist|schema cache/i.test(error.message)) {
      const retry = await rpcCaller('onboard_owner_account', baseArgs);
      data = retry.data;
      error = retry.error;
    }

    if (error) {
      throw new Error(error.message);
    }
    return data;
  },

  async fetchBusinesses(accountId: string, options?: { includeArchived?: boolean }): Promise<Business[]> {
    const client = getSupabaseClient();
    if (!client || !isUuid(accountId)) return [];

    try {
      const rows = await fetchAllPages(
        (from, to) => {
          let query = client
            .from('businesses')
            .select(
              'id, account_id, category, name, display_name, address, phone, logo_url, is_active, archived_at, archived_by, version, created_at'
            )
            .eq('account_id', accountId)
            .is('deleted_at', null);

          if (!options?.includeArchived) {
            query = query.eq('is_active', true).is('archived_at', null);
          }

          return query.order('id', { ascending: true }).range(from, to);
        },
        { throwOnError: true }
      );
      return rows.map(mapBusinessFromDb);
    } catch (error) {
      console.warn('[tenantService] fetchBusinesses failed:', error);
      return [];
    }
  },

  async fetchBranches(
    accountId: string,
    businessId?: string,
    options?: { includeArchived?: boolean }
  ): Promise<Branch[]> {
    const client = getSupabaseClient();
    if (!client || !isUuid(accountId)) return [];

    try {
      const rows = await fetchAllPages(
        (from, to) => {
          let query = client
            .from('branches')
            .select(
              'id, account_id, business_id, name, code, address, phone, is_main_branch, is_active, operational_status, ramp_up_until, capacity_unit, capacity_count, archived_at, archived_by, version, created_at'
            )
            .eq('account_id', accountId)
            .is('deleted_at', null);

          if (!options?.includeArchived) {
            query = query.eq('is_active', true).is('archived_at', null);
          }

          if (businessId && isUuid(businessId)) {
            query = query.eq('business_id', businessId);
          }

          return query.order('id', { ascending: true }).range(from, to);
        },
        { throwOnError: true }
      );
      return rows.map(mapBranchFromDb);
    } catch (error) {
      console.warn('[tenantService] fetchBranches failed:', error);
      return [];
    }
  },

  async fetchTenantFacilities(tenantId: string) {
    const client = getSupabaseClient();
    if (!client || !isUuid(tenantId)) return [];

    const { data, error } = await client.rpc('get_tenant_facilities', {
      p_tenant_id: tenantId,
    });

    if (error) {
      console.warn('[tenantService] get_tenant_facilities RPC failed:', error);
      return [];
    }
    return data || [];
  },

  async createBusiness(accountId: string, name: string, category: BusinessCategory, address?: string, phone?: string) {
    return this.createBusinessAtomic({ accountId, name, category, address, phone });
  },

  async createBusinessAtomic(params: CreateBusinessAtomicParams) {
    if (isPhase2_5RpcQuarantined('create_business_atomic')) {
      throw new Error('PHASE2_5_QUARANTINED: create_business_atomic');
    }
    const client = getSupabaseClient();
    if (!client) throw new Error('Supabase is not configured');

    const rpcCaller = client as unknown as {
      rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: any; error: { message: string } | null }>;
    };

    const { data, error } = await rpcCaller.rpc('create_business_atomic', {
      p_account_id: params.accountId,
      p_name: params.name,
      p_category: params.category,
      p_address: params.address || null,
      p_phone: params.phone || null,
      p_main_branch_name: params.mainBranchName || null,
      p_main_branch_code: params.mainBranchCode || null,
      p_business_id: params.businessId && isUuid(params.businessId) ? params.businessId : null,
      p_branch_id: params.branchId && isUuid(params.branchId) ? params.branchId : null,
    });

    if (error) throw new Error(error.message);
    return data;
  },

  async createBranch(accountId: string, businessId: string, name: string, address?: string, phone?: string) {
    return this.createBranchAtomic({ accountId, businessId, name, address, phone });
  },

  async createBranchAtomic(params: CreateBranchAtomicParams) {
    if (isPhase2_5RpcQuarantined('create_branch_atomic')) {
      throw new Error('PHASE2_5_QUARANTINED: create_branch_atomic');
    }
    const client = getSupabaseClient();
    if (!client) throw new Error('Supabase is not configured');

    const rpcCaller = client as unknown as {
      rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: any; error: { message: string } | null }>;
    };

    const { data, error } = await rpcCaller.rpc('create_branch_atomic', {
      p_account_id: params.accountId,
      p_business_id: params.businessId,
      p_name: params.name,
      p_code: params.code || null,
      p_address: params.address || null,
      p_phone: params.phone || null,
      p_operational_status: params.operationalStatus || 'active',
      p_capacity_unit: params.capacityUnit || null,
      p_capacity_count: params.capacityCount ?? null,
      p_branch_id: params.branchId && isUuid(params.branchId) ? params.branchId : null,
    });

    if (error) throw new Error(error.message);
    return data;
  },

  async createTenantEntityVerified(params: {
    entityType: 'business' | 'branch';
    email: string;
    password: string;
    expectedAccountId?: string;
    name: string;
    category?: BusinessCategory;
    businessId?: string;
    code?: string;
    address?: string;
    phone?: string;
    mainBranchName?: string;
    mainBranchCode?: string;
    operationalStatus?: BranchOperationalStatus;
    capacityUnit?: string;
    capacityCount?: number;
    requestedBusinessId?: string;
    requestedBranchId?: string;
  }): Promise<{
    ok: boolean;
    businessId?: string;
    branchId?: string;
    error?: string;
    errorCode?: string;
    locked?: boolean;
    retryAfterSeconds?: number;
  }> {
    try {
      const resp = await fetch('/api/tenant/create-verified', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });
      const data = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
      if (!resp.ok || data.ok !== true) {
        return {
          ok: false,
          error: typeof data.error === 'string' ? data.error : 'Unable to verify credentials or create entity.',
          errorCode: typeof data.errorCode === 'string' ? data.errorCode : undefined,
          locked: Boolean(data.locked),
          retryAfterSeconds:
            typeof data.retryAfterSeconds === 'number' ? data.retryAfterSeconds : undefined,
        };
      }
      return {
        ok: true,
        businessId: typeof data.businessId === 'string' ? data.businessId : undefined,
        branchId: typeof data.branchId === 'string' ? data.branchId : undefined,
      };
    } catch {
      return {
        ok: false,
        errorCode: 'NETWORK_ERROR',
        error: 'Unable to reach server to verify credentials.',
      };
    }
  },

  async updateBusinessDetails(params: {
    accountId: string;
    businessId: string;
    name: string;
    displayName?: string;
    address?: string;
    phone?: string;
  }) {
    if (isPhase2_5RpcQuarantined('update_business_details')) {
      throw new Error('PHASE2_5_QUARANTINED: update_business_details');
    }
    const client = getSupabaseClient();
    if (!client) throw new Error('Supabase is not configured');

    const rpcCaller = client as unknown as {
      rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: any; error: { message: string } | null }>;
    };

    const { data, error } = await rpcCaller.rpc('update_business_details', {
      p_account_id: params.accountId,
      p_business_id: params.businessId,
      p_name: params.name,
      p_display_name: params.displayName || null,
      p_address: params.address || null,
      p_phone: params.phone || null,
    });

    if (error) throw new Error(error.message);
    return data;
  },

  async updateBranchDetails(params: {
    accountId: string;
    branchId: string;
    name: string;
    code: string;
    address?: string;
    phone?: string;
    operationalStatus?: BranchOperationalStatus;
    capacityUnit?: string;
    capacityCount?: number | null;
    setMain?: boolean;
  }) {
    if (isPhase2_5RpcQuarantined('update_branch_details')) {
      throw new Error('PHASE2_5_QUARANTINED: update_branch_details');
    }
    const client = getSupabaseClient();
    if (!client) throw new Error('Supabase is not configured');

    const rpcCaller = client as unknown as {
      rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: any; error: { message: string } | null }>;
    };

    const { data, error } = await rpcCaller.rpc('update_branch_details', {
      p_account_id: params.accountId,
      p_branch_id: params.branchId,
      p_name: params.name,
      p_code: params.code,
      p_address: params.address || null,
      p_phone: params.phone || null,
      p_operational_status: params.operationalStatus || 'active',
      p_capacity_unit: params.capacityUnit || null,
      p_capacity_count: params.capacityCount ?? null,
      p_set_main: Boolean(params.setMain),
    });

    if (error) throw new Error(error.message);
    return data;
  },

  async inspectDeletionImpact(
    accountId: string,
    entityType: 'business' | 'branch',
    entityId: string
  ): Promise<TenantDeletionImpact | null> {
    if (isPhase2_5RpcQuarantined('inspect_tenant_deletion_impact')) return null;
    const client = getSupabaseClient();
    if (!client || !isUuid(accountId) || !isUuid(entityId)) return null;

    const rpcCaller = client as unknown as {
      rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: any; error: { message: string } | null }>;
    };

    const { data, error } = await rpcCaller.rpc('inspect_tenant_deletion_impact', {
      p_account_id: accountId,
      p_entity_type: entityType,
      p_entity_id: entityId,
    });

    if (error || !data?.success) return null;

    return {
      entityType,
      entityId,
      isOnlyActiveBusiness: Boolean(data.is_only_active_business),
      isOnlyActiveBranch: Boolean(data.is_only_active_branch),
      isMainBranchWithSiblings: Boolean(data.is_main_branch_with_siblings),
      hasRecords: Boolean(data.has_records),
      canHardDelete: Boolean(data.can_hard_delete),
      canArchive: Boolean(data.can_archive),
      counts: {
        documents: Number(data.counts?.documents || 0),
        payments: Number(data.counts?.payments || 0),
        stockLots: Number(data.counts?.stock_lots || 0),
        staff: Number(data.counts?.staff || 0),
        tasks: Number(data.counts?.tasks || 0),
        pendingApprovals: Number(data.counts?.pending_approvals || 0),
        customers: Number(data.counts?.customers || 0),
      },
    };
  },

  async archiveOrDeleteEntity(params: {
    accountId: string;
    entityType: 'business' | 'branch';
    entityId: string;
    mode: 'archive' | 'delete';
  }) {
    if (isPhase2_5RpcQuarantined('archive_or_delete_tenant_entity')) {
      throw new Error('PHASE2_5_QUARANTINED: archive_or_delete_tenant_entity');
    }
    const client = getSupabaseClient();
    if (!client) throw new Error('Supabase is not configured');

    const rpcCaller = client as unknown as {
      rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: any; error: { message: string } | null }>;
    };

    const { data, error } = await rpcCaller.rpc('archive_or_delete_tenant_entity', {
      p_account_id: params.accountId,
      p_entity_type: params.entityType,
      p_entity_id: params.entityId,
      p_mode: params.mode,
    });

    if (error) throw new Error(error.message);
    return data;
  },

  async restoreEntity(params: {
    accountId: string;
    entityType: 'business' | 'branch';
    entityId: string;
  }) {
    if (isPhase2_5RpcQuarantined('restore_tenant_entity')) {
      throw new Error('PHASE2_5_QUARANTINED: restore_tenant_entity');
    }
    const client = getSupabaseClient();
    if (!client) throw new Error('Supabase is not configured');

    const rpcCaller = client as unknown as {
      rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: any; error: { message: string } | null }>;
    };

    const { data, error } = await rpcCaller.rpc('restore_tenant_entity', {
      p_account_id: params.accountId,
      p_entity_type: params.entityType,
      p_entity_id: params.entityId,
    });

    if (error) throw new Error(error.message);
    return data;
  },
};
