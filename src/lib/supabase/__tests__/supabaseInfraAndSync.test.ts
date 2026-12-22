import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as clientModule from '../client';
import { toValidUuid, isUuid } from '../client';
import { syncCoordinator, subscribeConcurrencyConflicts, subscribeConcurrencyResolutions, emitConcurrencyResolution, CATEGORY_TABLE_MAP, CORE_SYNC_TABLES, buildTraceEnvelope, runWithConcurrency } from '../syncCoordinator';
import type { ConcurrencyConflictEvent, ConcurrencyResolutionEvent } from '../syncCoordinator';
import { clearOfflineQueue, enqueueMutation, flushOfflineQueue, getOfflineQueueCount, clearQuarantinedMutations, computeBackoffMs, dismissQuarantinedMutation, exportOfflineQueueSnapshot, getOfflineQueueStatus, getQuarantinedMutations, MAX_QUEUE_SIZE, MAX_RETRY_ATTEMPTS, OfflineQueueCapacityError, QUARANTINE_STORAGE_KEY, QUEUE_STORAGE_KEY, registerQueueAlertListener, retryQuarantinedMutation, sortQueueForReplay, WARN_QUEUE_SIZE, getQueuedMutations, subscribeOfflineQueueChanges } from '../offlineQueue';
import { tenantService } from '../services/tenantService';
import { memberService } from '../services/memberService';
import { posService } from '../services/posService';
import { tradingService } from '../services/tradingService';
import { contractorService } from '../services/contractorService';
import { agricultureService } from '../services/agricultureService';
import { realEstateService } from '../services/realEstateService';
import { medicalService } from '../services/medicalService';
import { manufacturingService } from '../services/manufacturingService';
import { projectMilestoneService } from '../services/projectMilestoneService';
import { logisticsService } from '../services/logisticsService';
import { mapDeviceFromDb } from '../mappers';
import { atriumActions, applyResolvedRowToSlice, validateBackupSnapshot } from '../../../services/store';
import { clearVolatileCachePreservingQueue } from '../../../components/common/ErrorBoundary';
import { fetchAllPages, fetchBoundedSlice } from '../pagination';
import { auditService } from '../services/auditService';
import { getLocalCodeBaselineStatutoryRate, getLocalFallbackWilayasRef, getMissingStatutoryParameters, selectEffectiveStatutoryRate } from '../services/referenceDataService';
import type { StatutoryRateSet } from '../services/referenceDataService';
import { clearCachedDeviceBlocks, seedLocalDeviceBlock, sequenceService, subscribeDeviceBlockChanges } from '../services/sequenceService';
import { PHASE2_5_TABLES, setPhase2_5EnabledForTests } from '../../../config/featureFlags';
import type { BusinessCategory } from '../../../types/index';
import { TAB_SYNC_CHANNEL_NAME, getCurrentTabId, publishTabSyncEvent, resetTabSyncBridgeForTests, subscribeTabSyncEvents, withLeaderLock } from '../tabLeader';
import type { TabSyncEvent } from '../tabLeader';
import { ActorContextMissingError, requireActorStaffId, requireTenantAccountId, requireTenantContext, TenantContextMissingError } from '../tenantContext';

// --- Source: auditService.test.ts ---
describe("auditService.test.ts", () => {
function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(k: string) {
      return map.get(k) ?? null;
    },
    key(idx: number) {
      return Array.from(map.keys())[idx] ?? null;
    },
    removeItem(k: string) {
      map.delete(k);
    },
    setItem(k: string, v: string) {
      map.set(k, v);
    },
  };
}

describe('auditService.logAccessDeniedEvent (server-side RPC & offline queue)', () => {
  beforeEach(() => {
    vi.resetModules();
    const storage = createMemoryStorage();
    vi.stubGlobal('localStorage', storage);
    vi.stubGlobal('window', { localStorage: storage });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('writes remotely via log_access_denied_event RPC without client-forged actor_auth_id or non-UUID record_id', async () => {
    const rpcMock = vi.fn().mockResolvedValue({ data: { status: 'INSERTED' }, error: null });
    vi.doMock('../client', () => ({
      getSupabaseClient: () => ({ rpc: rpcMock }),
      isSupabaseConfigured: () => true,
      toValidUuid: (v: string) => v,
    }));

    const { auditService } = await import('../services/auditService');
    const res = await auditService.logAccessDeniedEvent({
      accountId: '00000000-0000-4000-8000-000000000001',
      businessId: '00000000-0000-4000-8000-000000000002',
      branchId: '00000000-0000-4000-8000-000000000003',
      actorStaffId: 'forged_staff',
      attemptedScreen: 'settings',
      category: 'pos_inventory',
      effectiveRole: 'Staff',
      rawRole: 'Cashier',
      reason: 'ROUTE_GUARD_DENIED',
      occurredAt: '2026-11-24T12:00:00.000Z',
    });

    expect(res).toEqual({ ok: true, persistedRemote: true, queued: false });
    expect(rpcMock).toHaveBeenCalledTimes(1);
    const [fnName, args] = rpcMock.mock.calls[0];
    expect(fnName).toBe('log_access_denied_event');
    expect(args).not.toHaveProperty('actor_auth_id');
    expect(args).not.toHaveProperty('p_actor_auth_id');
    expect(args).not.toHaveProperty('actor_staff_id');
    expect(args).not.toHaveProperty('record_id');
    expect(args.p_attempted_screen).toBe('settings');
  });

  it('queues RPC into offlineQueue when offline and replays it via flushOfflineQueue', async () => {
    const rpcMock = vi.fn().mockResolvedValue({ data: { status: 'INSERTED' }, error: null });
    vi.doMock('../client', () => ({
      getSupabaseClient: () => ({ rpc: rpcMock }),
      isSupabaseConfigured: () => true,
      toValidUuid: (v: string) => v,
    }));
    vi.stubGlobal('navigator', { onLine: false });

    const { auditService } = await import('../services/auditService');
    const { getQueuedMutations, flushOfflineQueue } = await import('../offlineQueue');

    const res = await auditService.logAccessDeniedEvent({
      attemptedScreen: 'finance',
      category: 'logistics_delivery',
      effectiveRole: 'dispatcher',
      rawRole: 'dispatcher',
      reason: 'ROUTE_GUARD_DENIED',
      occurredAt: '2026-11-24T12:05:00.000Z',
    });

    expect(res).toEqual({ ok: true, persistedRemote: false, queued: true });
    expect(rpcMock).not.toHaveBeenCalled();

    const queue = getQueuedMutations();
    expect(queue.length).toBe(1);
    expect(queue[0].kind).toBe('rpc');
    expect(queue[0].fn).toBe('log_access_denied_event');
    expect(queue[0].table).toBe('immutable_audit_logs');

    // Back online -> flushOfflineQueue replays the RPC
    vi.stubGlobal('navigator', { onLine: true });
    const flushed = await flushOfflineQueue({ ignoreBackoff: true });
    expect(flushed.succeeded).toBe(1);
    expect(rpcMock).toHaveBeenCalledWith(
      'log_access_denied_event',
      expect.objectContaining({ p_attempted_screen: 'finance' })
    );
  });

  it('handles non-retryable RLS/signature errors without queueing and returns safely when queue is full', async () => {
    const rpcMock = vi
      .fn()
      .mockResolvedValueOnce({ data: null, error: { code: '42501', message: 'insufficient_privilege' } })
      .mockResolvedValueOnce({ data: null, error: { code: '57014', message: 'timeout' } });

    vi.doMock('../client', () => ({
      getSupabaseClient: () => ({ rpc: rpcMock }),
      isSupabaseConfigured: () => true,
      toValidUuid: (v: string) => v,
    }));

    const { auditService } = await import('../services/auditService');
    const { getQueuedMutations, QUEUE_STORAGE_KEY, MAX_QUEUE_SIZE } = await import('../offlineQueue');

    const nonRetryable = await auditService.logAccessDeniedEvent({
      attemptedScreen: 'staff',
      category: 'pos_inventory',
      effectiveRole: 'Staff',
      occurredAt: '2026-11-24T12:10:00.000Z',
    });
    expect(nonRetryable).toEqual({ ok: false, persistedRemote: false, queued: false });
    expect(getQueuedMutations().length).toBe(0);

    // Fill queue to MAX_QUEUE_SIZE to verify OfflineQueueCapacityError does not crash
    const fullItems = Array.from({ length: MAX_QUEUE_SIZE }, (_, idx) => ({
      id: `q_${idx}`,
      kind: 'rpc',
      fn: 'noop',
      enqueuedAt: '2026-11-24T12:00:00.000Z',
      attempts: 0,
    }));
    localStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(fullItems));

    const capRes = await auditService.logAccessDeniedEvent({
      attemptedScreen: 'staff',
      category: 'pos_inventory',
      effectiveRole: 'Staff',
      occurredAt: '2026-11-24T12:11:00.000Z',
    });
    expect(capRes).toEqual({ ok: false, persistedRemote: false, queued: false });
  });
});
});
// --- Source: concurrencyAndBatch.test.ts ---
describe("concurrencyAndBatch.test.ts", () => {
function createMockSupabaseForConflicts(opts: {
  upsertError?: any;
  updateRows?: any[];
  serverRow?: Record<string, any> | null;
}) {
  const fromMock = vi.fn((_table: string) => ({
    upsert: vi.fn(() => ({
      select: vi.fn(() => ({
        maybeSingle: vi.fn().mockResolvedValue({
          data: opts.upsertError ? null : { id: 'rec_1', version: 2 },
          error: opts.upsertError || null,
        }),
      })),
    })),
    update: vi.fn(() => {
      const updateChain: any = {
        eq: vi.fn(() => updateChain),
        select: vi.fn().mockResolvedValue({
          data: opts.updateRows ?? [],
          error: null,
        }),
      };
      return updateChain;
    }),
    select: vi.fn(() => {
      const selectChain: any = {
        eq: vi.fn(() => selectChain),
        maybeSingle: vi.fn().mockResolvedValue({
          data: opts.serverRow ?? null,
          error: null,
        }),
      };
      return selectChain;
    }),
  }));

  return {
    from: fromMock,
    rpc: vi.fn().mockResolvedValue({ data: { success: true }, error: null }),
  };
}

describe('Optimistic Concurrency, Atomic Batch RPCs & Backup Validation', () => {
  beforeEach(() => {
    clearOfflineQueue();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    clearOfflineQueue();
  });

  it('emits ConcurrencyConflictEvent on 40001 upsert error without enqueuing into offlineQueue', async () => {
    const serverSnapshot = {
      id: clientModule.toValidUuid('member_conflict_1'),
      full_name: 'Karim Server',
      version: 5,
    };
    const mockClient = createMockSupabaseForConflicts({
      upsertError: { code: '40001', message: 'CONFLICT_STALE_VERSION: expected version 3, current version 5' },
      serverRow: serverSnapshot,
    });

    vi.spyOn(clientModule, 'isSupabaseConfigured').mockReturnValue(true);
    vi.spyOn(clientModule, 'getSupabaseClient').mockReturnValue(mockClient as any);

    const events: ConcurrencyConflictEvent[] = [];
    const unsubscribe = subscribeConcurrencyConflicts((ev) => events.push(ev));

    const res = await syncCoordinator.mutateOrQueueUpsert(
      'gym_members',
      {
        id: serverSnapshot.id,
        full_name: 'Karim Local',
        version: 3,
      },
      {
        expectedVersion: 3,
        entityType: 'Member',
        entityLabel: 'Karim Local',
      }
    );

    unsubscribe();

    expect(res.success).toBe(false);
    expect(res.queued).toBe(false);
    expect(res.conflict).toBe(true);
    expect(getOfflineQueueCount()).toBe(0);
    expect(events).toHaveLength(1);
    expect(events[0].table).toBe('gym_members');
    expect(events[0].expectedVersion).toBe(3);
    expect(events[0].serverVersion).toBe(5);
    expect(events[0].serverData?.full_name).toBe('Karim Server');
  });

  it('emits ConcurrencyConflictEvent when mutateOrQueueUpdate matches 0 rows due to stale version', async () => {
    const targetUuid = clientModule.toValidUuid('prod_conflict_2');
    const mockClient = createMockSupabaseForConflicts({
      updateRows: [],
      serverRow: { id: targetUuid, name: 'Server Name', price: 2400, version: 4 },
    });

    vi.spyOn(clientModule, 'isSupabaseConfigured').mockReturnValue(true);
    vi.spyOn(clientModule, 'getSupabaseClient').mockReturnValue(mockClient as any);

    const events: ConcurrencyConflictEvent[] = [];
    const unsubscribe = subscribeConcurrencyConflicts((ev) => events.push(ev));

    const res = await syncCoordinator.mutateOrQueueUpdate(
      'pos_products',
      'prod_conflict_2',
      { price: 2100 },
      { expectedVersion: 2, entityType: 'Product', entityLabel: 'Espresso Blend' }
    );

    unsubscribe();

    expect(res.success).toBe(false);
    expect(res.queued).toBe(false);
    expect(res.conflict).toBe(true);
    expect(getOfflineQueueCount()).toBe(0);
    expect(events).toHaveLength(1);
    expect(events[0].expectedVersion).toBe(2);
    expect(events[0].serverVersion).toBe(4);
  });

  it('forwards offline queue replay conflicts into subscribeConcurrencyConflicts and removes the conflicting mutation', async () => {
    const targetUuid = clientModule.toValidUuid('client_offline_1');
    enqueueMutation({
      kind: 'update',
      table: 'salon_clients',
      recordId: targetUuid,
      payload: { notes: 'Offline edit' },
      expectedVersion: 1,
      versionColumn: 'version',
      entityType: 'Client',
      entityLabel: 'Nadia',
    });
    expect(getOfflineQueueCount()).toBe(1);

    const mockClient = createMockSupabaseForConflicts({
      updateRows: [],
      serverRow: { id: targetUuid, notes: 'Newer server edit', version: 3 },
    });
    vi.spyOn(clientModule, 'isSupabaseConfigured').mockReturnValue(true);
    vi.spyOn(clientModule, 'getSupabaseClient').mockReturnValue(mockClient as any);

    const events: ConcurrencyConflictEvent[] = [];
    const unsubscribe = subscribeConcurrencyConflicts((ev) => events.push(ev));

    const flush = await flushOfflineQueue();
    unsubscribe();

    expect(flush).toEqual({ processed: 1, succeeded: 0, failed: 0, conflicts: 1 });
    expect(getOfflineQueueCount()).toBe(0);
    expect(events).toHaveLength(1);
    expect(events[0].table).toBe('salon_clients');
    expect(events[0].serverVersion).toBe(3);
  });

  it('executes single atomic RPC calls for manufacturing BOM, PM CCP batch slips, and logistics tariffs', async () => {
    const rpcSpy = vi.fn().mockResolvedValue({ data: { success: true }, error: null });
    const fromSpy = vi.fn();

    vi.spyOn(clientModule, 'isSupabaseConfigured').mockReturnValue(true);
    vi.spyOn(clientModule, 'getSupabaseClient').mockReturnValue({
      rpc: rpcSpy,
      from: fromSpy,
    } as any);

    // 1. Manufacturing BOM atomic upsert
    const bomOk = await manufacturingService.upsertBom({
      id: 'bom_1',
      accountId: 'acc_01',
      businessId: 'biz_mfg',
      branchId: 'branch_mfg',
      staffId: 'staff_01',
      bomCode: 'BOM-001',
      finishedProductId: 'prod_1',
      finishedProductName: 'Biscuit Box',
      finishedProductSku: 'SKU-01',
      unit: 'box',
      batchYield: 100,
      estimatedCostDzd: 12000,
      standardLaborHours: 2,
      version: 1,
      rowVersion: 2,
      archetype: 'Discrete',
      components: [
        {
          id: 'c1',
          rawProductId: 'raw_1',
          rawProductName: 'Flour',
          quantity: 10,
          unit: 'kg',
          unitCostDzd: 120,
          scrapAllowancePercent: 2,
        },
        {
          id: 'c2',
          rawProductId: 'raw_2',
          rawProductName: 'Sugar',
          quantity: 5,
          unit: 'kg',
          unitCostDzd: 150,
          scrapAllowancePercent: 1,
        },
      ],
      routingSteps: [],
      totalMaterialCostDzd: 1950,
      totalLaborCostDzd: 1000,
      totalLaborMachineCostDzd: 1200,
      suggestedSalePriceDzd: 18000,
      targetMarginPercent: 30,
      status: 'Active',
      isActive: true,
      createdAt: '2026-11-19T00:00:00Z',
    });
    expect(bomOk).toBe(true);

    // 2. Project Milestone CCP batch slips atomic generation
    const talentsMap = new Map([
      [
        'tal_1',
        {
          id: 'tal_1',
          fullName: 'Yacine Benali',
          ccpNumber: '0023456789',
          ccpKey: '42',
          wilayaName: 'Alger',
        } as any,
      ],
      [
        'tal_2',
        {
          id: 'tal_2',
          fullName: 'Meriem Khelifi',
          ccpNumber: '0098765432',
          ccpKey: '11',
          wilayaName: 'Oran',
        } as any,
      ],
    ]);
    const slips = await projectMilestoneService.generateCcpBatchSlips(
      {
        id: 'batch_1',
        tenantId: 'acc_01',
        facilityId: 'branch_pm',
        projectId: 'proj_1',
        projectTitle: 'Activation Alger',
        missionId: 'miss_1',
        missionCode: 'MIS-01',
        batchNumber: 'B-001',
        totalBeneficiaries: 2,
        totalAmountDzd: 9000,
        status: 'draft',
        createdAt: '2026-11-19T00:00:00Z',
      } as any,
      [
        { id: 'att_1', talentId: 'tal_1', status: 'present', grossPayableDzd: 4500 } as any,
        { id: 'att_2', talentId: 'tal_2', status: 'present', grossPayableDzd: 4500 } as any,
      ],
      talentsMap
    );
    expect(slips).toHaveLength(2);

    // 3. Logistics wilaya tariff matrix batch upsert
    const tariffsOk = await logisticsService.upsertWilayaTariffs(
      {
        zone_1_algiers: {
          zone: 'zone_1_algiers',
          label: 'Alger',
          wilayas: ['16 - Alger'],
          baseWeightKg: 5,
          homeBasePriceDzd: 450,
          stopDeskBasePriceDzd: 250,
          overweightPerKgDzd: 50,
          fragileHandlingSurchargeDzd: 100,
          insuranceRatePercent: 1,
        },
        zone_2_north: {
          zone: 'zone_2_north',
          label: 'Nord',
          wilayas: ['31 - Oran'],
          baseWeightKg: 5,
          homeBasePriceDzd: 650,
          stopDeskBasePriceDzd: 400,
          overweightPerKgDzd: 60,
          fragileHandlingSurchargeDzd: 150,
          insuranceRatePercent: 1,
        },
      } as any,
      { accountId: 'acc_01', businessId: 'biz_log', branchId: 'branch_log' }
    );
    expect(tariffsOk).toBe(true);

    expect(fromSpy).not.toHaveBeenCalled();
    expect(rpcSpy.mock.calls.map((c) => c[0])).toEqual([
      'mfg_upsert_bom_atomic',
      'pm_generate_ccp_batch_slips_atomic',
      'logistics_upsert_wilaya_tariffs_batch',
    ]);
  });

  it('validates JSON backup snapshots with schema diagnostics, totalRecords, warnings, and deterministic checksum', () => {
    const validPayload = JSON.stringify({
      storageVersion: 2,
      exportedAt: '2026-11-19T09:30:00.000Z',
      account: { id: 'acc_01', ownerName: 'Tamer' },
      businesses: [{ id: 'biz_1', name: 'Atrium Flagship' }],
      branches: [{ id: 'br_1', name: 'Main Branch' }],
      members: [{ id: 'm1' }, { id: 'm2' }],
      products: [{ id: 'p1' }],
    });

    const ok = validateBackupSnapshot(validPayload);
    expect(ok.valid).toBe(true);
    expect(ok.totalRecords).toBe(5);
    expect(ok.primaryBusiness).toBe('Atrium Flagship');
    expect(ok.checksum).toMatch(/^fnv1a-[0-9a-f]{8}$/);
    expect(ok.errors).toHaveLength(0);

    const oldSchema = validateBackupSnapshot({
      storageVersion: 1,
      account: { id: 'acc_01' },
      businesses: [],
      branches: [],
    });
    expect(oldSchema.valid).toBe(true);
    expect(oldSchema.warnings.length).toBeGreaterThanOrEqual(2);

    const invalidJson = validateBackupSnapshot('{broken-json');
    expect(invalidJson.valid).toBe(false);
    expect(invalidJson.errors[0]).toContain('Invalid JSON');

    const missingKeys = validateBackupSnapshot(JSON.stringify({ hello: 'world' }));
    expect(missingKeys.valid).toBe(false);
    expect(missingKeys.errors.length).toBe(3);
  });

  it('filters out soft-deleted businesses and branches in tenantService queries', async () => {
    const isCallsByTable: Record<string, Array<[string, any]>> = {};

    const mockClient = {
      from: vi.fn((table: string) => {
        isCallsByTable[table] = isCallsByTable[table] || [];
        const chain: any = {
          select: vi.fn(() => chain),
          eq: vi.fn(() => chain),
          is: vi.fn((col: string, val: any) => {
            isCallsByTable[table].push([col, val]);
            return chain;
          }),
          order: vi.fn(() => chain),
          range: vi.fn().mockResolvedValue({ data: [], error: null }),
        };
        return chain;
      }),
    };

    vi.spyOn(clientModule, 'getSupabaseClient').mockReturnValue(mockClient as any);

    const accountUuid = '11111111-1111-4111-8111-111111111111';
    const businessUuid = '22222222-2222-4222-8222-222222222222';

    await tenantService.fetchBusinesses(accountUuid);
    await tenantService.fetchBranches(accountUuid, businessUuid);

    expect(isCallsByTable.businesses).toContainEqual(['deleted_at', null]);
    expect(isCallsByTable.branches).toContainEqual(['deleted_at', null]);
  });

  it('routes memberService.deleteScheduleEvent and Group B delete wrappers with canonical table and ID prefixes', async () => {
    const softDeleteSpy = vi
      .spyOn(syncCoordinator, 'softDeleteRow')
      .mockResolvedValue({ success: true, queued: false });

    expect(await memberService.deleteScheduleEvent('sched_1', 'staff_9')).toBe(true);
    expect(await contractorService.deleteCaisseExpense('caisse_7', 'staff_2')).toBe(true);
    expect(await agricultureService.deletePointage('day_3', 'staff_5')).toBe(true);
    expect(await medicalService.deleteAppointment('apt_4', 'staff_8')).toBe(true);

    expect(softDeleteSpy.mock.calls).toEqual([
      ['gym_schedule_events', 'sched_1', 'staff_9'],
      ['btp_materials', 'exp_caisse_7', 'staff_2'],
      ['agri_sales', 'ptg_day_3', 'staff_5'],
      ['medical_appointments', 'apt_4', 'staff_8'],
    ]);
  });

  it('forwards expectedVersion on secondary upserts and hydrates authoritative DB row.version on packed-meta fetches', async () => {
    const mutateSpy = vi
      .spyOn(syncCoordinator, 'mutateOrQueueUpsert')
      .mockResolvedValue({ success: true, queued: false, conflict: false });

    await manufacturingService.upsertSessionLog({
      id: 'log_1',
      accountId: 'acc_01',
      businessId: 'biz_mfg',
      branchId: 'branch_mfg',
      staffId: 'staff_01',
      orderId: 'ord_1',
      orderNumber: 'OF-101',
      workstationName: 'CNC-1',
      operationName: 'Cutting',
      operatorName: 'Amine',
      startTime: '2026-11-19T08:00:00Z',
      goodQuantity: 40,
      scrapQuantity: 1,
      pauseDurationSeconds: 120,
      version: 4,
    } as any);

    await realEstateService.upsertQuittance({
      id: 'q_1',
      accountId: 'acc_01',
      businessId: 'biz_re',
      branchId: 'branch_re',
      staffId: 'staff_01',
      leaseId: 'lease_1',
      periodMonth: 11,
      periodYear: 2026,
      paymentDate: '2026-11-05',
      totalCollectedDzd: 65000,
      version: 6,
    } as any);

    await medicalService.upsertPrescription(
      {
        id: 'rx_1',
        accountId: 'acc_01',
        businessId: 'biz_med',
        branchId: 'branch_med',
        staffId: 'staff_01',
        patientId: 'pat_1',
        patientName: 'Sami',
        prescriptionDate: '2026-11-19',
        items: [],
        qrCodeHash: 'qr_123',
        isSigned: true,
        version: 9,
      } as any,
      { accountId: 'acc_01', businessId: 'biz_med', branchId: 'branch_med', staffId: 'staff_01' }
    );

    expect(mutateSpy.mock.calls.map((c) => c[2]?.expectedVersion)).toEqual([4, 6, 9]);

    const mfgPayload = mutateSpy.mock.calls[0][1];
    const rePayload = mutateSpy.mock.calls[1][1];
    const medPayload = mutateSpy.mock.calls[2][1];

    const tableRows: Record<string, any[]> = {
      mfg_workstation_logs: [{ ...mfgPayload, version: 11 }],
      re_rent_schedules: [{ ...rePayload, version: 12 }],
      medical_consultations: [{ ...medPayload, version: 13 }],
    };

    const mockClient = {
      from: vi.fn((table: string) => {
        const chain: any = {
          select: vi.fn(() => chain),
          eq: vi.fn(() => chain),
          is: vi.fn(() => chain),
          ilike: vi.fn(() => chain),
          gt: vi.fn(() => chain),
          order: vi.fn(() => chain),
          range: vi.fn().mockResolvedValue({ data: tableRows[table] || [], error: null }),
        };
        return chain;
      }),
    };

    vi.spyOn(clientModule, 'getSupabaseClient').mockReturnValue(mockClient as any);

    const logs = await manufacturingService.fetchSessionLogs('branch_mfg');
    const quittances = await realEstateService.fetchQuittances('branch_re');
    const prescriptions = await medicalService.fetchPrescriptions('branch_med');

    expect(logs[0].version).toBe(11);
    expect(quittances[0].version).toBe(12);
    expect(prescriptions[0].version).toBe(13);
  });

  it('delivers concurrency resolution events to active subscribers and stops after unsubscribe', () => {
    const received: ConcurrencyResolutionEvent[] = [];
    const unsubscribe = subscribeConcurrencyResolutions((ev) => received.push(ev));

    const serverEvent: ConcurrencyResolutionEvent = {
      table: 'mfg_orders',
      recordId: 'ord_1',
      strategy: 'server',
      resolvedVersion: 2,
      resolvedRecord: null,
      resolvedAt: '2026-11-19T12:00:00Z',
    };
    const overwriteEvent: ConcurrencyResolutionEvent = {
      table: 're_leases',
      recordId: 'lease_2',
      strategy: 'overwrite',
      resolvedVersion: 3,
      resolvedRecord: null,
      resolvedAt: '2026-11-19T12:01:00Z',
    };

    emitConcurrencyResolution(serverEvent);
    unsubscribe();
    emitConcurrencyResolution(overwriteEvent);

    expect(received).toHaveLength(1);
    expect(received[0]).toEqual(serverEvent);
  });

  it('chains .eq("business_id") before .order().range() in tenantService.fetchBranches and hydrates Device/StockMovement/PM versions', async () => {
    const accountUuid = '11111111-1111-4111-8111-111111111111';
    const businessUuid = '22222222-2222-4222-8222-222222222222';
    const eqCalls: Array<[string, any]> = [];

    const tableRows: Record<string, any[]> = {
      branches: [
        {
          id: 'br_1',
          account_id: accountUuid,
          business_id: businessUuid,
          name: 'Hydra HQ',
          code: 'HYD-01',
          is_main_branch: true,
          is_active: true,
          version: 7,
          created_at: '2026-11-19T10:00:00Z',
        },
      ],
      pos_stock_movements: [
        {
          id: 'sm_1',
          account_id: accountUuid,
          branch_id: 'br_1',
          product_id: 'prod_1',
          product_name: 'Espresso',
          movement_type: 'refund',
          quantity: 2,
          previous_stock: 10,
          new_stock: 12,
          version: 8,
          created_at: '2026-11-19T10:05:00Z',
        },
        {
          id: 'sm_2',
          account_id: accountUuid,
          branch_id: 'br_1',
          product_id: 'prod_1',
          product_name: 'Espresso',
          movement_type: 'adjustment',
          quantity: -1,
          previous_stock: 12,
          new_stock: 11,
          version: 9,
          created_at: '2026-11-19T10:06:00Z',
        },
      ],
      pm_attendances: [
        {
          id: 'att_1',
          account_id: accountUuid,
          business_id: businessUuid,
          branch_id: 'br_1',
          mission_id: 'miss_1',
          talent_id: 'tal_1',
          talent_name: 'Amine',
          date: '2026-11-19',
          status: 'present',
          version: 14,
        },
      ],
      pm_payroll_batches: [
        {
          id: 'bat_1',
          account_id: accountUuid,
          business_id: businessUuid,
          branch_id: 'br_1',
          project_id: 'proj_1',
          project_title: 'Activation',
          mission_id: 'miss_1',
          mission_code: 'M-1',
          batch_number: 'B-1',
          total_beneficiaries: 1,
          total_amount_dzd: 3500,
          status: 'draft',
          version: 15,
          created_at: '2026-11-19T10:00:00Z',
        },
      ],
      pm_ccp_slips: [
        {
          id: 'slip_1',
          account_id: accountUuid,
          business_id: businessUuid,
          branch_id: 'br_1',
          batch_id: 'bat_1',
          talent_id: 'tal_1',
          beneficiary_name: 'Amine',
          ccp_number: '123456',
          ccp_key: '12',
          wilaya_name: 'Alger',
          amount_dzd: 3500,
          amount_in_words_fr: 'Trois mille cinq cents dinars',
          amount_in_words_ar: 'ثلاثة آلاف وخمسمائة دينار',
          transaction_reference: 'REF-1',
          is_printed: false,
          version: 16,
          created_at: '2026-11-19T10:00:00Z',
        },
      ],
    };

    const mockClient = {
      from: vi.fn((table: string) => {
        const orderChain: any = {
          order: vi.fn(() => orderChain),
          // Plain terminal result without .eq — proves .eq() cannot be chained after .order()
          range: vi.fn().mockResolvedValue({ data: tableRows[table] || [], error: null }),
        };
        const preRangeChain: any = {
          select: vi.fn(() => preRangeChain),
          eq: vi.fn((col: string, val: any) => {
            eqCalls.push([col, val]);
            return preRangeChain;
          }),
          is: vi.fn(() => preRangeChain),
          gt: vi.fn(() => preRangeChain),
          order: vi.fn(() => orderChain),
        };
        return preRangeChain;
      }),
    };

    vi.spyOn(clientModule, 'getSupabaseClient').mockReturnValue(mockClient as any);

    const branches = await tenantService.fetchBranches(accountUuid, businessUuid);
    const movements = await posService.fetchStockMovements('br_1');
    const attendances = await projectMilestoneService.fetchAttendances('br_1');
    const batches = await projectMilestoneService.fetchPayrollBatches('br_1');
    const slips = await projectMilestoneService.fetchCcpSlips('br_1');
    const mappedDevice = mapDeviceFromDb({
      id: 'dev_1',
      account_id: accountUuid,
      branch_id: 'br_1',
      hardware_id: 'HW-01',
      label: 'Front Desk',
      is_active: true,
      last_seen_at: '2026-11-19T10:00:00Z',
      registered_at: '2026-11-19T09:00:00Z',
      version: 5,
    } as any);

    expect(eqCalls).toContainEqual(['business_id', businessUuid]);
    expect(branches[0].version).toBe(7);
    expect(movements.map((m) => [m.type, m.version])).toEqual([
      ['Return', 8],
      ['Adjustment', 9],
    ]);
    expect(attendances[0].version).toBe(14);
    expect(batches[0].version).toBe(15);
    expect(slips[0].version).toBe(16);
    expect(mappedDevice.version).toBe(5);
  });

  it('routes product mutations to tradingService vs posService by branch category and passes secondary expectedVersion metadata', async () => {
    const baseline = atriumActions.exportDatabase();
    try {
      vi.spyOn(clientModule, 'isSupabaseConfigured').mockReturnValue(true);
      const tradingUpsertSpy = vi.spyOn(tradingService, 'upsertProduct').mockResolvedValue(true);
      const tradingDeleteSpy = vi.spyOn(tradingService, 'deleteProduct').mockResolvedValue(true);
      const posUpsertSpy = vi.spyOn(posService, 'upsertProduct').mockResolvedValue(true);
      const posDeleteSpy = vi.spyOn(posService, 'deleteProduct').mockResolvedValue(true);
      const coordUpsertSpy = vi
        .spyOn(syncCoordinator, 'mutateOrQueueUpsert')
        .mockResolvedValue({ success: true, queued: false, conflict: false });
      const coordUpdateSpy = vi
        .spyOn(syncCoordinator, 'mutateOrQueueUpdate')
        .mockResolvedValue({ success: true, queued: false, conflict: false });

      // Switch to trading_commercial business
      atriumActions.switchBusiness('biz_trading');
      const tradingProd = atriumActions.addProduct({
        name: 'Acier Rond 12mm',
        description: 'Lot négoce',
        price: { amount: 1850, currency: 'DZD' },
        cost: { amount: 1400, currency: 'DZD' },
        stockQuantity: 100,
        sku: 'TRD-12',
        category: 'Matériaux',
        reorderLevel: 10,
        isActive: true,
        isPinned: false,
      });
      atriumActions.updateProduct(tradingProd.id, { stockQuantity: 120 });
      atriumActions.deleteProduct(tradingProd.id);

      expect(tradingUpsertSpy).toHaveBeenCalledTimes(2);
      expect(tradingDeleteSpy).toHaveBeenCalledTimes(1);
      expect(posUpsertSpy).not.toHaveBeenCalled();
      expect(posDeleteSpy).not.toHaveBeenCalled();

      // Switch to pos_inventory business
      atriumActions.switchBusiness('biz_restaurant');
      const posProd = atriumActions.addProduct({
        name: 'Flat White',
        description: 'Specialty coffee',
        price: { amount: 400, currency: 'DZD' },
        cost: { amount: 120, currency: 'DZD' },
        stockQuantity: 50,
        sku: 'POS-FW',
        category: 'Beverages',
        reorderLevel: 5,
        isActive: true,
        isPinned: false,
      });
      atriumActions.adjustStock(posProd.id, 5, 'delta', 'Restock check', 'Restock');
      atriumActions.deleteProduct(posProd.id);

      expect(posUpsertSpy).toHaveBeenCalledTimes(2);
      expect(posDeleteSpy).toHaveBeenCalledTimes(1);

      // Register device + seed versioned PM attendance & CCP slip via snapshot and confirm expectedVersion forwarding
      const snap = JSON.parse(atriumActions.exportDatabase());
      snap.devices = [];
      if (!Array.isArray(snap.pmAttendances) || snap.pmAttendances.length === 0) {
        snap.pmAttendances = [
          {
            id: 'att_test_1',
            tenantId: snap.account.id,
            facilityId: snap.currentBranchId,
            missionId: 'miss_1',
            talentId: 'tal_1',
            talentName: 'Yacine Test',
            date: '2026-11-19',
            status: 'present',
            minutesLate: 0,
            shiftRating: 5,
            dayRateDzd: 3500,
            grossPayableDzd: 3500,
            isLocked: false,
            version: 22,
          },
        ];
      } else {
        snap.pmAttendances[0].version = 22;
      }
      if (!Array.isArray(snap.pmCcpSlips) || snap.pmCcpSlips.length === 0) {
        snap.pmCcpSlips = [
          {
            id: 'slip_test_1',
            tenantId: snap.account.id,
            facilityId: snap.currentBranchId,
            batchId: 'batch_1',
            talentId: 'tal_1',
            beneficiaryName: 'Yacine Test',
            ccpNumber: '00123456',
            ccpKey: '42',
            wilayaName: 'Alger',
            amountDzd: 3500,
            amountInWordsFr: 'Trois mille cinq cents dinars',
            amountInWordsAr: 'ثلاثة آلاف وخمسمائة دينار',
            transactionReference: 'REF-01',
            isPrinted: false,
            createdAt: '2026-11-19T08:00:00Z',
            version: 33,
          },
        ];
      } else {
        snap.pmCcpSlips[0].version = 33;
      }
      atriumActions.importDatabase(JSON.stringify(snap));

      atriumActions.registerDevice('Caisse Comptoir', 'HW-POS-01');
      const movementUpsertCall = coordUpsertSpy.mock.calls.find(
        (c) => c[0] === 'pos_stock_movements'
      );
      const deviceUpsertCall = coordUpsertSpy.mock.calls.find((c) => c[0] === 'devices');
      expect(movementUpsertCall?.[2]).toMatchObject({
        entityType: 'StockMovement',
        entityLabel: 'Flat White',
      });
      expect(deviceUpsertCall?.[2]).toMatchObject({
        entityType: 'Device',
        entityLabel: 'Caisse Comptoir',
      });

      atriumActions.updatePmAttendanceStatus(snap.pmAttendances[0].id, 'late', 15);
      atriumActions.markPmCcpSlipPrinted(snap.pmCcpSlips[0].id);

      const attUpdateCall = coordUpdateSpy.mock.calls.find((c) => c[0] === 'pm_attendances');
      const slipUpdateCall = coordUpdateSpy.mock.calls.find((c) => c[0] === 'pm_ccp_slips');
      expect(attUpdateCall?.[3]).toMatchObject({
        expectedVersion: 22,
        entityType: 'PMAttendance',
      });
      expect(slipUpdateCall?.[3]).toMatchObject({
        expectedVersion: 33,
        entityType: 'PMCcpSlip',
      });
    } finally {
      atriumActions.importDatabase(baseline);
    }
  });

  it('maps full domain fields in applyResolvedRowToSlice using canonical mappers without wiping nested pos_sales items', () => {
    const baseline = atriumActions.exportDatabase();
    try {
      const snap = JSON.parse(baseline);
      if (!snap.freelanceClients?.length) {
        snap.freelanceClients = [
          {
            id: 'fcli_resolve_1',
            tenantId: snap.account.id,
            facilityId: snap.currentBranchId,
            name: 'Nadia Local',
            email: 'nadia@local.dz',
            currency: 'DZD',
            hourlyRate: 3000,
            status: 'ActiveRetainer',
            lifetimeBilled: 0,
            createdAt: '2026-11-19T00:00:00Z',
          },
        ];
      }
      if (!snap.freelanceProjects?.length) {
        snap.freelanceProjects = [
          {
            id: 'fproj_resolve_1',
            tenantId: snap.account.id,
            facilityId: snap.currentBranchId,
            clientId: snap.freelanceClients[0].id,
            clientName: snap.freelanceClients[0].name,
            title: 'Local Project',
            description: '',
            pricingModel: 'FixedFee',
            currency: 'DZD',
            budget: 500000,
            estimatedHours: 40,
            loggedHours: 0,
            stage: 'InProgress',
            startDate: '2026-11-19',
            deadline: '2026-12-19',
            deliverables: [],
            createdAt: '2026-11-19T00:00:00Z',
          },
        ];
      }
      if (!snap.rentalBookings?.length) {
        snap.rentalBookings = [
          {
            id: 'rbk_resolve_1',
            tenantId: snap.account.id,
            facilityId: snap.currentBranchId,
            unitId: 'unit_1',
            unitName: 'Salle Atlas',
            renterId: 'rnt_1',
            renterName: 'Karim Local',
            startDate: '2026-11-19',
            endDate: '2026-11-20',
            status: 'Confirmed',
            totalAmount: 50000,
            paidAmount: 25000,
            createdAt: '2026-11-19T00:00:00Z',
            updatedAt: '2026-11-19T00:00:00Z',
          },
        ];
      }
      if (!snap.pmAttendances?.length) {
        snap.pmAttendances = [
          {
            id: 'att_resolve_1',
            tenantId: snap.account.id,
            facilityId: snap.currentBranchId,
            missionId: 'miss_1',
            talentId: 'tal_1',
            talentName: 'Yacine Test',
            date: '2026-11-19',
            status: 'present',
            minutesLate: 0,
            shiftRating: 5,
            dayRateDzd: 3500,
            grossPayableDzd: 3500,
            isLocked: false,
          },
        ];
      }
      if (!snap.commercialDocs?.length) {
        snap.commercialDocs = [
          {
            id: 'cdoc_resolve_1',
            tenantId: snap.account.id,
            facilityId: snap.currentBranchId,
            type: 'facture',
            docNumber: 'FAC-001',
            clientId: 'b2b_1',
            clientName: 'Client B2B',
            depotId: 'dep_1',
            date: '2026-11-19',
            paymentMethod: 'Virement',
            paymentTerms: 'Comptant',
            status: 'Draft',
            items: [],
            totalHtRaw: 100000,
            generalDiscountPercent: 0,
            totalHtFinal: 100000,
            totalTva: 19000,
            timbreFiscal: 0,
            totalTtc: 119000,
            guaranteeRetentionPercent: 0,
            guaranteeRetentionAmount: 0,
            netToPay: 119000,
            currency: 'DZD',
            createdAt: '2026-11-19T00:00:00Z',
          },
        ];
      }
      if (!snap.products?.length) {
        snap.products = [
          {
            id: 'prod_resolve_1',
            tenantId: snap.account.id,
            facilityId: snap.currentBranchId,
            name: 'Local Product',
            description: '',
            price: { amount: 1200, currency: 'DZD' },
            cost: { amount: 800, currency: 'DZD' },
            stockQuantity: 10,
            sku: 'LOC-01',
            category: 'General',
            reorderLevel: 2,
            isActive: true,
          },
        ];
      }
      if (!snap.devices?.length) {
        snap.devices = [
          {
            id: 'dev_resolve_1',
            accountId: snap.account.id,
            branchId: snap.currentBranchId,
            hardwareId: 'HW-LOCAL',
            label: 'Local Terminal',
            isActive: true,
            lastSeenAt: '2026-11-19T08:00:00Z',
            registeredAt: '2026-11-19T08:00:00Z',
          },
        ];
      }
      if (!snap.sales?.length) {
        snap.sales = [
          {
            id: 'sale_resolve_1',
            tenantId: snap.account.id,
            facilityId: snap.currentBranchId,
            totalAmount: 1500,
            paymentMethod: 'Cash',
            items: [{ productId: 'p_1', productName: 'Espresso', quantity: 2, unitPrice: 750 }],
            createdAt: '2026-11-19T08:00:00Z',
          },
        ];
      }
      atriumActions.importDatabase(JSON.stringify(snap));

      const client = snap.freelanceClients[0];
      const project = snap.freelanceProjects[0];
      const booking = snap.rentalBookings[0];
      const att = snap.pmAttendances[0];
      const doc = snap.commercialDocs[0];
      const prod = snap.products[0];
      const dev = snap.devices[0];
      const sale = snap.sales[0];

      expect(client).toBeDefined();
      expect(project).toBeDefined();
      expect(booking).toBeDefined();
      expect(att).toBeDefined();
      expect(doc).toBeDefined();
      expect(prod).toBeDefined();
      expect(dev).toBeDefined();
      expect(sale).toBeDefined();

      const clientPatch = applyResolvedRowToSlice(
        'freelance_clients',
        client.id,
        {
          id: client.id,
          account_id: snap.account.id,
          branch_id: snap.currentBranchId,
          name: 'Nadia Server Updated',
          company: 'Atlas Cloud SARL',
          email: 'nadia@atlas.dz',
          phone: '+213555000111',
          currency: 'DZD',
          hourly_rate: 4500,
          status: 'ActiveRetainer',
          version: 9,
          created_at: '2026-11-19T00:00:00Z',
        },
        'version',
        9
      );
      expect(clientPatch.freelanceClients?.find((c) => c.id === client.id)).toMatchObject({
        name: 'Nadia Server Updated',
        company: 'Atlas Cloud SARL',
        hourlyRate: 4500,
        version: 9,
      });

      const projectPatch = applyResolvedRowToSlice(
        'freelance_projects',
        project.id,
        {
          id: project.id,
          account_id: snap.account.id,
          branch_id: snap.currentBranchId,
          client_id: project.clientId,
          client_name: project.clientName,
          title: 'Refonte ERP Server',
          stage: 'Approved',
          budget: 950000,
          currency: 'DZD',
          version: 10,
          created_at: '2026-11-19T00:00:00Z',
        },
        'version',
        10
      );
      expect(projectPatch.freelanceProjects?.find((p) => p.id === project.id)).toMatchObject({
        title: 'Refonte ERP Server',
        stage: 'Approved',
        budget: 950000,
        version: 10,
      });

      const bookingPatch = applyResolvedRowToSlice(
        'rental_bookings',
        booking.id,
        {
          id: booking.id,
          account_id: snap.account.id,
          business_id: booking.businessId || snap.currentBusinessId,
          branch_id: booking.branchId || snap.currentBranchId,
          unit_id: booking.unitId,
          unit_name: booking.unitName,
          renter_id: booking.renterId,
          renter_name: 'Karim Server Renter',
          start_date_time: booking.startDateTime || '2026-11-19T09:00:00Z',
          end_date_time: booking.endDateTime || '2026-11-19T17:00:00Z',
          status: 'CheckedIn',
          total_amount: 88000,
          paid_amount: 88000,
          version: 11,
          created_at: '2026-11-19T00:00:00Z',
        },
        'version',
        11
      );
      expect(bookingPatch.rentalBookings?.find((b) => b.id === booking.id)).toMatchObject({
        renterName: 'Karim Server Renter',
        status: 'CheckedIn',
        totalAmount: 88000,
        version: 11,
      });

      const attPatch = applyResolvedRowToSlice(
        'pm_attendances',
        att.id,
        {
          id: att.id,
          account_id: snap.account.id,
          business_id: snap.currentBusinessId,
          branch_id: snap.currentBranchId,
          mission_id: att.missionId,
          talent_id: att.talentId,
          talent_name: att.talentName,
          date: att.date,
          status: 'late',
          minutes_late: 20,
          gross_payable_dzd: 2500,
          version: 12,
        },
        'version',
        12
      );
      expect(attPatch.pmAttendances?.find((a) => a.id === att.id)).toMatchObject({
        status: 'late',
        minutesLate: 20,
        grossPayableDzd: 2500,
        version: 12,
      });

      const docPatch = applyResolvedRowToSlice(
        'trading_commercial_docs',
        doc.id,
        {
          id: doc.id,
          account_id: snap.account.id,
          business_id: snap.currentBusinessId,
          branch_id: snap.currentBranchId,
          doc_type: doc.type || 'facture',
          doc_number: doc.docNumber,
          client_id: doc.clientId,
          client_name: doc.clientName,
          doc_date: doc.date,
          status: 'Confirmed',
          total_ht: 373109,
          total_tva: 70891,
          total_ttc: 444000,
          version: 13,
          created_at: '2026-11-19T00:00:00Z',
        },
        'version',
        13
      );
      expect(docPatch.commercialDocs?.find((d) => d.id === doc.id)).toMatchObject({
        status: 'Confirmed',
        totalTtc: 444000,
        version: 13,
      });

      const prodPatch = applyResolvedRowToSlice(
        'trading_products',
        prod.id,
        {
          id: prod.id,
          account_id: snap.account.id,
          branch_id: snap.currentBranchId,
          name: 'Produit Négoce Serveur',
          selling_price_ht: 3200,
          purchase_price_ht: 2100,
          stock_quantity: 85,
          sku: 'TRD-99',
          version: 14,
        },
        'version',
        14
      );
      expect(prodPatch.products?.find((p) => p.id === prod.id)).toMatchObject({
        name: 'Produit Négoce Serveur',
        price: { amount: 3200, currency: 'DZD' },
        stockQuantity: 85,
        version: 14,
      });

      const devPatch = applyResolvedRowToSlice(
        'devices',
        dev.id,
        {
          id: dev.id,
          account_id: dev.accountId,
          branch_id: dev.branchId,
          hardware_id: dev.hardwareId,
          label: 'Terminal Server Label',
          is_active: true,
          last_seen_at: '2026-11-19T12:00:00Z',
          registered_at: dev.registeredAt,
          version: 15,
        },
        'version',
        15
      );
      expect(devPatch.devices?.find((d) => d.id === dev.id)).toMatchObject({
        label: 'Terminal Server Label',
        version: 15,
      });

      const salePatch = applyResolvedRowToSlice(
        'pos_sales',
        sale.id,
        {
          id: sale.id,
          account_id: snap.account.id,
          branch_id: snap.currentBranchId,
          total_amount: 9900,
          payment_method: 'Card',
          notes: 'Resolved from server',
          version: 16,
          created_at: sale.createdAt,
        },
        'version',
        16
      );
      const patchedSale = salePatch.sales?.find((s) => s.id === sale.id);
      expect(patchedSale).toMatchObject({
        totalAmount: 9900,
        paymentMethod: 'Card',
        notes: 'Resolved from server',
        version: 16,
      });
      expect(patchedSale?.items).toEqual(sale.items);
    } finally {
      atriumActions.importDatabase(baseline);
    }
  });
});
});
// --- Source: offlineQueueHardening.test.ts ---
describe("offlineQueueHardening.test.ts", () => {
function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(k: string) {
      return map.get(k) ?? null;
    },
    key(idx: number) {
      return Array.from(map.keys())[idx] ?? null;
    },
    removeItem(k: string) {
      map.delete(k);
    },
    setItem(k: string, v: string) {
      map.set(k, v);
    },
  };
}

describe('6.11 offlineQueue hardening', () => {
  beforeEach(() => {
    clearOfflineQueue();
    clearQuarantinedMutations();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('orders parent entities before child transactions and respects dependsOnId', () => {
    const childRpc = enqueueMutation({
      kind: 'rpc',
      fn: 'mfg_scrap_with_ncr',
      args: { p_inspection_id: 'ins_1' },
    });
    const childCheckIn = enqueueMutation({
      kind: 'upsert',
      table: 'gym_check_ins',
      payload: { id: 'chk_1' },
    });
    const parentMember = enqueueMutation({
      kind: 'upsert',
      table: 'members',
      payload: { id: 'mem_1' },
    });
    const dependentUpdate = enqueueMutation({
      kind: 'update',
      table: 'members',
      recordId: 'mem_1',
      payload: { full_name: 'Updated' },
      dependsOnId: parentMember.id,
    });

    const ordered = sortQueueForReplay([childRpc, dependentUpdate, childCheckIn, parentMember]);
    const orderIds = ordered.map((x) => x.id);
    expect(orderIds.indexOf(parentMember.id)).toBeLessThan(orderIds.indexOf(dependentUpdate.id));
    expect(orderIds.indexOf(parentMember.id)).toBeLessThan(orderIds.indexOf(childCheckIn.id));
    expect(orderIds.indexOf(childCheckIn.id)).toBeLessThan(orderIds.indexOf(childRpc.id));
  });

  it('emits capacity alerts at WARN_QUEUE_SIZE and visibly BLOCKS new writes at MAX_QUEUE_SIZE (500) without dropping or quarantining items', async () => {
    const alerts: string[] = [];
    const unsub = registerQueueAlertListener((alert) => {
      alerts.push(alert.type);
    });

    for (let i = 0; i < WARN_QUEUE_SIZE; i++) {
      enqueueMutation({
        kind: 'upsert',
        table: 'gym_check_ins',
        payload: { id: `chk_${i}` },
      });
    }
    expect(alerts).toContain('near_capacity');
    expect(getOfflineQueueStatus().isNearCapacity).toBe(true);

    for (let i = WARN_QUEUE_SIZE; i < MAX_QUEUE_SIZE; i++) {
      enqueueMutation({
        kind: 'upsert',
        table: 'gym_check_ins',
        payload: { id: `chk_${i}` },
      });
    }
    expect(getOfflineQueueCount()).toBe(MAX_QUEUE_SIZE);
    expect(getOfflineQueueStatus().isAtCapacity).toBe(true);

    // Direct enqueueMutation at 500 must throw OfflineQueueCapacityError and preserve all 500 items untouched
    expect(() =>
      enqueueMutation({
        kind: 'upsert',
        table: 'gym_check_ins',
        payload: { id: 'chk_overflow' },
      })
    ).toThrow(OfflineQueueCapacityError);
    expect(alerts).toContain('at_capacity');
    expect(getOfflineQueueCount()).toBe(MAX_QUEUE_SIZE);
    expect(getQuarantinedMutations().length).toBe(0);

    // SyncCoordinator wrappers must also block cleanly with blockedByCapacity=true and no data loss
    const coordRes = await syncCoordinator.mutateOrQueueUpsert('gym_check_ins', {
      id: 'chk_blocked_via_coord',
    });
    expect(coordRes.success).toBe(false);
    expect(coordRes.queued).toBe(false);
    expect(coordRes.blockedByCapacity).toBe(true);
    expect(coordRes.error).toContain('QUEUE_AT_CAPACITY');
    expect(getOfflineQueueCount()).toBe(MAX_QUEUE_SIZE);

    const batchRes = await syncCoordinator.mutateBatchUpsert('gym_check_ins', [{ id: 'chk_batch_1' }]);
    expect(batchRes.success).toBe(false);
    expect(batchRes.queued).toBe(false);
    expect(batchRes.blockedByCapacity).toBe(true);
    expect(getOfflineQueueCount()).toBe(MAX_QUEUE_SIZE);

    unsub();
  });

  it('quarantines non-retryable 4xx/constraint errors and items exceeding MAX_RETRY_ATTEMPTS with exponential backoff', async () => {
    vi.spyOn(clientModule, 'isSupabaseConfigured').mockReturnValue(true);

    let failTransient = true;
    const mockClient = {
      from: (table: string) => ({
        upsert: async (payload: any) => {
          if (table === 'edu_attendance' && payload.id === 'bad_rls') {
            return { error: { code: '42501', message: 'RLS policy violation' } };
          }
          if (failTransient) {
            return { error: { message: 'Temporary network timeout' } };
          }
          return { error: null };
        },
      }),
    };
    vi.spyOn(clientModule, 'getSupabaseClient').mockReturnValue(mockClient as any);

    const transient = enqueueMutation({
      kind: 'upsert',
      table: 'gym_check_ins',
      payload: { id: 'chk_retry' },
    });
    const nonRetryable = enqueueMutation({
      kind: 'upsert',
      table: 'edu_attendance',
      payload: { id: 'bad_rls' },
    });
    expect(transient.id).toBeTruthy();
    expect(nonRetryable.id).toBeTruthy();

    const baseNow = Date.parse('2026-11-24T12:00:00.000Z');
    const first = await flushOfflineQueue({ nowMs: baseNow });
    expect(first.failed).toBe(2);

    // Non-retryable RLS item is quarantined immediately
    const q1 = getQuarantinedMutations();
    expect(q1.some((x) => x.id === nonRetryable.id && x.quarantineReason === 'non_retryable_error')).toBe(true);

    // Transient item waits for backoff window when nowMs has not elapsed
    const skippedDuringBackoff = await flushOfflineQueue({ nowMs: baseNow + 500 });
    expect(skippedDuringBackoff.processed).toBe(0);

    // Exhaust remaining attempts
    let cursorNow = baseNow + computeBackoffMs(1) + 10;
    for (let attempt = 2; attempt <= MAX_RETRY_ATTEMPTS; attempt++) {
      await flushOfflineQueue({ nowMs: cursorNow });
      cursorNow += computeBackoffMs(attempt) + 10;
    }

    expect(getOfflineQueueCount()).toBe(0);
    expect(getQuarantinedMutations().some((x) => x.id === transient.id && x.quarantineReason === 'max_attempts')).toBe(true);

    // Export snapshot contains quarantined items, and retry restores item to active queue
    const snap = exportOfflineQueueSnapshot();
    expect(snap.quarantinedCount).toBe(2);

    failTransient = false;
    const retried = retryQuarantinedMutation(transient.id);
    expect(retried?.attempts).toBe(0);
    const second = await flushOfflineQueue({ ignoreBackoff: true });
    expect(second.succeeded).toBe(1);

    expect(dismissQuarantinedMutation(nonRetryable.id)).toBe(true);
    expect(getQuarantinedMutations().length).toBe(0);
  });

  it('defers child mutation in same flush cycle when parent dependsOnId fails', async () => {
    vi.spyOn(clientModule, 'isSupabaseConfigured').mockReturnValue(true);
    const calls: string[] = [];
    const mockClient = {
      from: (table: string) => ({
        upsert: async (payload: any) => {
          calls.push(`${table}:${payload.id}`);
          if (table === 'members') {
            return { error: { message: 'Temporary outage' } };
          }
          return { error: null };
        },
      }),
    };
    vi.spyOn(clientModule, 'getSupabaseClient').mockReturnValue(mockClient as any);

    const parent = enqueueMutation({
      kind: 'upsert',
      table: 'members',
      payload: { id: 'mem_parent' },
    });
    const child = enqueueMutation({
      kind: 'upsert',
      table: 'gym_check_ins',
      payload: { id: 'chk_child' },
      dependsOnId: parent.id,
    });

    const res = await flushOfflineQueue({ nowMs: Date.parse('2026-11-24T12:00:00.000Z') });
    expect(calls).toEqual(['members:mem_parent']);
    expect(res.processed).toBe(1);
    expect(res.failed).toBe(1);
    expect(getOfflineQueueCount()).toBe(2);
    // Child kept 0 attempts since it was deferred behind failed parent
    const remainingChild = exportOfflineQueueSnapshot().pending.find((x) => x.id === child.id);
    expect(remainingChild?.attempts).toBe(0);
  });

  it('preserves offline queue & quarantine when ErrorBoundary clears volatile cache', () => {
    const storage = createMemoryStorage();
    storage.setItem('atrium_app_state_v1', 'legacy');
    storage.setItem('atrium_app_state_v2', 'volatile');
    storage.setItem(QUEUE_STORAGE_KEY, JSON.stringify([{ id: 'mut_1' }]));
    storage.setItem(QUARANTINE_STORAGE_KEY, JSON.stringify([{ id: 'mut_q' }]));

    clearVolatileCachePreservingQueue(storage);

    expect(storage.getItem('atrium_app_state_v1')).toBeNull();
    expect(storage.getItem('atrium_app_state_v2')).toBeNull();
    expect(storage.getItem(QUEUE_STORAGE_KEY)).toBe(JSON.stringify([{ id: 'mut_1' }]));
    expect(storage.getItem(QUARANTINE_STORAGE_KEY)).toBe(JSON.stringify([{ id: 'mut_q' }]));
  });
});
});
// --- Source: pagination.test.ts ---
describe("pagination.test.ts", () => {
describe('Enterprise Pagination & Keyset Audit Queries', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('fetchAllPages iterates .range(from, to) across >2,500 rows without 1,000-row truncation', async () => {
    const totalRows = 2542;
    const dataset = Array.from({ length: totalRows }, (_, idx) => ({
      id: `row_${String(idx + 1).padStart(4, '0')}`,
      seq: idx + 1,
    }));

    const rangeCalls: Array<[number, number]> = [];
    const rows = await fetchAllPages<{ id: string; seq: number }>(async (from, to) => {
      rangeCalls.push([from, to]);
      return {
        data: dataset.slice(from, to + 1),
        error: null,
      };
    });

    expect(rangeCalls).toEqual([
      [0, 999],
      [1000, 1999],
      [2000, 2999],
    ]);
    expect(rows).toHaveLength(totalRows);
    expect(rows[0].id).toBe('row_0001');
    expect(rows[totalRows - 1].id).toBe('row_2542');
  });

  it('fetchAllPages stops immediately on empty page or partial last page and honors throwOnError', async () => {
    let calls = 0;
    const exact1000 = Array.from({ length: 1000 }, (_, idx) => ({ id: idx }));
    const resExact = await fetchAllPages(async (from) => {
      calls += 1;
      if (from === 0) return { data: exact1000, error: null };
      return { data: [], error: null };
    });
    expect(calls).toBe(2);
    expect(resExact).toHaveLength(1000);

    await expect(
      fetchAllPages(
        async () => ({ data: null, error: new Error('DB_TIMEOUT') }),
        { throwOnError: true }
      )
    ).rejects.toThrow('DB_TIMEOUT');

    const partialRes = await fetchAllPages(async (from) => {
      if (from === 0) return { data: Array.from({ length: 1000 }, (_, i) => i), error: null };
      return { data: null, error: { message: 'TRANSIENT' } };
    });
    expect(partialRes).toHaveLength(1000);
  });

  it('fetchBoundedSlice requests limit + 1 rows to compute exact hasMore without extra count queries', async () => {
    const dataset = Array.from({ length: 120 }, (_, i) => ({ id: `item_${i}` }));

    const page1 = await fetchBoundedSlice(
      async (from, to) => {
        expect(from).toBe(0);
        expect(to).toBe(50);
        return { data: dataset.slice(from, to + 1), error: null, count: 120 };
      },
      0,
      50
    );
    expect(page1.items).toHaveLength(50);
    expect(page1.hasMore).toBe(true);
    expect(page1.totalCount).toBe(120);

    const lastPage = await fetchBoundedSlice(
      async (from, to) => ({
        data: dataset.slice(from, to + 1),
        error: null,
        count: 120,
      }),
      100,
      50
    );
    expect(lastPage.items).toHaveLength(20);
    expect(lastPage.hasMore).toBe(false);
  });

  it('auditService.fetchAuditLogsPage uses get_audit_logs_page RPC keyset pagination and falls back cleanly', async () => {
    const rpcMock = vi.fn().mockResolvedValue({
      data: {
        items: [
          {
            id: '00000000-0000-4000-8000-000000000099',
            account_id: '00000000-0000-4000-8000-000000000001',
            branch_id: '00000000-0000-4000-8000-000000000002',
            table_name: 'pos_products',
            record_id: 'prod_1',
            action: 'UPDATE',
            old_data: { price: 100 },
            new_data: { price: 120 },
            occurred_at: '2026-11-19T10:00:00.000Z',
          },
        ],
        hasMore: true,
        totalCount: 75,
      },
      error: null,
    });

    vi.spyOn(clientModule, 'getSupabaseClient').mockReturnValue({ rpc: rpcMock } as any);

    const rpcPage = await auditService.fetchAuditLogsPage({
      accountId: 'acc_01',
      branchId: 'branch_01',
      cursorOccurredAt: '2026-11-19T11:00:00.000Z',
      cursorId: '00000000-0000-4000-8000-000000000100',
      limit: 50,
      tableName: 'pos_products',
      action: 'UPDATE',
    });

    expect(rpcMock).toHaveBeenCalledTimes(1);
    expect(rpcMock).toHaveBeenCalledWith(
      'get_audit_logs_page',
      expect.objectContaining({
        p_limit: 50,
        p_table_name: 'pos_products',
        p_action: 'UPDATE',
        p_cursor_occurred_at: '2026-11-19T11:00:00.000Z',
      })
    );
    expect(rpcPage.items).toHaveLength(1);
    expect(rpcPage.hasMore).toBe(true);
    expect(rpcPage.totalCount).toBe(75);
    expect(rpcPage.items[0].tableName).toBe('pos_products');

    // Now simulate missing Phase 5 RPC and verify keyset table query fallback
    const limitMock = vi.fn().mockReturnValue({
      eq: vi.fn().mockReturnThis(),
      lt: vi.fn().mockReturnThis(),
      then: undefined,
      data: [
        {
          id: 'log_1',
          account_id: 'acc_01',
          table_name: 'gym_members',
          action: 'INSERT',
          occurred_at: '2026-11-19T09:00:00.000Z',
        },
        {
          id: 'log_2',
          account_id: 'acc_01',
          table_name: 'gym_members',
          action: 'INSERT',
          occurred_at: '2026-11-19T08:00:00.000Z',
        },
      ],
      error: null,
      count: 2,
    });
    const chain = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
      limit: limitMock,
      lt: vi.fn().mockReturnThis(),
    };
    // Make chain awaitable directly when limitMock returns chain
    const awaitableChain: any = {
      ...chain,
      limit: vi.fn(() => awaitableChain),
      eq: vi.fn(() => awaitableChain),
      order: vi.fn(() => awaitableChain),
      lt: vi.fn(() => awaitableChain),
      select: vi.fn(() => awaitableChain),
      then: (resolve: any) =>
        resolve({
          data: [
            {
              id: 'log_1',
              account_id: 'acc_01',
              table_name: 'gym_members',
              action: 'INSERT',
              occurred_at: '2026-11-19T09:00:00.000Z',
            },
            {
              id: 'log_2',
              account_id: 'acc_01',
              table_name: 'gym_members',
              action: 'INSERT',
              occurred_at: '2026-11-19T08:00:00.000Z',
            },
          ],
          error: null,
          count: 2,
        }),
    };

    vi.spyOn(clientModule, 'getSupabaseClient').mockReturnValue({
      rpc: vi.fn().mockRejectedValue(new Error('RPC not deployed')),
      from: vi.fn(() => awaitableChain),
    } as any);

    const fallbackPage = await auditService.fetchAuditLogsPage({
      accountId: 'acc_01',
      limit: 1,
    });
    expect(fallbackPage.items).toHaveLength(1);
    expect(fallbackPage.hasMore).toBe(true);
    expect(fallbackPage.totalCount).toBe(2);
  });
});
});
// --- Source: referenceAndSequence.test.ts ---
describe("referenceAndSequence.test.ts", () => {
function installMemoryStorage(): void {
  const store = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, String(v));
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => {
      store.clear();
    },
  };
  Object.defineProperty(globalThis, 'window', {
    value: { localStorage: mockStorage },
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, 'localStorage', {
    value: mockStorage,
    configurable: true,
    writable: true,
  });
}

describe('referenceDataService — effective_from versioning & baseline checks', () => {
  it('seeds code-baseline statutory rate as unverified with NULL effective_from & NULL snmg_dzd', () => {
    const baseline = getLocalCodeBaselineStatutoryRate();
    expect(baseline.verificationStatus).toBe('unverified');
    expect(baseline.isLegacyBaseline).toBe(true);
    expect(baseline.effectiveFrom).toBeNull();
    expect(baseline.snmgDzd).toBeNull();
    expect(baseline.cnasSalarialRate).toBe(0.09);
    expect(baseline.cnasPatronalRate).toBe(0.26);
    expect(baseline.overtimeMultiplier50).toBe(1.5);
    expect(baseline.overtimeMultiplier100).toBe(2.0);
    expect(baseline.irgAbatementRate).toBe(0.4);
    expect(baseline.irgAbatementMinDzd).toBe(1000);
    expect(baseline.irgAbatementMaxDzd).toBe(1500);
    expect(baseline.irgExemptionThresholdDzd).toBe(30000);
    expect(baseline.irgTransitionalMaxDzd).toBe(35000);
    expect(baseline.irgTransitionalConfig?.min_dzd).toBe(30001);
    expect(baseline.tvaRates).toEqual([0, 9, 19]);
    expect(getMissingStatutoryParameters(baseline)).toContain('snmg_dzd');
  });

  it('selects latest non-superseded version with effective_from <= targetDate and ranks dated above NULL baseline', () => {
    const baseline = getLocalCodeBaselineStatutoryRate();
    const v2025Superseded: StatutoryRateSet = {
      ...baseline,
      id: 'v-2025-sup',
      versionCode: 'DZ-2025-ERR',
      effectiveFrom: '2025-01-01',
      isLegacyBaseline: false,
      verificationStatus: 'superseded',
      snmgDzd: 20000,
      createdAt: '2025-01-01T00:00:00.000Z',
    };
    const v2026: StatutoryRateSet = {
      ...baseline,
      id: 'v-2026',
      versionCode: 'DZ-2026-FIN',
      effectiveFrom: '2026-01-01',
      isLegacyBaseline: false,
      verificationStatus: 'verified',
      snmgDzd: 24000,
      createdAt: '2026-01-01T00:00:00.000Z',
    };
    const v2027Future: StatutoryRateSet = {
      ...baseline,
      id: 'v-2027',
      versionCode: 'DZ-2027-DRAFT',
      effectiveFrom: '2027-01-01',
      isLegacyBaseline: false,
      verificationStatus: 'unverified',
      snmgDzd: 26000,
      createdAt: '2026-12-01T00:00:00.000Z',
    };

    const all = [baseline, v2025Superseded, v2026, v2027Future];

    expect(selectEffectiveStatutoryRate(all, '2025-06-15')?.id).toBe(baseline.id);
    expect(selectEffectiveStatutoryRate(all, '2026-01-01')?.id).toBe(v2026.id);
    expect(selectEffectiveStatutoryRate(all, '2026-11-24')?.id).toBe(v2026.id);
    expect(getMissingStatutoryParameters(v2026)).toEqual([]);
  });

  it('provides 58 legacy unverified wilayas fallback with NULL validFrom matching ALGERIA_58_WILAYAS', () => {
    const wilayas = getLocalFallbackWilayasRef();
    expect(wilayas).toHaveLength(58);
    expect(wilayas.every((w) => w.isLegacy && w.verificationStatus === 'unverified' && w.validFrom === null)).toBe(true);
    expect(wilayas.find((w) => w.code === 16)?.nameFr).toBe('Alger');
    expect(wilayas.find((w) => w.code === 58)?.nameFr).toBe('El Meniaa');
  });
});

describe('sequenceService — device blocks & document-type guardrails', () => {
  beforeEach(() => {
    installMemoryStorage();
    clearCachedDeviceBlocks();
  });

  it('allocates sequentially from cached device blocks for walk-in tickets & deposit receipts', async () => {
    const biz = '11111111-1111-4111-8111-111111111111';
    const br = '22222222-2222-4222-8222-222222222222';
    seedLocalDeviceBlock({
      businessId: toValidUuid(biz),
      branchId: toValidUuid(br),
      deviceId: 'dev-frontdesk-01',
      docType: 'walk_in_ticket',
      fiscalYear: 2026,
      rangeStart: 101,
      rangeEnd: 102,
      nextNumber: 101,
      prefix: 'WI',
      allocatedAt: '2026-11-24T00:00:00.000Z',
    });

    const first = await sequenceService.allocateFromDeviceBlock({
      businessId: biz,
      branchId: br,
      docType: 'walk_in_ticket',
      fiscalYear: 2026,
      deviceId: 'dev-frontdesk-01',
    });
    expect(first.data).toEqual({
      seqNumber: 101,
      fiscalYear: 2026,
      formattedNumber: 'WI-2026-00101',
      source: 'device_block',
    });

    const second = await sequenceService.allocateFromDeviceBlock({
      businessId: biz,
      branchId: br,
      docType: 'walk_in_ticket',
      fiscalYear: 2026,
      deviceId: 'dev-frontdesk-01',
    });
    expect(second.data?.formattedNumber).toBe('WI-2026-00102');

    // Exhausted block when offline must fail closed cleanly rather than duplicating/overflowing
    const exhausted = await sequenceService.allocateFromDeviceBlock({
      businessId: biz,
      branchId: br,
      docType: 'walk_in_ticket',
      fiscalYear: 2026,
      deviceId: 'dev-frontdesk-01',
    });
    expect(exhausted.data).toBeUndefined();
    expect(exhausted.error).toBeTruthy();
  });

  it('allocates sequentially from cached device blocks for salon_ticket (SAL-YYYY-NNNNN) and fails closed when exhausted', async () => {
    const biz = '11111111-1111-4111-8111-111111111111';
    const br = '22222222-2222-4222-8222-222222222222';
    seedLocalDeviceBlock({
      businessId: toValidUuid(biz),
      branchId: toValidUuid(br),
      deviceId: 'dev-salon-01',
      docType: 'salon_ticket',
      fiscalYear: 2026,
      rangeStart: 1,
      rangeEnd: 2,
      nextNumber: 1,
      prefix: 'SAL',
      allocatedAt: '2026-11-29T00:00:00.000Z',
    });

    const first = await sequenceService.allocateFromDeviceBlock({
      businessId: biz,
      branchId: br,
      docType: 'salon_ticket',
      fiscalYear: 2026,
      deviceId: 'dev-salon-01',
    });
    expect(first.data).toEqual({
      seqNumber: 1,
      fiscalYear: 2026,
      formattedNumber: 'SAL-2026-00001',
      source: 'device_block',
    });

    const second = await sequenceService.allocateFromDeviceBlock({
      businessId: biz,
      branchId: br,
      docType: 'salon_ticket',
      fiscalYear: 2026,
      deviceId: 'dev-salon-01',
    });
    expect(second.data?.formattedNumber).toBe('SAL-2026-00002');

    const exhausted = await sequenceService.allocateFromDeviceBlock({
      businessId: biz,
      branchId: br,
      docType: 'salon_ticket',
      fiscalYear: 2026,
      deviceId: 'dev-salon-01',
    });
    expect(exhausted.data).toBeUndefined();
    expect(exhausted.error).toBeTruthy();
  });

  it('rejects fiscal_invoice and z_report from device block reservation', async () => {
    const biz = '11111111-1111-4111-8111-111111111111';
    const br = '22222222-2222-4222-8222-222222222222';

    const invAttempt = await sequenceService.reserveDeviceBlock({
      businessId: biz,
      branchId: br,
      docType: 'fiscal_invoice' as any,
    });
    expect(invAttempt.error).toContain('DEVICE_BLOCK_UNSUPPORTED_DOC_TYPE');

    const zAttempt = await sequenceService.allocateFromDeviceBlock({
      businessId: biz,
      branchId: br,
      docType: 'z_report' as any,
    });
    expect(zAttempt.error).toContain('DEVICE_BLOCK_UNSUPPORTED_DOC_TYPE');
  });
});
});
// --- Source: syncCoordinator.test.ts ---
describe("syncCoordinator.test.ts", () => {
const ALL_16_VERTICALS: BusinessCategory[] = [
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

describe('syncCoordinator & offlineQueue', () => {
  beforeEach(() => {
    clearOfflineQueue();
    syncCoordinator.clearCursors();
    setPhase2_5EnabledForTests(null);
  });

  afterEach(() => {
    setPhase2_5EnabledForTests(null);
  });

  it('syncs all 16 BusinessCategory verticals by default and isolates Phase 2-5 tables when rollback quarantine is active', () => {
    expect(CORE_SYNC_TABLES).toContain('businesses');
    expect(CORE_SYNC_TABLES).toContain('branches');
    expect(CORE_SYNC_TABLES).toContain('staff');

    for (const category of ALL_16_VERTICALS) {
      const tables = syncCoordinator.getTablesForCategory(category);
      expect(tables.length, `Missing tables for ${category}`).toBeGreaterThanOrEqual(6);
      expect(CATEGORY_TABLE_MAP[category]).toEqual(tables);
    }

    setPhase2_5EnabledForTests(false);
    for (const category of ALL_16_VERTICALS) {
      const quarantinedTables = syncCoordinator.getTablesForCategory(category);
      expect(quarantinedTables.length, `Missing Phase 1 tables for ${category}`).toBeGreaterThanOrEqual(5);
      for (const tbl of quarantinedTables) {
        expect(PHASE2_5_TABLES.has(tbl), `Quarantined table ${tbl} leaked into Phase 1 sync`).toBe(false);
      }
    }
  });

  it('coalesces concurrent runSingleFlight calls sharing the same key and resets after settlement', async () => {
    let executions = 0;
    const work = () =>
      syncCoordinator.runSingleFlight('branch_01:sync', async () => {
        executions += 1;
        await new Promise((r) => setTimeout(r, 15));
        return executions;
      });

    const [a, b, c] = await Promise.all([work(), work(), work()]);
    expect(a).toBe(1);
    expect(b).toBe(1);
    expect(c).toBe(1);
    expect(executions).toBe(1);
    expect(syncCoordinator.isSyncing('branch_01:sync')).toBe(false);

    const next = await work();
    expect(next).toBe(2);
    expect(executions).toBe(2);
  });

  it('bounds runWithConcurrency strictly to maxConcurrency workers', async () => {
    let active = 0;
    let peak = 0;
    const tasks = Array.from({ length: 14 }, (_, idx) => async () => {
      active += 1;
      peak = Math.max(peak, active);
      await new Promise((r) => setTimeout(r, 8));
      active -= 1;
      return idx * 2;
    });

    const results = await runWithConcurrency(tasks, 4);
    expect(peak).toBeLessThanOrEqual(4);
    expect(peak).toBeGreaterThan(1);
    expect(results).toEqual(Array.from({ length: 14 }, (_, idx) => idx * 2));
  });

  it('builds valid UUID trace envelopes and preserves delta cursors', () => {
    const trace = buildTraceEnvelope({
      accountId: 'acc_01',
      businessId: 'biz_medical',
      branchId: 'branch_med_main',
      staffId: 'staff_01',
    });

    expect(isUuid(trace.account_id)).toBe(true);
    expect(isUuid(trace.business_id)).toBe(true);
    expect(isUuid(trace.branch_id)).toBe(true);
    expect(isUuid(trace.staff_id)).toBe(true);
    expect(trace.device_id.length).toBeGreaterThan(0);

    expect(syncCoordinator.getDeltaCursor('branch_med_main', 'medical_clinic')).toBeNull();
    const ts = '2026-11-18T10:00:00.000Z';
    syncCoordinator.markSynced('branch_med_main', 'medical_clinic', ts);
    expect(syncCoordinator.getDeltaCursor('branch_med_main', 'medical_clinic')).toBe(ts);
  });

  it('queues upserts, soft-deletes, and RPCs offline with deduplication per (table, id, kind)', async () => {
    const id = toValidUuid('pat_01');
    const first = await syncCoordinator.mutateOrQueueUpsert('medical_patients', { id, full_name: 'Amine A.' });
    const second = await syncCoordinator.mutateOrQueueUpsert('medical_patients', { id, full_name: 'Amine B.' });

    expect(first.queued).toBe(true);
    expect(second.queued).toBe(true);
    expect(getOfflineQueueCount()).toBe(1);
    expect(getQueuedMutations()[0]?.payload?.full_name).toBe('Amine B.');

    await syncCoordinator.softDeleteRow('medical_patients', 'pat_02', 'staff_01');
    await syncCoordinator.rpcOrQueue('logistics_seal_bag', { p_bag_id: toValidUuid('bag_01') });
    expect(getOfflineQueueCount()).toBe(3);

    enqueueMutation({
      kind: 'upsert',
      table: 'btp_projects',
      payload: { id: toValidUuid('proj_01'), title: 'Chantier' },
    });
    expect(getOfflineQueueCount()).toBe(4);

    // Without configured Supabase client, flushOfflineQueue leaves queue intact cleanly
    const flushRes = await flushOfflineQueue();
    expect(flushRes).toEqual({ processed: 0, succeeded: 0, failed: 0, conflicts: 0 });
    expect(getOfflineQueueCount()).toBe(4);
  });
});
});
// --- Source: tabLeaderAndSync.test.ts ---
describe("tabLeaderAndSync.test.ts", () => {
function installBrowserEnvironment() {
  const store = new Map<string, string>();
  const windowListeners = new Map<string, Set<(ev: Event) => void>>();

  const mockStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, String(v));
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => {
      store.clear();
    },
  };

  const mockWindow = {
    localStorage: mockStorage,
    addEventListener: (type: string, fn: (ev: Event) => void) => {
      if (!windowListeners.has(type)) windowListeners.set(type, new Set());
      windowListeners.get(type)?.add(fn);
    },
    removeEventListener: (type: string, fn: (ev: Event) => void) => {
      windowListeners.get(type)?.delete(fn);
    },
    dispatchStorageEvent: (key: string) => {
      const ev = { key } as unknown as StorageEvent;
      windowListeners.get('storage')?.forEach((fn) => fn(ev));
    },
  };

  Object.defineProperty(globalThis, 'window', {
    value: mockWindow,
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, 'localStorage', {
    value: mockStorage,
    configurable: true,
    writable: true,
  });

  return mockWindow;
}

class MockBroadcastChannel {
  static peers = new Map<string, Set<MockBroadcastChannel>>();
  readonly name: string;
  onmessage: ((ev: MessageEvent<unknown>) => void) | null = null;

  constructor(name: string) {
    this.name = name;
    if (!MockBroadcastChannel.peers.has(name)) {
      MockBroadcastChannel.peers.set(name, new Set());
    }
    MockBroadcastChannel.peers.get(name)?.add(this);
  }

  postMessage(data: unknown): void {
    const siblings = MockBroadcastChannel.peers.get(this.name);
    if (!siblings) return;
    for (const peer of siblings) {
      if (peer === this) continue;
      peer.onmessage?.({ data } as MessageEvent<unknown>);
    }
  }

  close(): void {
    MockBroadcastChannel.peers.get(this.name)?.delete(this);
  }
}

describe('tabLeader & multi-tab coordination (H4)', () => {
  const originalNavigator = globalThis.navigator;
  const originalBroadcastChannel = globalThis.BroadcastChannel;

  beforeEach(() => {
    MockBroadcastChannel.peers.clear();
    resetTabSyncBridgeForTests();
    installBrowserEnvironment();
    clearCachedDeviceBlocks();
    clearOfflineQueue();
  });

  afterEach(() => {
    resetTabSyncBridgeForTests();
    MockBroadcastChannel.peers.clear();
    Object.defineProperty(globalThis, 'navigator', {
      value: originalNavigator,
      configurable: true,
      writable: true,
    });
    if (originalBroadcastChannel) {
      Object.defineProperty(globalThis, 'BroadcastChannel', {
        value: originalBroadcastChannel,
        configurable: true,
        writable: true,
      });
    }
    vi.restoreAllMocks();
  });

  it('uses Web Locks API when available, honors ifAvailable/onBusy, and falls back when NotSupportedError', async () => {
    const heldLocks = new Set<string>();
    const requestMock = vi.fn(
      async <R,>(
        name: string,
        opts: { mode: 'exclusive' | 'shared'; ifAvailable?: boolean },
        cb: (lock: Lock | null) => Promise<R> | R
      ): Promise<R> => {
        if (opts.ifAvailable && heldLocks.has(name)) {
          return cb(null);
        }
        heldLocks.add(name);
        try {
          return await cb({ name, mode: opts.mode } as Lock);
        } finally {
          heldLocks.delete(name);
        }
      }
    );

    Object.defineProperty(globalThis, 'navigator', {
      value: { locks: { request: requestMock } },
      configurable: true,
      writable: true,
    });

    let releaseFirst!: () => void;
    const firstGate = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });

    const firstTask = withLeaderLock('atrium:test_lock', async () => {
      await firstGate;
      return 'leader-done';
    });

    await Promise.resolve();
    const skipped = await withLeaderLock(
      'atrium:test_lock',
      async () => 'should-not-run',
      { ifAvailable: true, onBusy: () => 'busy-skipped' }
    );
    expect(skipped).toBe('busy-skipped');

    releaseFirst();
    expect(await firstTask).toBe('leader-done');
    expect(requestMock).toHaveBeenCalledTimes(2);

    // Fallback path when navigator.locks rejects with NotSupportedError
    requestMock.mockRejectedValueOnce(Object.assign(new Error('Unsupported'), { name: 'NotSupportedError' }));
    const fallbackResult = await withLeaderLock('atrium:fallback_lock', async () => 'fallback-ok');
    expect(fallbackResult).toBe('fallback-ok');
  });

  it('serializes concurrent allocateFromDeviceBlock calls cleanly without duplicate sequence numbers', async () => {
    Object.defineProperty(globalThis, 'navigator', {
      value: {},
      configurable: true,
      writable: true,
    });

    const biz = '11111111-1111-4111-8111-111111111111';
    const br = '22222222-2222-4222-8222-222222222222';
    seedLocalDeviceBlock({
      businessId: clientModule.toValidUuid(biz),
      branchId: clientModule.toValidUuid(br),
      deviceId: 'dev-salon-01',
      docType: 'salon_ticket',
      fiscalYear: 2026,
      rangeStart: 1,
      rangeEnd: 10,
      nextNumber: 1,
      prefix: 'SAL',
      allocatedAt: '2026-11-29T10:00:00.000Z',
    });

    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        sequenceService.allocateFromDeviceBlock({
          businessId: biz,
          branchId: br,
          docType: 'salon_ticket',
          fiscalYear: 2026,
          deviceId: 'dev-salon-01',
        })
      )
    );

    const formatted = results.map((r) => r.data?.formattedNumber);
    expect(formatted).toEqual([
      'SAL-2026-00001',
      'SAL-2026-00002',
      'SAL-2026-00003',
      'SAL-2026-00004',
      'SAL-2026-00005',
    ]);
  });

  it('coordinates concurrent flushOfflineQueue calls through Web Lock ifAvailable so second tab skips cleanly', async () => {
    const heldLocks = new Set<string>();
    const requestMock = vi.fn(
      async <R,>(
        name: string,
        opts: { mode: 'exclusive' | 'shared'; ifAvailable?: boolean },
        cb: (lock: Lock | null) => Promise<R> | R
      ): Promise<R> => {
        if (opts.ifAvailable && heldLocks.has(name)) {
          return cb(null);
        }
        heldLocks.add(name);
        try {
          return await cb({ name, mode: opts.mode } as Lock);
        } finally {
          heldLocks.delete(name);
        }
      }
    );

    Object.defineProperty(globalThis, 'navigator', {
      value: { locks: { request: requestMock } },
      configurable: true,
      writable: true,
    });

    const upsertMock = vi.fn(async () => ({ error: null }));

    vi.spyOn(clientModule, 'isSupabaseConfigured').mockReturnValue(true);
    const clientSpy = vi.spyOn(clientModule, 'getSupabaseClient');
    Reflect.apply(clientSpy.mockReturnValue, clientSpy, [
      { from: () => ({ upsert: upsertMock }) },
    ]);

    enqueueMutation({
      kind: 'upsert',
      table: 'members',
      recordId: 'mem_sync_1',
      payload: { id: 'mem_sync_1', full_name: 'Nadia' },
    });
    expect(getOfflineQueueCount()).toBe(1);

    // Simulate Tab A holding the exclusive Web Lock while Tab B tries to flush
    let releaseOtherTab!: () => void;
    const otherTabLock = requestMock(
      'atrium:offline_queue_flush',
      { mode: 'exclusive' },
      () =>
        new Promise<void>((resolve) => {
          releaseOtherTab = resolve;
        })
    );

    const followerFlush = await flushOfflineQueue({ ignoreBackoff: true });
    expect(followerFlush).toEqual({ processed: 0, succeeded: 0, failed: 0, conflicts: 0 });
    expect(upsertMock).not.toHaveBeenCalled();

    releaseOtherTab();
    await otherTabLock;

    const leaderRes = await flushOfflineQueue({ ignoreBackoff: true });
    expect(leaderRes).toEqual({ processed: 1, succeeded: 1, failed: 0, conflicts: 0 });
    expect(upsertMock).toHaveBeenCalledTimes(1);
    expect(getOfflineQueueCount()).toBe(0);
  });

  it('delivers cross-tab BroadcastChannel and storage fallback notifications to listeners', () => {
    Object.defineProperty(globalThis, 'BroadcastChannel', {
      value: MockBroadcastChannel,
      configurable: true,
      writable: true,
    });

    const mockWindow = installBrowserEnvironment();
    resetTabSyncBridgeForTests();

    const received: TabSyncEvent[] = [];
    const queueKinds: string[] = [];
    let blockEvents = 0;

    const unsubMain = subscribeTabSyncEvents((ev) => received.push(ev));
    const unsubQueue = subscribeOfflineQueueChanges((kind) => queueKinds.push(kind));
    const unsubBlocks = subscribeDeviceBlockChanges(() => {
      blockEvents += 1;
    });

    // External BroadcastChannel tab emits queue + sequence updates
    const externalPeer = new MockBroadcastChannel(TAB_SYNC_CHANNEL_NAME);
    externalPeer.postMessage({
      topic: 'queue_updated',
      storageKey: 'atrium_offline_mutation_queue_v1',
      senderTabId: 'external_peer_tab',
      timestamp: Date.now(),
    });
    externalPeer.postMessage({
      topic: 'sequence_block_updated',
      storageKey: 'atrium_device_seq_blocks_v1',
      senderTabId: 'external_peer_tab',
      timestamp: Date.now(),
    });

    // Same-tab events are filtered out when senderTabId === getCurrentTabId()
    publishTabSyncEvent('state_updated', 'atrium_erp_desktop_v2');
    expect(received.every((ev) => ev.senderTabId !== getCurrentTabId())).toBe(true);
    expect(queueKinds).toEqual(['queue']);
    expect(blockEvents).toBe(1);

    // Fallback storage event triggers quarantine sync even without BroadcastChannel
    mockWindow.dispatchStorageEvent('atrium_offline_quarantine_v1');
    expect(queueKinds).toEqual(['queue', 'quarantine']);

    unsubMain();
    unsubQueue();
    unsubBlocks();
  });
});
});
// --- Source: tenantContext.test.ts ---
describe("tenantContext.test.ts", () => {
describe('Tenant Context Fail-Closed Enforcement (4.2)', () => {
  beforeEach(() => {
    clearOfflineQueue();
  });

  it('throws TenantContextMissingError when all accountId candidates are empty', () => {
    expect(() => requireTenantAccountId(undefined, null, '', '   ')).toThrow(TenantContextMissingError);
    expect(requireTenantAccountId('', 'acct-real-99')).toBe('acct-real-99');
  });

  it('throws ActorContextMissingError when all staffId candidates are empty or whitespace', () => {
    expect(() => requireActorStaffId(undefined, null, '', '   ')).toThrow(ActorContextMissingError);
    expect(requireActorStaffId('', undefined, 'stf-real-42')).toBe('stf-real-42');
  });

  it('requires both accountId and branchId in buildTraceEnvelope and never emits deterministic zero UUID fallback', () => {
    expect(() =>
      buildTraceEnvelope({ accountId: '', businessId: 'biz_1', branchId: 'branch_1' })
    ).toThrow(TenantContextMissingError);

    expect(() =>
      buildTraceEnvelope({ accountId: 'acct-real-1', businessId: 'biz_1', branchId: '' })
    ).toThrow(TenantContextMissingError);

    const trace = buildTraceEnvelope({
      accountId: 'acct-real-1',
      businessId: 'biz_1',
      branchId: 'branch_1',
      staffId: 'stf_1',
    });
    expect(trace.account_id).toBeTruthy();
    expect(trace.branch_id).toBeTruthy();
  });

  it('refuses to queue anything when tenant context is missing during upsert preparation', async () => {
    expect(() =>
      requireTenantContext({ accountId: undefined, branchId: 'branch_1' })
    ).toThrow(TenantContextMissingError);
    expect(getOfflineQueueCount()).toBe(0);
    // Direct syncCoordinator call with valid context still queues offline
    const res = await syncCoordinator.mutateOrQueueUpsert('gym_members', {
      id: 'mem_real_1',
      full_name: 'Karim',
    });
    expect(res.queued).toBe(true);
    expect(getOfflineQueueCount()).toBe(1);
  });
});
});
