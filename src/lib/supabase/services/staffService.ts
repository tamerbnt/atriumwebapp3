import { getSupabaseClient, isUuid, toValidUuid } from '../client';
import { fetchAllPages } from '../pagination';
import {
  mapStaffFromDb,
  mapStaffRoleToDb,
  mapAttendanceLogFromDb,
  mapSalaryAdvanceFromDb,
  mapPayrollRunFromDb,
  mapPayrollSlipFromDb,
} from '../mappers';
import { buildTraceEnvelope, recordSyncOutcome, syncCoordinator, type MutateResult } from '../syncCoordinator';
import { authenticatedFetch, parseJsonSafe } from '../authenticatedFetch';
import {
  executeWithColumnFallback,
  extractMissingColumnName,
  filterSelectColumns,
  isMissingColumnSchemaError,
} from '../columnFallback';
import type {
  StaffMember,
  StaffAttendanceLogRecord,
  StaffSalaryAdvance,
  StaffPayrollRunRecord,
  StaffPayrollSlipRecord,
} from '../../../types/index';

const STAFF_OPTIONAL_COLUMNS = [
  'avatar_id',
  'role_key',
  'custom_job_title',
  'gender',
  'age',
  'address',
  'can_login_email',
  'can_login_phone',
  'can_login_pin',
  'must_change_password',
  'chair_or_studio',
  'service_commission_rate',
  'retail_commission_rate',
] as const;

const staffKnownMissingColumns = new Set<string>();

function buildStaffUpsertPayload(staff: StaffMember): Record<string, any> {
  const trace = buildTraceEnvelope({
    accountId: staff.accountId || staff.tenantId,
    businessId: staff.businessId,
    branchId: staff.branchId || staff.facilityId,
    staffId: staff.staffId,
  });

  return {
    id: toValidUuid(staff.id),
    account_id: trace.account_id,
    business_id: trace.business_id,
    branch_id: trace.branch_id,
    updated_by_staff_id: trace.updated_by_staff_id,
    device_id: trace.device_id,
    ...(staff.authUserId !== undefined
      ? { auth_user_id: staff.authUserId && isUuid(staff.authUserId) ? staff.authUserId : null }
      : {}),
    full_name: staff.fullName,
    email: staff.email || null,
    phone: staff.phoneNumber || null,
    ...(staff.avatarId !== undefined ? { avatar_id: staff.avatarId || null } : {}),
    role: mapStaffRoleToDb(staff.role),
    ...(staff.roleKey !== undefined ? { role_key: staff.roleKey || null } : {}),
    ...(staff.customJobTitle !== undefined ? { custom_job_title: staff.customJobTitle || null } : {}),
    ...(staff.gender !== undefined ? { gender: staff.gender || null } : {}),
    ...(staff.age !== undefined ? { age: staff.age ?? null } : {}),
    ...(staff.address !== undefined ? { address: staff.address || null } : {}),
    ...(staff.canLoginEmail !== undefined ? { can_login_email: Boolean(staff.canLoginEmail) } : {}),
    ...(staff.canLoginPhone !== undefined ? { can_login_phone: Boolean(staff.canLoginPhone) } : {}),
    ...(staff.canLoginPin !== undefined ? { can_login_pin: Boolean(staff.canLoginPin) } : {}),
    ...(staff.mustChangePassword !== undefined
      ? { must_change_password: Boolean(staff.mustChangePassword) }
      : {}),
    salary: staff.salary || 0,
    payment_day: staff.paymentDay || 28,
    ccp_number: staff.ccpNumber || null,
    ccp_key: staff.ccpKey || null,
    bank_rib: staff.bankRib || null,
    payment_method: staff.paymentMethod || 'cash',
    card_id: staff.cardId || null,
    badge_token: staff.badgeToken || null,
    ...(staff.chairOrStudio !== undefined || staff.assignedChairOrStudio !== undefined
      ? { chair_or_studio: staff.chairOrStudio ?? staff.assignedChairOrStudio ?? null }
      : {}),
    ...(staff.serviceCommissionRate !== undefined
      ? { service_commission_rate: staff.serviceCommissionRate }
      : {}),
    ...(staff.retailCommissionRate !== undefined
      ? { retail_commission_rate: staff.retailCommissionRate }
      : {}),
    status: staff.status || 'active',
    is_active: staff.isActive ?? true,
    updated_at: trace.updated_at,
  };
}

export interface StaffWriteResult extends MutateResult {
  staff?: StaffMember;
  pinOk?: boolean;
}

export const staffService = {
  async getStaffProfiles(email: string) {
    const client = getSupabaseClient();
    if (!client) return [];

    const { data, error } = await client.rpc('get_staff_profiles', {
      p_email: email.trim().toLowerCase(),
    });

    if (error) {
      console.warn('[staffService] get_staff_profiles RPC failed:', error);
      return [];
    }
    return data || [];
  },

  async verifyPin(branchId: string, pin: string) {
    const client = getSupabaseClient();
    if (!client) return { success: false, error: 'UNCONFIGURED' };

    const { data, error } = await (client as any).rpc('verify_staff_pin', {
      p_branch_id: toValidUuid(branchId),
      p_pin: pin,
    });
    if (error) return { success: false, error: error.message };
    return data || { success: false };
  },

  async setPin(staffId: string, newPin: string): Promise<boolean> {
    const client = getSupabaseClient();
    if (!client || !isUuid(staffId)) return false;

    const { data, error } = await (client as any).rpc('set_staff_pin', {
      p_staff_id: staffId,
      p_new_pin: newPin,
    });
    return !error && Boolean((data as any)?.success);
  },

  async provisionStaffAccess(params: {
    businessId: string;
    branchId?: string | null;
    staffId?: string | null;
    fullName: string;
    email: string;
    role: string;
    roleKey?: string;
    password?: string;
    mustChangePassword?: boolean;
  }): Promise<{
    ok: boolean;
    action?: 'created' | 'updated' | 'linked';
    authUserId?: string;
    error?: string;
    errorCode?: string;
  }> {
    try {
      const resp = await authenticatedFetch('/api/staff/provision-access', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(params),
      });
      const parsed = await parseJsonSafe<Record<string, unknown>>(resp);
      const data = parsed.data || {};
      if (!resp.ok || data.ok !== true) {
        return {
          ok: false,
          errorCode: typeof data.errorCode === 'string' ? data.errorCode : undefined,
          error:
            typeof data.error === 'string'
              ? data.error
              : parsed.errorText || 'Unable to provision staff login credentials.',
        };
      }
      return {
        ok: true,
        action: data.action as 'created' | 'updated' | 'linked' | undefined,
        authUserId: typeof data.authUserId === 'string' ? data.authUserId : undefined,
      };
    } catch {
      return {
        ok: false,
        errorCode: 'NETWORK_ERROR',
        error: 'Unable to reach the authentication server.',
      };
    }
  },

  async fetchStaffForSync(
    accountId: string,
    branchId?: string,
    updatedAfter?: string | null
  ): Promise<StaffMember[]> {
    const client = getSupabaseClient();
    if (!client || !isUuid(accountId)) return [];

    try {
      const { data: rpcData, error: rpcError } = await client.rpc('get_staff_for_sync', {
        p_account_id: accountId,
        p_facility_id: branchId && isUuid(branchId) ? branchId : null,
        p_updated_after: updatedAfter || null,
      });

      if (!rpcError && Array.isArray(rpcData)) {
        return rpcData.map((row: any) => mapStaffFromDb(row, branchId));
      }
    } catch {
      // Fallback below
    }

    try {
      const extCols =
        'id, account_id, business_id, branch_id, auth_user_id, full_name, email, phone, avatar_id, role, role_key, custom_job_title, gender, age, address, can_login_email, can_login_phone, can_login_pin, must_change_password, is_active, created_at, salary, payment_day, ccp_number, ccp_key, bank_rib, payment_method, card_id, badge_token, chair_or_studio, service_commission_rate, retail_commission_rate, status, version';
      const baseCols =
        'id, account_id, business_id, branch_id, auth_user_id, full_name, email, phone, role, is_active, created_at, salary, payment_day, ccp_number, ccp_key, bank_rib, payment_method, card_id, badge_token, status';

      const runQuery = (cols: string) =>
        fetchAllPages(
          (from, to) => {
            let query = client
              .from('staff')
              .select(cols)
              .eq('account_id', accountId)
              .eq('is_active', true)
              .is('deleted_at', null)
              .order('id', { ascending: true })
              .range(from, to);

            if (updatedAfter) {
              query = query.gt('updated_at', updatedAfter);
            }
            return query;
          },
          { throwOnError: true }
        );

      const optionalSet = new Set<string>(STAFF_OPTIONAL_COLUMNS);
      let rows: any[] = [];
      let attempts = 0;
      while (true) {
        const cols = filterSelectColumns(extCols, staffKnownMissingColumns);
        try {
          rows = await runQuery(cols);
          break;
        } catch (err: any) {
          if (isMissingColumnSchemaError(err) && attempts < optionalSet.size) {
            const missingCol = extractMissingColumnName(err);
            if (missingCol && optionalSet.has(missingCol) && !staffKnownMissingColumns.has(missingCol)) {
              staffKnownMissingColumns.add(missingCol);
              attempts += 1;
              continue;
            }
            rows = await runQuery(baseCols);
            break;
          }
          throw err;
        }
      }
      return rows.map((row) => mapStaffFromDb(row, branchId));
    } catch (error) {
      console.warn('[staffService] fetchStaff failed:', error);
      return [];
    }
  },

  async createStaffWithResult(staff: StaffMember): Promise<StaffWriteResult> {
    const initialPayload = buildStaffUpsertPayload(staff);
    const { result: res } = await executeWithColumnFallback(
      initialPayload,
      (payload) =>
        syncCoordinator.mutateOrQueueUpsert('staff', payload, {
          expectedVersion: staff.version,
          entityType: 'Staff',
          entityLabel: staff.fullName,
          localData: payload,
        }),
      {
        optionalColumns: STAFF_OPTIONAL_COLUMNS,
        knownMissing: staffKnownMissingColumns,
        getError: (r) => r.error,
        shouldRetry: (r) => !r.success && !r.queued,
      }
    );

    if (!res.success && !res.queued) {
      return { ...res, pinOk: false };
    }

    let pinOk = true;
    if (res.success && staff.pinCode && staff.pinCode !== '****') {
      pinOk = await staffService.setPin(initialPayload.id, staff.pinCode);
      if (!pinOk) {
        console.warn('[staffService] createStaff saved row but setPin failed for', initialPayload.id);
        recordSyncOutcome('staff', initialPayload.id, {
          success: false,
          queued: false,
          error: 'PIN_UPDATE_FAILED',
        });
      }
    }
    return {
      ...res,
      pinOk,
      staff: { ...staff, id: initialPayload.id },
    };
  },

  async createStaff(staff: StaffMember): Promise<StaffMember | null> {
    const res = await staffService.createStaffWithResult(staff);
    if (!res.success && !res.queued) {
      throw new Error(res.error || 'Failed to save staff member to server.');
    }
    return res.staff ?? { ...staff, id: toValidUuid(staff.id) };
  },

  async updateStaffWithResult(staff: StaffMember): Promise<StaffWriteResult> {
    const initialPayload = buildStaffUpsertPayload(staff);
    const { result: res } = await executeWithColumnFallback(
      initialPayload,
      (payload) =>
        syncCoordinator.mutateOrQueueUpsert('staff', payload, {
          expectedVersion: staff.version,
          entityType: 'Staff',
          entityLabel: staff.fullName,
          localData: payload,
        }),
      {
        optionalColumns: STAFF_OPTIONAL_COLUMNS,
        knownMissing: staffKnownMissingColumns,
        getError: (r) => r.error,
        shouldRetry: (r) => !r.success && !r.queued,
      }
    );

    let pinOk = true;
    if (res.success && staff.pinCode && staff.pinCode !== '****') {
      pinOk = await staffService.setPin(initialPayload.id, staff.pinCode);
      if (!pinOk) {
        console.warn('[staffService] updateStaff saved row but setPin failed for', initialPayload.id);
        recordSyncOutcome('staff', initialPayload.id, {
          success: false,
          queued: false,
          error: 'PIN_UPDATE_FAILED',
        });
      }
    }
    return { ...res, pinOk };
  },

  async updateStaff(staff: StaffMember): Promise<boolean> {
    const res = await staffService.updateStaffWithResult(staff);
    if (!res.success && !res.queued) {
      throw new Error(res.error || 'Failed to update staff member on server.');
    }
    return res.success && Boolean(res.pinOk);
  },

  async deleteStaff(staffId: string, deletedByStaffId?: string): Promise<boolean> {
    const res = await syncCoordinator.softDeleteRow('staff', staffId, deletedByStaffId);
    return res.success;
  },

  async updateMyProfile(params: {
    staffId?: string | null;
    fullName: string;
    email?: string | null;
    phone?: string | null;
    avatarId?: string | null;
    updateAccount?: boolean;
    branchId?: string;
    expectedVersion?: number;
  }) {
    const validStaffId = params.staffId && isUuid(params.staffId) ? params.staffId : null;
    return syncCoordinator.rpcOrQueue<{
      success: boolean;
      error?: string;
      staff?: {
        id: string;
        full_name: string;
        email: string | null;
        phone: string | null;
        avatar_id: string | null;
        version?: number;
        updated_at?: string;
      } | null;
      account?: {
        id: string;
        full_name: string;
        email: string;
        phone_number: string | null;
        avatar_id: string | null;
        updated_at?: string;
      } | null;
    }>(
      'update_my_profile',
      {
        p_staff_id: validStaffId,
        p_full_name: params.fullName.trim(),
        p_email: params.email ? params.email.trim().toLowerCase() : null,
        p_phone: params.phone ? params.phone.trim() : null,
        p_avatar_id: params.avatarId ? params.avatarId.trim() : null,
        p_update_account: Boolean(params.updateAccount),
      },
      {
        table: params.updateAccount && !validStaffId ? 'accounts' : 'staff',
        recordId: validStaffId || 'self',
        expectedVersion: params.expectedVersion,
        branchId: params.branchId,
        entityType: 'Profile',
        entityLabel: params.fullName.trim(),
      }
    );
  },

  // ========================================================================
  // Workforce ERP: Attendance, Salary Advances, Payroll Runs & Slips
  // ========================================================================
  async fetchAttendanceLogs(branchId: string, updatedAfter?: string | null): Promise<StaffAttendanceLogRecord[]> {
    const client = getSupabaseClient();
    if (!client) return [];

    const rows = await fetchAllPages<any>((from, to) => {
      let query = (client as any)
        .from('staff_attendance_logs')
        .select(
          'id, account_id, business_id, branch_id, staff_id, staff_name, staff_role, log_timestamp, log_date, type, method, source, entered_by, entered_by_name, terminal_id, notes, version'
        )
        .eq('branch_id', toValidUuid(branchId))
        .is('deleted_at', null)
        .order('log_timestamp', { ascending: false })
        .order('id', { ascending: false })
        .range(from, to);

      if (updatedAfter) query = query.gt('updated_at', updatedAfter);
      return query;
    });
    return rows.map(mapAttendanceLogFromDb);
  },

  async upsertAttendanceLog(entry: StaffAttendanceLogRecord): Promise<boolean> {
    const trace = buildTraceEnvelope({
      accountId: entry.accountId,
      businessId: entry.businessId,
      branchId: entry.branchId,
      staffId: entry.staffId,
    });
    const payload = {
      id: toValidUuid(entry.id),
      ...trace,
      staff_name: entry.staffName,
      staff_role: entry.staffRole,
      log_timestamp: entry.timestamp,
      log_date: entry.date,
      type: entry.type,
      method: entry.method,
      source: entry.source || entry.method || 'kiosk',
      entered_by: entry.enteredBy && isUuid(entry.enteredBy) ? entry.enteredBy : null,
      entered_by_name: entry.enteredByName || null,
      terminal_id: entry.terminalId || null,
      notes: entry.notes || null,
    };
    // staff_attendance_logs is append-only in DB; insert via upsert(onConflict id) for offline retry safety
    const res = await syncCoordinator.mutateOrQueueUpsert('staff_attendance_logs', payload, {
      entityType: 'StaffAttendanceLog',
      entityLabel: `${entry.staffName} (${entry.date})`,
      localData: payload,
    });
    return res.success;
  },

  async fetchSalaryAdvances(branchId: string, updatedAfter?: string | null): Promise<StaffSalaryAdvance[]> {
    const client = getSupabaseClient();
    if (!client) return [];

    const rows = await fetchAllPages<any>((from, to) => {
      let query = (client as any)
        .from('staff_salary_advances')
        .select(
          'id, account_id, business_id, branch_id, staff_id, staff_name, amount_dzd, date_issued, payment_method, reason, voucher_number, status, deducted_in_period, version'
        )
        .eq('branch_id', toValidUuid(branchId))
        .is('deleted_at', null)
        .order('date_issued', { ascending: false })
        .order('id', { ascending: false })
        .range(from, to);

      if (updatedAfter) query = query.gt('updated_at', updatedAfter);
      return query;
    });
    return rows.map(mapSalaryAdvanceFromDb);
  },

  async upsertSalaryAdvance(adv: StaffSalaryAdvance): Promise<boolean> {
    const trace = buildTraceEnvelope({
      accountId: adv.accountId,
      businessId: adv.businessId,
      branchId: adv.branchId,
      staffId: adv.staffId,
    });
    const payload = {
      id: toValidUuid(adv.id),
      ...trace,
      staff_name: adv.staffName,
      amount_dzd: adv.amountDzd,
      date_issued: adv.dateIssued,
      payment_method: adv.paymentMethod,
      reason: adv.reason || null,
      voucher_number: adv.voucherNumber,
      status: adv.status,
      deducted_in_period: adv.deductedInPeriod || null,
    };
    const res = await syncCoordinator.mutateOrQueueUpsert('staff_salary_advances', payload, {
      expectedVersion: adv.version,
      entityType: 'StaffSalaryAdvance',
      entityLabel: `${adv.staffName} (${adv.voucherNumber})`,
      localData: payload,
    });
    return res.success;
  },

  async waiveSalaryAdvance(advance: StaffSalaryAdvance): Promise<boolean> {
    const res = await syncCoordinator.mutateOrQueueUpdate(
      'staff_salary_advances',
      advance.id,
      { status: 'waived' },
      {
        expectedVersion: advance.version,
        entityType: 'StaffSalaryAdvance',
        entityLabel: `${advance.staffName} (${advance.voucherNumber})`,
        localData: { ...advance, status: 'waived' },
      }
    );
    return res.success;
  },

  async fetchPayrollRuns(branchId: string, updatedAfter?: string | null): Promise<StaffPayrollRunRecord[]> {
    const client = getSupabaseClient();
    if (!client) return [];

    const rows = await fetchAllPages<any>((from, to) => {
      let query = (client as any)
        .from('staff_payroll_runs')
        .select(
          'id, account_id, business_id, branch_id, category, period_month, period_year, title, status, run_type, adjustment_seq, rate_set_id, rate_basis, rate_snapshot, total_gross_cotisable, total_cnas_salarial, total_cnas_patronal, total_irg, total_net, slips_count, approved_at, approved_by, version, created_at'
        )
        .eq('branch_id', toValidUuid(branchId))
        .is('deleted_at', null)
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .range(from, to);

      if (updatedAfter) query = query.gt('updated_at', updatedAfter);
      return query;
    });
    return rows.map(mapPayrollRunFromDb);
  },

  async upsertPayrollRun(
    run: StaffPayrollRunRecord,
    category = 'membership_session',
    actorStaffId?: string | null
  ): Promise<boolean> {
    const trace = buildTraceEnvelope({
      accountId: run.accountId,
      businessId: run.businessId,
      branchId: run.branchId,
      staffId: actorStaffId ?? run.approvedBy ?? null,
    });
    const validRateSetId = run.rateSetId && isUuid(run.rateSetId) ? run.rateSetId : null;
    const payload = {
      id: toValidUuid(run.id),
      ...trace,
      category: run.category || category,
      period_month: run.periodMonth,
      period_year: run.periodYear,
      title: run.title,
      status: run.status,
      run_type: run.runType || 'regular',
      adjustment_seq: run.adjustmentSeq ?? 0,
      rate_set_id: validRateSetId,
      rate_basis: run.rateBasis || (validRateSetId ? 'versioned' : 'legacy'),
      rate_snapshot: run.rateSnapshot ?? null,
      total_gross_cotisable: run.totalGrossCotisable,
      total_cnas_salarial: run.totalCnasSalarial,
      total_cnas_patronal: run.totalCnasPatronal,
      total_irg: run.totalIrg,
      total_net: run.totalNet,
      slips_count: run.slipsCount,
      approved_at: run.approvedAt || null,
      approved_by: run.approvedBy && isUuid(run.approvedBy) ? run.approvedBy : null,
    };
    const res = await syncCoordinator.mutateOrQueueUpsert('staff_payroll_runs', payload, {
      expectedVersion: run.version,
      entityType: 'StaffPayrollRun',
      entityLabel: run.title,
      localData: payload,
    });
    return res.success;
  },

  async fetchPayrollSlips(branchId: string, updatedAfter?: string | null): Promise<StaffPayrollSlipRecord[]> {
    const client = getSupabaseClient();
    if (!client) return [];

    const rows = await fetchAllPages<any>((from, to) => {
      let query = (client as any)
        .from('staff_payroll_slips')
        .select(
          'id, payroll_run_id, staff_id, matricule, staff_full_name, role, period_month, period_year, period_label, base_salary, actual_base_salary, worked_days, standard_days, coaching_commission, primes_cotisables, salaire_brut_cotisable, cnas_salarial, cnas_patronal, salaire_brut_imposable, irg_tax, primes_non_imposables, acomptes_deduits, autres_retenues, net_a_payer, payment_method, ccp_number, ccp_key, bank_rib, nss, is_paid, paid_date, receipt_number, rate_set_id, rate_basis, rate_snapshot, version'
        )
        .eq('branch_id', toValidUuid(branchId))
        .is('deleted_at', null)
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .range(from, to);

      if (updatedAfter) query = query.gt('updated_at', updatedAfter);
      return query;
    });
    return rows.map(mapPayrollSlipFromDb);
  },

  async upsertPayrollSlip(
    slip: StaffPayrollSlipRecord,
    ctx: { accountId: string; businessId: string; branchId: string }
  ): Promise<boolean> {
    const trace = buildTraceEnvelope({
      accountId: ctx.accountId,
      businessId: ctx.businessId,
      branchId: ctx.branchId,
      staffId: slip.staffId,
    });
    const validRateSetId = slip.rateSetId && isUuid(slip.rateSetId) ? slip.rateSetId : null;
    const payload = {
      id: toValidUuid(slip.id),
      ...trace,
      payroll_run_id: toValidUuid(slip.payrollRunId),
      matricule: slip.matricule,
      staff_full_name: slip.staffFullName,
      role: slip.role,
      period_month: slip.periodMonth,
      period_year: slip.periodYear,
      period_label: slip.periodLabel,
      base_salary: slip.baseSalary,
      actual_base_salary: slip.actualBaseSalary,
      worked_days: slip.workedDays,
      standard_days: slip.standardDays,
      coaching_commission: slip.coachingCommission,
      primes_cotisables: slip.primesCotisables,
      salaire_brut_cotisable: slip.salaireBrutCotisable,
      cnas_salarial: slip.cnasSalarial,
      cnas_patronal: slip.cnasPatronal,
      salaire_brut_imposable: slip.salaireBrutImposable,
      irg_tax: slip.irgTax,
      primes_non_imposables: slip.primesNonImposables,
      acomptes_deduits: slip.acomptesDeduits,
      autres_retenues: slip.autresRetenues,
      net_a_payer: slip.netAPayer,
      payment_method: slip.paymentMethod,
      ccp_number: slip.ccpNumber || null,
      ccp_key: slip.ccpKey || null,
      bank_rib: slip.bankRib || null,
      nss: slip.nss || null,
      is_paid: slip.isPaid,
      paid_date: slip.paidDate || null,
      receipt_number: slip.receiptNumber,
      rate_set_id: validRateSetId,
      rate_basis: slip.rateBasis || (validRateSetId ? 'versioned' : 'legacy'),
      rate_snapshot: slip.rateSnapshot ?? null,
    };
    const res = await syncCoordinator.mutateOrQueueUpsert('staff_payroll_slips', payload, {
      expectedVersion: slip.version,
      entityType: 'StaffPayrollSlip',
      entityLabel: `${slip.staffFullName} (${slip.periodLabel})`,
      localData: payload,
    });
    return res.success;
  },

  async markPayrollSlipPaid(slip: StaffPayrollSlipRecord, paidDate: string): Promise<boolean> {
    const res = await syncCoordinator.mutateOrQueueUpdate(
      'staff_payroll_slips',
      slip.id,
      { is_paid: true, paid_date: paidDate },
      {
        expectedVersion: slip.version,
        entityType: 'StaffPayrollSlip',
        entityLabel: `${slip.staffFullName} (${slip.periodLabel})`,
        localData: { ...slip, isPaid: true, paidDate },
      }
    );
    return res.success;
  },

  async approvePayrollRun(
    runId: string,
    opts: {
      markPaid?: boolean;
      advanceIds?: string[];
      waiveAdvanceIds?: string[];
      expectedVersion?: number;
      title?: string;
    } = {}
  ) {
    const validRunId = toValidUuid(runId);
    return syncCoordinator.rpcOrQueue<{
      success: boolean;
      runId?: string;
      status?: string;
      alreadyApproved?: boolean;
      approvedAt?: string;
      approvedBy?: string;
      deductedAdvanceIds?: string[];
      waivedAdvanceIds?: string[];
      error?: string;
    }>(
      'approve_payroll_run',
      {
        p_run_id: validRunId,
        p_mark_paid: Boolean(opts.markPaid),
        p_advance_ids: opts.advanceIds ? opts.advanceIds.map((id) => toValidUuid(id)) : null,
        p_waive_advance_ids: opts.waiveAdvanceIds ? opts.waiveAdvanceIds.map((id) => toValidUuid(id)) : null,
      },
      {
        table: 'staff_payroll_runs',
        recordId: validRunId,
        expectedVersion: opts.expectedVersion,
        entityType: 'StaffPayrollRun',
        entityLabel: opts.title || `Payroll Run ${validRunId}`,
      }
    );
  },

  async insertOnlyBackfillPayroll(params: {
    ctx: { accountId: string; businessId: string; branchId: string; staffId?: string | null; category?: string };
    attendanceLogs: StaffAttendanceLogRecord[];
    salaryAdvances: StaffSalaryAdvance[];
    payrollRuns: StaffPayrollRunRecord[];
    payrollSlips: StaffPayrollSlipRecord[];
  }): Promise<{
    attendanceInserted: number;
    advancesInserted: number;
    runsInserted: number;
    slipsInserted: number;
    skippedCollisions: Array<{ runId: string; reason: string }>;
    errors: string[];
  }> {
    const client = getSupabaseClient();
    if (!client) {
      throw new Error('SUPABASE_UNCONFIGURED');
    }

    const result = {
      attendanceInserted: 0,
      advancesInserted: 0,
      runsInserted: 0,
      slipsInserted: 0,
      skippedCollisions: [] as Array<{ runId: string; reason: string }>,
      errors: [] as string[],
    };

    const { ctx } = params;
    const insertedRunIds = new Set<string>();

    if (params.attendanceLogs.length > 0) {
      const rows = params.attendanceLogs.map((entry) => {
        const trace = buildTraceEnvelope({
          accountId: entry.accountId || ctx.accountId,
          businessId: entry.businessId || ctx.businessId,
          branchId: entry.branchId || ctx.branchId,
          staffId: entry.staffId,
        });
        return {
          id: toValidUuid(entry.id),
          ...trace,
          staff_name: entry.staffName,
          staff_role: entry.staffRole || 'Staff',
          log_timestamp: entry.timestamp,
          log_date: entry.date,
          type: entry.type,
          method: entry.method,
          source: entry.source || entry.method || 'kiosk',
          entered_by: entry.enteredBy && isUuid(entry.enteredBy) ? entry.enteredBy : null,
          entered_by_name: entry.enteredByName || null,
          terminal_id: entry.terminalId || null,
          notes: entry.notes || null,
        };
      });
      const attQuery = (client as any)
        .from('staff_attendance_logs')
        .upsert(rows, { onConflict: 'id', ignoreDuplicates: true });
      const { data: attData, error } = await (
        typeof attQuery?.select === 'function' ? attQuery.select('id') : attQuery
      );
      if (error) {
        result.errors.push(`attendance: ${error.message}`);
      } else {
        result.attendanceInserted = Array.isArray(attData) ? attData.length : rows.length;
      }
    }

    if (params.salaryAdvances.length > 0) {
      const rows = params.salaryAdvances.map((adv) => {
        const trace = buildTraceEnvelope({
          accountId: adv.accountId || ctx.accountId,
          businessId: adv.businessId || ctx.businessId,
          branchId: adv.branchId || ctx.branchId,
          staffId: adv.staffId,
        });
        return {
          id: toValidUuid(adv.id),
          ...trace,
          staff_name: adv.staffName,
          amount_dzd: adv.amountDzd,
          date_issued: adv.dateIssued,
          payment_method: adv.paymentMethod,
          reason: adv.reason || null,
          voucher_number: adv.voucherNumber,
          status: adv.status,
          deducted_in_period: adv.deductedInPeriod || null,
        };
      });
      const advQuery = (client as any)
        .from('staff_salary_advances')
        .upsert(rows, { onConflict: 'id', ignoreDuplicates: true });
      const { data: advData, error } = await (
        typeof advQuery?.select === 'function' ? advQuery.select('id') : advQuery
      );
      if (error) {
        result.errors.push(`advances: ${error.message}`);
      } else {
        result.advancesInserted = Array.isArray(advData) ? advData.length : rows.length;
      }
    }

    for (const run of params.payrollRuns) {
      const trace = buildTraceEnvelope({
        accountId: run.accountId || ctx.accountId,
        businessId: run.businessId || ctx.businessId,
        branchId: run.branchId || ctx.branchId,
        staffId: ctx.staffId ?? run.approvedBy ?? null,
      });
      const mappedRunId = toValidUuid(run.id);
      const payload = {
        id: mappedRunId,
        ...trace,
        category: run.category || ctx.category || 'membership_session',
        period_month: run.periodMonth,
        period_year: run.periodYear,
        title: run.title,
        status: run.status,
        run_type: run.runType || 'regular',
        adjustment_seq: run.adjustmentSeq ?? 0,
        rate_set_id: null,
        rate_basis: 'legacy',
        rate_snapshot: run.rateSnapshot ?? null,
        total_gross_cotisable: run.totalGrossCotisable,
        total_cnas_salarial: run.totalCnasSalarial,
        total_cnas_patronal: run.totalCnasPatronal,
        total_irg: run.totalIrg,
        total_net: run.totalNet,
        slips_count: run.slipsCount,
        approved_at: run.approvedAt || null,
        approved_by: run.approvedBy && isUuid(run.approvedBy) ? run.approvedBy : null,
      };
      const runQuery = (client as any)
        .from('staff_payroll_runs')
        .upsert(payload, { onConflict: 'id', ignoreDuplicates: true });
      const { data: runData, error } = await (
        typeof runQuery?.select === 'function' ? runQuery.select('id') : runQuery
      );
      if (error) {
        if (error.code === '23505') {
          result.skippedCollisions.push({
            runId: run.id,
            reason: `Period collision (${run.periodMonth}/${run.periodYear} ${payload.run_type}#${payload.adjustment_seq})`,
          });
        } else {
          result.errors.push(`run ${run.id}: ${error.message}`);
        }
      } else if (!Array.isArray(runData) || runData.length > 0) {
        insertedRunIds.add(mappedRunId);
        result.runsInserted += 1;
      }
    }

    const skippedRunIdSet = new Set(result.skippedCollisions.map((c) => toValidUuid(c.runId)));
    const eligibleSlips = params.payrollSlips.filter(
      (slip) => !skippedRunIdSet.has(toValidUuid(slip.payrollRunId))
    );

    if (eligibleSlips.length > 0) {
      const slipRows = eligibleSlips.map((slip) => {
        const trace = buildTraceEnvelope({
          accountId: ctx.accountId,
          businessId: ctx.businessId,
          branchId: ctx.branchId,
          staffId: slip.staffId,
        });
        return {
          id: toValidUuid(slip.id),
          ...trace,
          payroll_run_id: toValidUuid(slip.payrollRunId),
          matricule: slip.matricule,
          staff_full_name: slip.staffFullName,
          role: slip.role,
          period_month: slip.periodMonth,
          period_year: slip.periodYear,
          period_label: slip.periodLabel,
          base_salary: slip.baseSalary,
          actual_base_salary: slip.actualBaseSalary,
          worked_days: slip.workedDays,
          standard_days: slip.standardDays,
          coaching_commission: slip.coachingCommission ?? 0,
          primes_cotisables: slip.primesCotisables,
          salaire_brut_cotisable: slip.salaireBrutCotisable,
          cnas_salarial: slip.cnasSalarial,
          cnas_patronal: slip.cnasPatronal,
          salaire_brut_imposable: slip.salaireBrutImposable,
          irg_tax: slip.irgTax,
          primes_non_imposables: slip.primesNonImposables,
          acomptes_deduits: slip.acomptesDeduits,
          autres_retenues: slip.autresRetenues,
          net_a_payer: slip.netAPayer,
          payment_method: slip.paymentMethod,
          ccp_number: slip.ccpNumber || null,
          ccp_key: slip.ccpKey || null,
          bank_rib: slip.bankRib || null,
          nss: slip.nss || null,
          is_paid: slip.isPaid,
          paid_date: slip.paidDate || null,
          receipt_number: slip.receiptNumber,
          rate_set_id: null,
          rate_basis: 'legacy',
          rate_snapshot: slip.rateSnapshot ?? null,
        };
      });

      const slipQuery = (client as any)
        .from('staff_payroll_slips')
        .upsert(slipRows, { onConflict: 'id', ignoreDuplicates: true });
      const { data: slipData, error } = await (
        typeof slipQuery?.select === 'function' ? slipQuery.select('id') : slipQuery
      );
      if (error) {
        result.errors.push(`slips: ${error.message}`);
      } else {
        result.slipsInserted = Array.isArray(slipData) ? slipData.length : slipRows.length;
      }
    }

    return result;
  },
};
