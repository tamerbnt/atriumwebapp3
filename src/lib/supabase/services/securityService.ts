import { getSupabaseClient, toValidUuid } from '../client';
import { fetchAllPages } from '../pagination';
import { recordSyncOutcome, syncCoordinator, type MutateResult } from '../syncCoordinator';
import { authenticatedFetch, parseJsonSafe } from '../authenticatedFetch';
import type {
  DataConsentStatus,
  DataConsentSubjectType,
  DataProtectionConsent,
  DataSubjectRequest,
  DataSubjectRequestStatus,
  DataSubjectRequestType,
  SecurityWorkspacePolicy,
} from '../../../types/index';

const SAFE_SECURITY_POLICY_COLUMNS = [
  'id',
  'account_id',
  'business_id',
  'owner_2fa_enabled',
  'owner_2fa_secret_masked',
  'owner_2fa_verified_at',
  'session_timeout_minutes',
  'pin_lock_max_attempts',
  'pin_lockout_seconds',
  'require_pin_on_idle',
  'log_sensitive_reads',
  'data_retention_days',
  'law_18_07_review_status',
  'counsel_review_notes',
  'updated_by_staff_id',
  'version',
  'created_at',
  'updated_at',
  'deleted_at',
].join(', ');

async function getAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const client = getSupabaseClient();
  if (client) {
    try {
      const { data } = await client.auth.getSession();
      const token = data?.session?.access_token;
      if (token) headers.Authorization = `Bearer ${token}`;
    } catch {
      // Unauthenticated local preview fallback
    }
  }
  return headers;
}

export function mapSecurityPolicyFromDb(row: any): SecurityWorkspacePolicy {
  const hasMasked = Boolean(row.owner_2fa_secret_masked);
  const hasVerified = Boolean(row.owner_2fa_verified_at);
  const rawEnabled = Boolean(row.owner_2fa_enabled);
  const configured =
    typeof row.owner2faConfigured === 'boolean'
      ? row.owner2faConfigured
      : rawEnabled && hasMasked && hasVerified;
  return {
    id: row.id,
    accountId: row.account_id,
    businessId: row.business_id,
    owner2faEnabled: rawEnabled && configured,
    owner2faConfigured: configured,
    owner2faSecretMasked: configured ? row.owner_2fa_secret_masked || undefined : undefined,
    owner2faRecoveryHashes: Array.isArray(row.owner_2fa_recovery_hashes)
      ? (row.owner_2fa_recovery_hashes as string[])
      : [],
    owner2faRecoveryCount:
      typeof row.owner2faRecoveryCount === 'number' ? row.owner2faRecoveryCount : undefined,
    owner2faVerifiedAt: configured ? row.owner_2fa_verified_at || undefined : undefined,
    sessionTimeoutMinutes: Math.max(5, Number(row.session_timeout_minutes ?? 15)),
    pinLockMaxAttempts: Math.max(3, Number(row.pin_lock_max_attempts ?? 5)),
    pinLockoutSeconds: Math.max(30, Number(row.pin_lockout_seconds ?? 300)),
    requirePinOnIdle: Boolean(row.require_pin_on_idle),
    logSensitiveReads: Boolean(row.log_sensitive_reads),
    dataRetentionDays: Number(row.data_retention_days ?? 1825),
    law1807ReviewStatus:
      row.law_18_07_review_status === 'counsel_reviewed'
        ? 'counsel_reviewed'
        : 'pending_counsel_review',
    counselReviewNotes: row.counsel_review_notes || undefined,
    updatedByStaffId: row.updated_by_staff_id || undefined,
    version: row.version != null ? Number(row.version) : undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at || undefined,
  };
}

export function mapConsentFromDb(row: any): DataProtectionConsent {
  return {
    id: row.id,
    accountId: row.account_id,
    businessId: row.business_id,
    branchId: row.branch_id || undefined,
    subjectType: row.subject_type as DataConsentSubjectType,
    subjectId: row.subject_id || '',
    subjectName: row.subject_name || '',
    purpose: row.purpose || '',
    legalBasis: (row.legal_basis || 'consent') as DataProtectionConsent['legalBasis'],
    status: (row.status || 'granted') as DataConsentStatus,
    consentMethod: (row.consent_method || 'digital_pin') as DataProtectionConsent['consentMethod'],
    capturedByStaffId: row.captured_by_staff_id || undefined,
    grantedAt: row.granted_at || row.created_at,
    withdrawnAt: row.withdrawn_at || undefined,
    notes: row.notes || undefined,
    version: row.version != null ? Number(row.version) : undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at || undefined,
  };
}

export function mapDsrFromDb(row: any): DataSubjectRequest {
  return {
    id: row.id,
    accountId: row.account_id,
    businessId: row.business_id,
    branchId: row.branch_id || undefined,
    subjectType: row.subject_type as DataConsentSubjectType,
    subjectId: row.subject_id || '',
    subjectName: row.subject_name || '',
    requestType: row.request_type as DataSubjectRequestType,
    status: (row.status || 'requested') as DataSubjectRequestStatus,
    requestedByStaffId: row.requested_by_staff_id || undefined,
    processedByStaffId: row.processed_by_staff_id || undefined,
    exportSummary: row.export_summary ?? null,
    reason: row.reason || undefined,
    processedAt: row.processed_at || undefined,
    version: row.version != null ? Number(row.version) : undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at || undefined,
  };
}

export const securityService = {
  async fetchSecurityDataForBusiness(businessId: string): Promise<{
    policy: SecurityWorkspacePolicy | null;
    consents: DataProtectionConsent[];
    requests: DataSubjectRequest[];
  }> {
    const client = getSupabaseClient();
    if (!client) {
      return { policy: null, consents: [], requests: [] };
    }
    const bizUuid = toValidUuid(businessId);
    const reportFailure = (table: string, err: any) => {
      const code = String(err?.code || '');
      const msg = err?.message || String(err);
      const permanentError = ['42P01', 'PGRST205', '42501', '42703'].includes(code);
      console[permanentError ? 'error' : 'warn'](
        `[securityService] fetch ${table} failed${code ? ` (${code})` : ''}:`,
        msg
      );
      recordSyncOutcome(table, undefined, {
        success: false,
        queued: false,
        permanentError,
        error: msg,
      });
    };

    const fetchPolicy = async () => {
      try {
        const res = await (client as any)
          .from('security_workspace_policies')
          .select(SAFE_SECURITY_POLICY_COLUMNS)
          .eq('business_id', bizUuid)
          .is('deleted_at', null)
          .maybeSingle();
        if (res?.error) throw res.error;
        return res?.data ? mapSecurityPolicyFromDb(res.data) : null;
      } catch (err) {
        reportFailure('security_workspace_policies', err);
        return null;
      }
    };

    const fetchPaged = async (table: string) => {
      try {
        return await fetchAllPages<any>(
          (from, to) =>
            (client as any)
              .from(table)
              .select('*')
              .eq('business_id', bizUuid)
              .is('deleted_at', null)
              .order('created_at', { ascending: false })
              .range(from, to),
          { throwOnError: true }
        );
      } catch (err) {
        reportFailure(table, err);
        return [];
      }
    };

    const [policy, consentRows, dsrRows] = await Promise.all([
      fetchPolicy(),
      fetchPaged('data_protection_consents'),
      fetchPaged('data_subject_requests'),
    ]);

    return {
      policy,
      consents: consentRows.map(mapConsentFromDb),
      requests: dsrRows.map(mapDsrFromDb),
    };
  },

  async upsertSecurityPolicy(policy: SecurityWorkspacePolicy, staffId?: string): Promise<MutateResult> {
    const payload = {
      id: toValidUuid(policy.id),
      account_id: toValidUuid(policy.accountId),
      business_id: toValidUuid(policy.businessId),
      session_timeout_minutes: policy.sessionTimeoutMinutes,
      pin_lock_max_attempts: policy.pinLockMaxAttempts,
      pin_lockout_seconds: policy.pinLockoutSeconds,
      require_pin_on_idle: Boolean(policy.requirePinOnIdle),
      log_sensitive_reads: Boolean(policy.logSensitiveReads),
      data_retention_days: policy.dataRetentionDays,
      law_18_07_review_status: policy.law1807ReviewStatus,
      counsel_review_notes: policy.counselReviewNotes || null,
      updated_by_staff_id: staffId ? toValidUuid(staffId) : null,
      version: policy.version ?? 1,
      created_at: policy.createdAt,
      updated_at: policy.updatedAt,
    };
    return await syncCoordinator.mutateOrQueueUpsert('security_workspace_policies', payload, {
      onConflict: 'business_id',
      expectedVersion: policy.version ?? 1,
      entityType: 'security_policy',
      entityLabel: policy.businessId,
    });
  },

  async fetchServerSecurityPolicy(
    businessId: string,
    terminalId?: string
  ): Promise<{
    ok: boolean;
    policy?: SecurityWorkspacePolicy;
    lockout?: { locked: boolean; failedAttempts: number; remainingAttempts: number; retryAfterSeconds: number };
  }> {
    try {
      const headers = await getAuthHeaders();
      if (getSupabaseClient() && !headers.Authorization) {
        return { ok: false };
      }
      const qs = new URLSearchParams({ businessId });
      if (terminalId) qs.set('terminalId', terminalId);
      const res = await authenticatedFetch(`/api/security/policy?${qs.toString()}`, {
        headers,
      });
      if (!res.ok) return { ok: false };
      return (await parseJsonSafe<{ ok: boolean; policy?: SecurityWorkspacePolicy; lockout?: { locked: boolean; failedAttempts: number; remainingAttempts: number; retryAfterSeconds: number } }>(res)).data || { ok: false };
    } catch {
      return { ok: false };
    }
  },

  async saveServerSecurityPolicy(input: {
    businessId: string;
    requirePinOnIdle?: boolean;
    sessionTimeoutMinutes?: number;
    pinLockMaxAttempts?: number;
    pinLockoutSeconds?: number;
    logSensitiveReads?: boolean;
    dataRetentionDays?: number;
    law1807ReviewStatus?: 'pending_counsel_review' | 'counsel_reviewed';
    counselReviewNotes?: string | null;
    stepUpToken?: string;
  }): Promise<{ ok: boolean; policy?: SecurityWorkspacePolicy; error?: string; errorCode?: string }> {
    try {
      const headers = await getAuthHeaders();
      const { stepUpToken, ...payload } = input;
      if (stepUpToken) {
        headers['x-step-up-token'] = stepUpToken;
      }
      const res = await authenticatedFetch('/api/security/policy', {
        method: 'PUT',
        headers,
        body: JSON.stringify(payload),
      });
      return (await parseJsonSafe<{ ok: boolean; policy?: SecurityWorkspacePolicy; error?: string; errorCode?: string }>(res)).data || { ok: false, error: `HTTP ${res.status}` };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
    }
  },

  async requestSecurityStepUp(input: {
    businessId: string;
    email: string;
    password: string;
  }): Promise<{ ok: boolean; stepUpToken?: string; expiresAt?: string; error?: string }> {
    try {
      const res = await authenticatedFetch('/api/security/step-up', {
        method: 'POST',
        headers: await getAuthHeaders(),
        body: JSON.stringify(input),
      });
      return (await parseJsonSafe<{ ok: boolean; stepUpToken?: string; expiresAt?: string; error?: string }>(res)).data || { ok: false, error: `HTTP ${res.status}` };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
    }
  },

  async beginServer2faEnrollment(input: {
    businessId: string;
    stepUpToken: string;
  }): Promise<{
    ok: boolean;
    enrollment?: {
      maskedSecret: string;
      manualKey: string;
      otpAuthUri: string;
      qrSvg: string;
      recoveryCodes: string[];
      expiresAt: string;
    };
    errorCode?: string;
    error?: string;
  }> {
    try {
      const res = await authenticatedFetch('/api/security/2fa/enroll', {
        method: 'POST',
        headers: await getAuthHeaders(),
        body: JSON.stringify(input),
      });
      return (await parseJsonSafe<{ ok: boolean; enrollment?: { maskedSecret: string; manualKey: string; otpAuthUri: string; qrSvg: string; recoveryCodes: string[]; expiresAt: string }; errorCode?: string; error?: string }>(res)).data || { ok: false, error: `HTTP ${res.status}` };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
    }
  },

  async confirmServer2faEnrollment(input: {
    businessId: string;
    stepUpToken: string;
    totpCode: string;
  }): Promise<{ ok: boolean; policy?: SecurityWorkspacePolicy; errorCode?: string; error?: string }> {
    try {
      const res = await authenticatedFetch('/api/security/2fa/confirm', {
        method: 'POST',
        headers: await getAuthHeaders(),
        body: JSON.stringify(input),
      });
      return (await parseJsonSafe<{ ok: boolean; policy?: SecurityWorkspacePolicy; errorCode?: string; error?: string }>(res)).data || { ok: false, error: `HTTP ${res.status}` };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
    }
  },

  async disableServer2fa(input: {
    businessId: string;
    stepUpToken: string;
    verificationCode: string;
  }): Promise<{ ok: boolean; policy?: SecurityWorkspacePolicy; errorCode?: string; error?: string }> {
    try {
      const res = await authenticatedFetch('/api/security/2fa/disable', {
        method: 'POST',
        headers: await getAuthHeaders(),
        body: JSON.stringify(input),
      });
      return (await parseJsonSafe<{ ok: boolean; policy?: SecurityWorkspacePolicy; errorCode?: string; error?: string }>(res)).data || { ok: false, error: `HTTP ${res.status}` };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
    }
  },

  async unlockSessionViaServer(input: {
    businessId: string;
    branchId?: string;
    terminalId?: string;
    mode: 'pin' | 'password';
    pin?: string;
    email?: string;
    password?: string;
    totpOrRecoveryCode?: string;
    staffId?: string;
  }): Promise<{
    ok: boolean;
    fallbackToLocal?: boolean;
    requires2fa?: boolean;
    locked?: boolean;
    retryAfterSeconds?: number;
    remainingAttempts?: number;
    matchedUserName?: string;
    token?: string;
    staff?: {
      id: string;
      fullName: string;
      email: string;
      role: string;
      roleRank: number;
      branchId?: string;
    };
    policy?: SecurityWorkspacePolicy;
    error?: string;
  }> {
    try {
      const res = await authenticatedFetch('/api/security/unlock', {
        method: 'POST',
        headers: await getAuthHeaders(),
        body: JSON.stringify(input),
      });
      return (await parseJsonSafe<{ ok: boolean; fallbackToLocal?: boolean; requires2fa?: boolean; locked?: boolean; retryAfterSeconds?: number; remainingAttempts?: number; matchedUserName?: string; token?: string; staff?: { id: string; fullName: string; email: string; role: string; roleRank: number; branchId?: string }; policy?: SecurityWorkspacePolicy; error?: string }>(res)).data || { ok: false, error: `HTTP ${res.status}` };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
    }
  },

  async upsertDataConsent(consent: DataProtectionConsent, staffId?: string): Promise<MutateResult> {
    const payload = {
      id: toValidUuid(consent.id),
      account_id: toValidUuid(consent.accountId),
      business_id: toValidUuid(consent.businessId),
      branch_id: consent.branchId ? toValidUuid(consent.branchId) : null,
      subject_type: consent.subjectType,
      subject_id: consent.subjectId,
      subject_name: consent.subjectName,
      purpose: consent.purpose,
      legal_basis: consent.legalBasis,
      status: consent.status,
      consent_method: consent.consentMethod,
      captured_by_staff_id: staffId ? toValidUuid(staffId) : null,
      granted_at: consent.grantedAt,
      withdrawn_at: consent.withdrawnAt || null,
      notes: consent.notes || null,
      version: consent.version ?? 1,
      created_at: consent.createdAt,
      updated_at: consent.updatedAt,
    };
    return await syncCoordinator.mutateOrQueueUpsert('data_protection_consents', payload, {
      onConflict: 'id',
      expectedVersion: consent.version ?? 1,
      entityType: 'data_consent',
      entityLabel: consent.subjectName,
    });
  },

  async upsertDataSubjectRequest(req: DataSubjectRequest, staffId?: string): Promise<MutateResult> {
    const payload = {
      id: toValidUuid(req.id),
      account_id: toValidUuid(req.accountId),
      business_id: toValidUuid(req.businessId),
      branch_id: req.branchId ? toValidUuid(req.branchId) : null,
      subject_type: req.subjectType,
      subject_id: req.subjectId,
      subject_name: req.subjectName,
      request_type: req.requestType,
      status: req.status,
      requested_by_staff_id: (req.requestedByStaffId || staffId)
        ? toValidUuid(req.requestedByStaffId || staffId || '')
        : null,
      processed_by_staff_id: req.processedByStaffId ? toValidUuid(req.processedByStaffId) : null,
      export_summary: req.exportSummary || null,
      reason: req.reason || null,
      processed_at: req.processedAt || null,
      version: req.version ?? 1,
      created_at: req.createdAt,
      updated_at: req.updatedAt,
    };
    return await syncCoordinator.mutateOrQueueUpsert('data_subject_requests', payload, {
      onConflict: 'id',
      expectedVersion: req.version ?? 1,
      entityType: 'data_subject_request',
      entityLabel: `${req.requestType}:${req.subjectName}`,
    });
  },

  async processDataSubjectRequest(params: {
    requestId: string;
    action: 'export' | 'erase' | 'reject';
    exportSummary?: Record<string, any> | null;
    reason?: string;
  }): Promise<MutateResult> {
    const recordId = toValidUuid(params.requestId);
    return await syncCoordinator.rpcOrQueue(
      'process_data_subject_request',
      {
        p_request_id: recordId,
        p_action: params.action,
        p_export_summary: params.exportSummary || null,
        p_reason: params.reason || null,
      },
      {
        table: 'data_subject_requests',
        recordId,
        entityType: 'data_subject_request',
        entityLabel: `${params.action}:${params.requestId}`,
      }
    );
  },
};
