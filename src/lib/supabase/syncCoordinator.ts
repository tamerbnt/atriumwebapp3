import type { BusinessCategory } from '../../types/index';
import { getSupabaseClient, isSupabaseConfigured, isUuid, toValidUuid } from './client';
import {
  canAcceptQueueAdditions,
  cancelQueuedMutations,
  emitReconciledMutation,
  enqueueMutation,
  flushOfflineQueue,
  formatPostgresDomainError,
  isNonRetryableError,
  isStaleVersionError,
  OfflineQueueCapacityError,
  registerQueueConflictListener,
  type OfflineMutationItem,
} from './offlineQueue';
import { requireTenantContext } from './tenantContext';
import { isPhase2_5RpcQuarantined, isPhase2_5TableQuarantined } from '../../config/featureFlags';
import { publishTabSyncEvent, subscribeTabSyncEvents } from './tabLeader';
import {
  clearVaultCursorsForBranch,
  getCachedTableCursorSync,
  setVaultTableCursor,
} from './indexedDbVault';
import {
  generateIdempotencyKey,
  getDevNetworkMode,
  isEffectiveOnline,
  setDevNetworkMode,
} from './syncStatusStore';
import {
  canAttemptBackendRequest,
  extractBackendErrorCode,
  isTransientBackendOverloadError,
  recordBackendFailure,
} from './backendCircuitBreaker';

interface CoalescedUpsertEntry {
  pending?: {
    execute: (carryForwardVersion?: number) => Promise<MutateResult>;
    resolve: (res: MutateResult) => void;
    reject: (err: unknown) => void;
  };
  supersededResolvers: Array<(res: MutateResult) => void>;
}

const coalescedUpsertEntries = new Map<string, CoalescedUpsertEntry>();

function computeUpsertCoalesceKey(
  table: string,
  payload: Record<string, any>,
  onConflict?: string
): string | null {
  if (!table || !payload) return null;
  if (onConflict) {
    const cols = onConflict
      .split(',')
      .map((c) => c.trim())
      .filter(Boolean);
    if (cols.length > 0) {
      const vals = cols.map((c) => payload[c]);
      if (vals.every((v) => v !== undefined && v !== null && String(v) !== '')) {
        return `upsert:${table}:conflict:${cols.join(',')}:${vals.map((v) => String(v)).join('|')}`;
      }
    }
  }
  if (payload.id !== undefined && payload.id !== null && String(payload.id) !== '') {
    return `upsert:${table}:id:${String(payload.id)}`;
  }
  return null;
}
import {
  getKnownServerVersion,
  invalidateKnownServerVersion,
  isApplyingUndoContext,
  recordKnownServerVersion,
  trackUndoDbPromise,
} from '../undoSyncBridge';

export interface TraceEnvelopeContext {
  accountId?: string | null;
  businessId?: string | null;
  branchId?: string | null;
  staffId?: string | null;
  updatedByStaffId?: string | null;
  deviceId?: string | null;
}

export interface DbTraceEnvelope {
  account_id: string;
  business_id: string | null;
  branch_id: string;
  staff_id: string | null;
  updated_by_staff_id: string | null;
  device_id: string;
  updated_at: string;
}

export interface ConcurrencyConflictEvent {
  id: string;
  table: string;
  recordId: string;
  entityType?: string;
  entityLabel?: string;
  expectedVersion: number;
  serverVersion: number;
  localData: Record<string, any>;
  serverData: Record<string, any> | null;
  versionColumn: string;
  detectedAt: string;
  onApplyResolution?: (
    resolvedRecord: Record<string, any>,
    strategy: 'server' | 'overwrite' | 'merge'
  ) => Promise<void> | void;
}

export interface ConcurrencyResolutionEvent {
  table: string;
  recordId: string;
  strategy: 'server' | 'overwrite' | 'merge';
  resolvedVersion: number;
  resolvedRecord: Record<string, any> | null;
  resolvedAt: string;
}

export interface MutateOptions {
  onConflict?: string;
  expectedVersion?: number;
  versionColumn?: string;
  entityType?: string;
  entityLabel?: string;
  branchId?: string;
  category?: BusinessCategory;
  idempotencyKey?: string;
  localData?: Record<string, any>;
  onApplyResolution?: ConcurrencyConflictEvent['onApplyResolution'];
}

export interface MutateResult {
  success: boolean;
  queued: boolean;
  blockedByCapacity?: boolean;
  permanentError?: boolean;
  conflict?: boolean;
  serverData?: Record<string, any> | null;
  newVersion?: number;
  error?: string;
}

const recentSyncOutcomes = new Map<string, { result: MutateResult; ts: number }>();

function makeOutcomeKey(table: string, recordId?: string): string {
  return recordId ? `${table}::${toValidUuid(recordId)}` : table;
}

export function recordSyncOutcome(
  table: string,
  recordId: string | undefined,
  result: MutateResult
): void {
  const ts = Date.now();
  if (recordId) {
    recentSyncOutcomes.set(makeOutcomeKey(table, recordId), { result, ts });
  }
  recentSyncOutcomes.set(table, { result, ts });
  if (recentSyncOutcomes.size > 120) {
    const firstKey = recentSyncOutcomes.keys().next().value;
    if (firstKey) recentSyncOutcomes.delete(firstKey);
  }
}

const PERMANENT_FETCH_ERROR_CODES = new Set(['42P01', 'PGRST205', '42501', '42703', 'PGRST204']);

export function reportFetchFailure(service: string, table: string, err: unknown): void {
  const errObj = err as { code?: unknown; message?: unknown } | null | undefined;
  const code = String(errObj?.code || '');
  const msg = String(errObj?.message || err || 'Fetch error');
  console.warn(`[${service}] ${table} fetch failed:`, msg);
  recordSyncOutcome(table, undefined, {
    success: false,
    queued: false,
    permanentError: PERMANENT_FETCH_ERROR_CODES.has(code),
    error: msg,
  });
}

export function consumeLastSyncOutcome(
  table: string,
  recordId?: string,
  minTs = 0
): MutateResult | null {
  if (recordId) {
    const key = makeOutcomeKey(table, recordId);
    const hit = recentSyncOutcomes.get(key);
    if (hit && hit.ts >= minTs) {
      recentSyncOutcomes.delete(key);
      return hit.result;
    }
  }
  const fallback = recentSyncOutcomes.get(table);
  if (fallback && fallback.ts >= minTs) {
    recentSyncOutcomes.delete(table);
    return fallback.result;
  }
  return null;
}

function tryEnqueueMutation(
  mutation: Omit<OfflineMutationItem, 'id' | 'enqueuedAt' | 'attempts'>
): { queued: boolean; blockedByCapacity?: boolean; error?: string } {
  const targetTable = mutation.table || mutation.fn || 'rpc';
  const targetId = mutation.recordId || (mutation.payload?.id ? String(mutation.payload.id) : undefined);
  try {
    enqueueMutation(mutation);
    recordSyncOutcome(targetTable, targetId, { success: false, queued: true });
    return { queued: true };
  } catch (err: any) {
    if (err instanceof OfflineQueueCapacityError || err?.code === 'QUEUE_AT_CAPACITY') {
      const blockedRes = {
        success: false,
        queued: false,
        blockedByCapacity: true,
        permanentError: false,
        error: err?.message || 'QUEUE_AT_CAPACITY',
      };
      recordSyncOutcome(targetTable, targetId, blockedRes);
      return {
        queued: false,
        blockedByCapacity: true,
        error: err?.message || 'QUEUE_AT_CAPACITY',
      };
    }
    throw err;
  }
}

const DEVICE_STORAGE_KEY = 'atrium_client_device_id_v1';
const CURSOR_STORAGE_KEY = 'atrium_delta_sync_cursors_v1';

let fallbackDeviceId = `web_${Math.random().toString(36).slice(2, 10)}`;

const conflictListeners = new Set<(event: ConcurrencyConflictEvent) => void>();

export function subscribeConcurrencyConflicts(
  listener: (event: ConcurrencyConflictEvent) => void
): () => void {
  conflictListeners.add(listener);
  return () => {
    conflictListeners.delete(listener);
  };
}

export function emitConcurrencyConflict(event: ConcurrencyConflictEvent): void {
  recordKnownServerVersion(event.table, event.recordId, event.serverVersion);
  recordSyncOutcome(event.table, event.recordId, {
    success: false,
    queued: false,
    conflict: true,
    serverData: event.serverData,
    error: 'CONFLICT_STALE_VERSION',
  });
  conflictListeners.forEach((listener) => {
    try {
      listener(event);
    } catch {
      // keep dispatching to remaining listeners
    }
  });
}

const resolutionListeners = new Set<(event: ConcurrencyResolutionEvent) => void>();

export function subscribeConcurrencyResolutions(
  listener: (event: ConcurrencyResolutionEvent) => void
): () => void {
  resolutionListeners.add(listener);
  return () => {
    resolutionListeners.delete(listener);
  };
}

export function emitConcurrencyResolution(event: ConcurrencyResolutionEvent): void {
  resolutionListeners.forEach((listener) => {
    try {
      listener(event);
    } catch {
      // keep dispatching to remaining listeners
    }
  });
}

// Forward offline replay conflicts into the unified concurrency conflict bus
registerQueueConflictListener(({ item, serverData, serverVersion }) => {
  const targetId = item.recordId || item.payload?.id || '';
  if (!item.table || !targetId) return;
  emitConcurrencyConflict({
    id: `conflict_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    table: item.table,
    recordId: targetId,
    entityType: item.entityType,
    entityLabel: item.entityLabel,
    expectedVersion: Number(item.expectedVersion ?? 1),
    serverVersion,
    localData: item.payload || {},
    serverData,
    versionColumn: item.versionColumn || 'version',
    detectedAt: new Date().toISOString(),
  });
});

export function getActiveDeviceId(): string {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      let existing = window.localStorage.getItem(DEVICE_STORAGE_KEY);
      if (!existing) {
        existing = `web_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
        window.localStorage.setItem(DEVICE_STORAGE_KEY, existing);
      }
      return existing;
    }
  } catch {
    // ignore storage restriction
  }
  return fallbackDeviceId;
}

export function normalizeUuidOrNull(val?: string | null): string | null {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  if (!trimmed) return null;
  if (isUuid(trimmed)) return trimmed;
  return toValidUuid(trimmed);
}

export function buildTraceEnvelope(ctx: TraceEnvelopeContext): DbTraceEnvelope {
  const validated = requireTenantContext({
    accountId: ctx.accountId,
    branchId: ctx.branchId,
  });
  const normalizedStaffId = normalizeUuidOrNull(ctx.staffId);
  const normalizedUpdatedBy = normalizeUuidOrNull(ctx.updatedByStaffId) ?? normalizedStaffId;
  return {
    account_id: toValidUuid(validated.accountId),
    business_id: ctx.businessId && ctx.businessId.trim() ? toValidUuid(ctx.businessId.trim()) : null,
    branch_id: toValidUuid(validated.branchId),
    staff_id: normalizedStaffId,
    updated_by_staff_id: normalizedUpdatedBy,
    device_id: ctx.deviceId || getActiveDeviceId(),
    updated_at: new Date().toISOString(),
  };
}

/**
 * Bounded concurrency executor: runs at most `maxConcurrency` tasks simultaneously
 * to protect Supavisor connection pools (Port 6543 Transaction Mode) from connection storms.
 */
export async function runWithConcurrency<const TTasks extends readonly (() => Promise<any>)[]>(
  tasks: TTasks,
  maxConcurrency?: number
): Promise<{ -readonly [K in keyof TTasks]: Awaited<ReturnType<TTasks[K]>> }>;
export async function runWithConcurrency<T>(
  tasks: Array<() => Promise<T>>,
  maxConcurrency?: number
): Promise<T[]>;
export async function runWithConcurrency<T>(
  tasks: ReadonlyArray<() => Promise<T>>,
  maxConcurrency = 4
): Promise<T[]> {
  if (tasks.length === 0) return [];
  const limit = Math.max(1, Math.min(maxConcurrency, tasks.length));
  const results = new Array<T>(tasks.length);
  let nextIndex = 0;

  const worker = async () => {
    while (nextIndex < tasks.length) {
      const idx = nextIndex++;
      results[idx] = await tasks[idx]();
    }
  };

  await Promise.all(Array.from({ length: limit }, () => worker()));
  return results;
}

/**
 * Shared Category -> Tables Registry across all 16 business verticals.
 * SyncCoordinator and realtimeService both use this to scope reads/subscriptions
 * strictly to the currently active business category + shared core tables.
 */
export const CATEGORY_TABLE_MAP: Record<BusinessCategory, string[]> = {
  membership_session: [
    'gym_staff',
    'gym_plans',
    'gym_members',
    'gym_registration_leads',
    'gym_registrations',
    'gym_check_ins',
    'gym_walk_in_tickets',
    'gym_schedule_events',
    'gym_class_enrollments',
    'gym_member_freeze_logs',
    'gym_trainer_commissions',
    'rental_units',
    'rental_bookings',
    'pos_products',
    'pos_sales',
    'pos_sale_items',
    'pos_parked_orders',
    'pos_stock_movements',
  ],
  appointment_service: [
    'salon_staff',
    'salon_workstations',
    'salon_chair_stations',
    'salon_clients',
    'salon_services',
    'salon_products',
    'pos_products',
    'pos_stock_movements',
    'salon_appointments',
    'salon_sales',
    'salon_sale_items',
    'salon_stylist_payouts',
    'salon_stylist_schedules',
    'salon_prepaid_packages',
    'salon_gift_cards',
    'salon_loyalty_ledger',
    'salon_consent_forms',
    'salon_hammam_sessions',
  ],
  pos_inventory: [
    'pos_staff',
    'pos_customers',
    'pos_products',
    'pos_sales',
    'pos_sale_items',
    'pos_parked_orders',
    'pos_stock_movements',
    'pos_receipt_configs',
    'pos_cash_sessions',
    'pos_cash_movements',
    'pos_z_reports',
  ],
  project_milestone: [
    'pm_staff',
    'pm_clients',
    'pm_projects',
    'pm_milestones',
    'pm_collateral_catalog',
    'pm_print_orders',
    'pm_bat_deliverables',
    'pm_talents',
    'pm_missions',
    'pm_mission_staff',
    'pm_attendances',
    'pm_expenses',
    'pm_payroll_batches',
    'pm_ccp_slips',
    'pm_equipment_stock',
  ],
  rental_booking: [
    'rental_staff',
    'rental_units',
    'rental_renters',
    'rental_pricing_rules',
    'rental_contract_templates',
    'rental_coworking_subscriptions',
    'rental_bookings',
    'rental_booking_addons',
    'rental_asset_check_logs',
    'rental_security_deposits',
  ],
  education_cohort: [
    'edu_staff',
    'edu_courses',
    'edu_classrooms',
    'edu_cohorts',
    'edu_students',
    'edu_enrollments',
    'edu_sessions',
    'edu_attendance',
    'edu_grades',
    'edu_certificates',
    'edu_admissions',
  ],
  freelance_solo: [
    'freelance_staff',
    'freelance_services',
    'freelance_clients',
    'freelance_projects',
    'freelance_deliverables',
    'freelance_auto_entrepreneur_configs',
    'freelance_contract_templates',
    'freelance_client_contracts',
    'freelance_translation_registers',
    'freelance_photo_shoots',
    'freelance_active_timers',
    'freelance_time_logs',
    'freelance_invoices',
    'freelance_invoice_items',
    'freelance_proposals',
    'freelance_expenses',
  ],
  trading_commercial: [
    'trading_staff',
    'trading_warehouses',
    'trading_b2b_clients',
    'trading_b2b_suppliers',
    'trading_products',
    'trading_price_lists',
    'trading_commercial_docs',
    'trading_commercial_doc_items',
    'trading_purchase_docs',
    'trading_purchase_doc_items',
    'trading_stock_vouchers',
    'trading_stock_voucher_items',
    'trading_delivery_rounds',
    'trading_rep_commissions',
  ],
  medical_clinic: [
    'medical_staff',
    'medical_departments',
    'medical_patients',
    'medical_appointments',
    'medical_consultations',
    'medical_consumables',
    'medical_ngap_acts',
    'medical_chifa_bordereaux',
    'medical_invoices',
    'medical_doctor_payouts',
    'medical_cash_closures',
  ],
  auto_garage: [
    'garage_staff',
    'garage_bays',
    'garage_clients',
    'garage_vehicles',
    'garage_work_orders',
    'garage_work_order_items',
    'garage_parts',
    'garage_part_requisitions',
    'garage_suppliers',
    'garage_purchase_orders',
    'garage_fleet_contracts',
    'garage_invoices',
  ],
  real_estate: [
    're_staff',
    're_properties',
    're_clients',
    're_leads',
    're_visits',
    're_mandates',
    're_leases',
    're_rent_schedules',
    're_inspections',
    're_owner_ledger',
    're_sales',
    're_maintenance_tickets',
    're_agent_commissions',
    're_syndic_buildings',
    're_syndic_fund_calls',
    're_syndic_assemblies',
    're_dev_programs',
    're_dev_lots',
    're_student_beds',
    're_vacation_stays',
  ],
  manufacturing_production: [
    'mfg_staff',
    'mfg_clients',
    'mfg_workstations',
    'mfg_raw_materials',
    'mfg_bom_recipes',
    'mfg_bom_ingredients',
    'mfg_orders',
    'mfg_workstation_logs',
    'mfg_qc_inspections',
    'mfg_material_vouchers',
    'mfg_batches',
    'mfg_ncr_records',
    'mfg_alerts',
    'mfg_finished_goods',
    'mfg_machine_maintenance',
    'mfg_piece_rate_entries',
    'mfg_cutting_plans',
  ],
  legal_accounting: [
    'legal_staff',
    'legal_clients',
    'legal_holiday_calendars',
    'legal_doc_templates',
    'legal_matters',
    'legal_hearings',
    'legal_deadlines',
    'legal_time_entries',
    'legal_escrow_accounts',
    'legal_escrow_movements',
    'legal_disbursements',
    'legal_invoices',
    'legal_cash_receipts',
    'legal_documents',
    'legal_bailiff_acts',
    'legal_arbitration_timelines',
    'legal_client_ledgers',
  ],
  logistics_delivery: [
    'logistics_staff',
    'logistics_fleet',
    'logistics_drivers',
    'logistics_wilaya_tariffs',
    'logistics_merchants',
    'logistics_clients',
    'logistics_carrier_integrations',
    'logistics_courier_bags',
    'logistics_parcels',
    'logistics_parcel_events',
    'logistics_delivery_pods',
    'logistics_remittances',
    'logistics_discharges',
    'logistics_driver_payouts',
    'logistics_vehicle_logs',
    'logistics_merchant_fee_invoices',
    'logistics_freight_waybills',
    'logistics_moving_quotes',
    'logistics_cold_chain_logs',
    'logistics_customs_dossiers',
    'logistics_towing_dispatches',
    'logistics_tickets',
  ],
  construction_contractor: [
    'btp_staff',
    'contractor_clients',
    'btp_projects',
    'btp_boq_items',
    'btp_decomptes',
    'btp_subcontractors',
    'btp_subcontract_claims',
    'btp_daily_logs',
    'btp_materials',
    'btp_equipment',
    'btp_safety_incidents',
    'btp_cacobatph_dossiers',
  ],
  agriculture_farming: [
    'agri_staff',
    'agri_clients',
    'agri_parcels',
    'agri_crop_cycles',
    'agri_livestock',
    'agri_milking_logs',
    'agri_treatments',
    'agri_harvests',
    'agri_cold_storage',
    'agri_stock_items',
    'agri_stock_movements',
    'agri_herd_health_events',
    'agri_irrigation_schedules',
    'agri_trade_batches',
    'agri_sales',
  ],
};

export const CORE_SYNC_TABLES = [
  'businesses',
  'branches',
  'business_configs',
  'category_formules',
  'category_promotions',
  'promotion_redemptions',
  'staff',
  'staff_attendance_logs',
  'staff_salary_advances',
  'staff_payroll_runs',
  'staff_payroll_slips',
  'devices',
];

const inFlightMap = new Map<string, Promise<any>>();
const memoryCursorMap: Record<string, string> = {};

function readCursors(): Record<string, string> {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(CURSOR_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    }
  } catch {
    // ignore
  }
  return { ...memoryCursorMap };
}

function writeCursors(map: Record<string, string>): void {
  const nextMap = { ...map };
  Object.keys(memoryCursorMap).forEach((k) => delete memoryCursorMap[k]);
  Object.assign(memoryCursorMap, nextMap);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(CURSOR_STORAGE_KEY, JSON.stringify(nextMap));
    }
    publishTabSyncEvent('cursor_updated', CURSOR_STORAGE_KEY);
  } catch (err) {
    console.warn('[syncCoordinator] Failed to persist delta cursors:', err);
  }
}

export function subscribeSyncCursorChanges(listener: () => void): () => void {
  return subscribeTabSyncEvents((ev) => {
    if (ev.topic === 'cursor_updated' || ev.storageKey === CURSOR_STORAGE_KEY) {
      listener();
    }
  });
}

async function fetchServerRowForConflict(
  client: any,
  table: string,
  recordId: string
): Promise<Record<string, any> | null> {
  try {
    const { data } = await client.from(table).select('*').eq('id', recordId).maybeSingle();
    return data ?? null;
  } catch {
    return null;
  }
}

export const syncCoordinator = {
  /**
   * Coalesces duplicate concurrent calls sharing the same sync key into a single promise.
   */
  runSingleFlight<T>(key: string, fn: () => Promise<T>): Promise<T> {
    const existing = inFlightMap.get(key);
    if (existing) return existing as Promise<T>;

    const promise = fn().finally(() => {
      if (inFlightMap.get(key) === promise) {
        inFlightMap.delete(key);
      }
    });
    inFlightMap.set(key, promise);
    return promise;
  },

  isSyncing(key?: string): boolean {
    if (key) return inFlightMap.has(key);
    return inFlightMap.size > 0;
  },

  getDeltaCursor(branchId: string, category: BusinessCategory | string): string | null {
    const cursors = readCursors();
    return cursors[`${branchId}:${category}`] || null;
  },

  getLastSyncedAt(branchId: string, category: BusinessCategory | string): string | null {
    return this.getDeltaCursor(branchId, category);
  },

  markSynced(branchId: string, category: BusinessCategory | string, isoTimestamp?: string): void {
    const cursors = readCursors();
    cursors[`${branchId}:${category}`] = isoTimestamp || new Date().toISOString();
    writeCursors(cursors);
  },

  getTableDeltaCursor(branchId: string, table: string, fallbackCategory?: BusinessCategory | string): string | null {
    const tableCursor = getCachedTableCursorSync(branchId, table);
    if (tableCursor) return tableCursor;
    return fallbackCategory ? this.getDeltaCursor(branchId, fallbackCategory) : null;
  },

  markTableSynced(branchId: string, table: string, serverMaxIso: string): void {
    void setVaultTableCursor(branchId, table, serverMaxIso);
  },

  clearCursors(branchId?: string): void {
    if (!branchId) {
      Object.keys(memoryCursorMap).forEach((k) => delete memoryCursorMap[k]);
      writeCursors({});
    }
    void clearVaultCursorsForBranch(branchId);
  },

  getTablesForCategory(category: BusinessCategory | string): string[] {
    const tables = CATEGORY_TABLE_MAP[category as BusinessCategory] || [];
    return tables.filter((table) => !isPhase2_5TableQuarantined(table));
  },

  /**
   * Upserts a row with optimistic version checks and offline queue fallback on network failure.
   * Stale-version conflicts (`40001` / `CONFLICT_STALE_VERSION`) and permanent 4xx/constraint errors
   * NEVER enter the retry queue.
   */
  async mutateOrQueueUpsert(
    table: string,
    payload: Record<string, any>,
    options?: MutateOptions
  ): Promise<MutateResult> {
    const coalesceKey = computeUpsertCoalesceKey(table, payload, options?.onConflict);

    const executeSingle = async (carryForwardVersion?: number): Promise<MutateResult> => {
    if (isPhase2_5TableQuarantined(table)) {
      return { success: false, queued: false, permanentError: true, error: 'PHASE2_5_QUARANTINED' };
    }
    const inUndoContext = isApplyingUndoContext();
    const versionCol = options?.versionColumn || 'version';
    const recordIdStr = payload?.id ? String(payload.id) : undefined;
    const knownVer =
      inUndoContext && recordIdStr ? getKnownServerVersion(table, recordIdStr) : undefined;
    const rawExpectedVersion = options?.expectedVersion ?? payload?.[versionCol];
    const baseExpectedVersion =
      inUndoContext && knownVer !== undefined && (typeof rawExpectedVersion !== 'number' || knownVer > rawExpectedVersion)
        ? knownVer
        : rawExpectedVersion;
    // When coalesced behind an in-flight write for the same key, carry forward the server's
    // returned newVersion so optimistic locking does not trigger a false conflict.
    const expectedVersion =
      typeof carryForwardVersion === 'number'
        ? carryForwardVersion
        : baseExpectedVersion;
    const effectivePayload =
      expectedVersion !== undefined
        ? { ...payload, [versionCol]: expectedVersion }
        : payload;
    const branchId = options?.branchId || (effectivePayload?.branch_id ? String(effectivePayload.branch_id) : undefined);
    const idempotencyKey = options?.idempotencyKey || generateIdempotencyKey('ups');

    const devMode = getDevNetworkMode();
    if (devMode === 'slow_3g') {
      await new Promise((r) => setTimeout(r, 1100));
    }

    if (devMode === 'force_conflict' && effectivePayload?.id) {
      setDevNetworkMode('online');
      const expectedVer = Number(expectedVersion ?? 1);
      const simulatedServer = {
        ...effectivePayload,
        [versionCol]: expectedVer + 1,
        updated_at: new Date().toISOString(),
      };
      emitConcurrencyConflict({
        id: `conflict_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        table,
        recordId: String(effectivePayload.id),
        entityType: options?.entityType,
        entityLabel: options?.entityLabel,
        expectedVersion: expectedVer,
        serverVersion: expectedVer + 1,
        localData: options?.localData || effectivePayload,
        serverData: simulatedServer,
        versionColumn: versionCol,
        detectedAt: new Date().toISOString(),
        onApplyResolution: options?.onApplyResolution,
      });
      return {
        success: false,
        queued: false,
        conflict: true,
        serverData: simulatedServer,
        error: 'CONFLICT_STALE_VERSION (Simulated)',
      };
    }

    const client = getSupabaseClient();
    if (!client || !isSupabaseConfigured() || !isEffectiveOnline() || !canAttemptBackendRequest()) {
      const q = tryEnqueueMutation({
        kind: 'upsert',
        table,
        payload: effectivePayload,
        branchId,
        category: options?.category,
        idempotencyKey,
        onConflict: options?.onConflict,
        expectedVersion: typeof expectedVersion === 'number' ? expectedVersion : undefined,
        versionColumn: versionCol,
        entityType: options?.entityType,
        entityLabel: options?.entityLabel,
      });
      return { success: false, queued: q.queued, blockedByCapacity: q.blockedByCapacity, error: q.error };
    }

    try {
      let { data, error } = await (client as any)
        .from(table)
        .upsert(effectivePayload, options?.onConflict ? { onConflict: options.onConflict } : undefined)
        .select(`id, ${versionCol}`)
        .maybeSingle();

      // Explicit Undo/Redo compensation: if the server version moved ahead (e.g. v1->v2 after edit),
      // fetch the live version once and retry cleanly instead of failing with CONFLICT_STALE_VERSION.
      if (error && inUndoContext && isStaleVersionError(error) && effectivePayload?.id) {
        const latestRow = await fetchServerRowForConflict(client, table, String(effectivePayload.id));
        if (latestRow && typeof latestRow[versionCol] === 'number') {
          const serverVer = Number(latestRow[versionCol]);
          recordKnownServerVersion(table, String(effectivePayload.id), serverVer);
          const retryPayload = { ...effectivePayload, [versionCol]: serverVer };
          const retried = await (client as any)
            .from(table)
            .upsert(retryPayload, options?.onConflict ? { onConflict: options.onConflict } : undefined)
            .select(`id, ${versionCol}`)
            .maybeSingle();
          data = retried.data;
          error = retried.error;
        }
      }

      if (error) {
        if (isStaleVersionError(error) && effectivePayload?.id) {
          const serverData = await fetchServerRowForConflict(client, table, String(effectivePayload.id));
          const serverVersion = Number(serverData?.[versionCol] ?? Number(expectedVersion ?? 1) + 1);
          emitConcurrencyConflict({
            id: `conflict_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            table,
            recordId: String(effectivePayload.id),
            entityType: options?.entityType,
            entityLabel: options?.entityLabel,
            expectedVersion: Number(expectedVersion ?? 1),
            serverVersion,
            localData: options?.localData || effectivePayload,
            serverData,
            versionColumn: versionCol,
            detectedAt: new Date().toISOString(),
            onApplyResolution: options?.onApplyResolution,
          });
          return {
            success: false,
            queued: false,
            conflict: true,
            serverData,
            error: error.message || 'CONFLICT_STALE_VERSION',
          };
        }

        if (isNonRetryableError(error)) {
          const permRes: MutateResult = {
            success: false,
            queued: false,
            permanentError: true,
            error: error.message || 'Validation or permission error',
          };
          recordSyncOutcome(table, effectivePayload?.id ? String(effectivePayload.id) : undefined, permRes);
          return permRes;
        }

        if (isTransientBackendOverloadError(error)) {
          const overloadCode = extractBackendErrorCode(error);
          recordBackendFailure({
            status: Number((error as any)?.status || (error as any)?.statusCode || 0) || null,
            code: overloadCode,
            immediate: overloadCode === 'PGRST003',
          });
        }

        const q = tryEnqueueMutation({
          kind: 'upsert',
          table,
          payload: effectivePayload,
          branchId,
          category: options?.category,
          idempotencyKey,
          onConflict: options?.onConflict,
          expectedVersion: typeof expectedVersion === 'number' ? expectedVersion : undefined,
          versionColumn: versionCol,
          entityType: options?.entityType,
          entityLabel: options?.entityLabel,
        });
        return {
          success: false,
          queued: q.queued,
          blockedByCapacity: q.blockedByCapacity,
          error: q.blockedByCapacity ? q.error : error.message,
        };
      }

      const newVersion =
        data && typeof data[versionCol] === 'number' ? Number(data[versionCol]) : undefined;
      const okRes: MutateResult = { success: true, queued: false, newVersion };
      recordSyncOutcome(table, effectivePayload?.id ? String(effectivePayload.id) : undefined, okRes);
      if (newVersion !== undefined && effectivePayload?.id) {
        recordKnownServerVersion(table, String(effectivePayload.id), newVersion);
        emitReconciledMutation({
          table,
          recordId: String(effectivePayload.id),
          newVersion,
          updatedAt: new Date().toISOString(),
        });
      }
      return okRes;
    } catch (err: any) {
      if (isStaleVersionError(err) && effectivePayload?.id) {
        const serverData = await fetchServerRowForConflict(client, table, String(effectivePayload.id));
        const serverVersion = Number(serverData?.[versionCol] ?? Number(expectedVersion ?? 1) + 1);
        emitConcurrencyConflict({
          id: `conflict_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          table,
          recordId: String(effectivePayload.id),
          entityType: options?.entityType,
          entityLabel: options?.entityLabel,
          expectedVersion: Number(expectedVersion ?? 1),
          serverVersion,
          localData: options?.localData || effectivePayload,
          serverData,
          versionColumn: versionCol,
          detectedAt: new Date().toISOString(),
          onApplyResolution: options?.onApplyResolution,
        });
        return {
          success: false,
          queued: false,
          conflict: true,
          serverData,
          error: err?.message || 'CONFLICT_STALE_VERSION',
        };
      }

      if (isNonRetryableError(err)) {
        const permCatch: MutateResult = {
          success: false,
          queued: false,
          permanentError: true,
          error: err?.message || 'Validation or permission error',
        };
        recordSyncOutcome(table, effectivePayload?.id ? String(effectivePayload.id) : undefined, permCatch);
        return permCatch;
      }

      const q = tryEnqueueMutation({
        kind: 'upsert',
        table,
        payload: effectivePayload,
        branchId,
        category: options?.category,
        idempotencyKey,
        onConflict: options?.onConflict,
        expectedVersion: typeof expectedVersion === 'number' ? expectedVersion : undefined,
        versionColumn: versionCol,
        entityType: options?.entityType,
        entityLabel: options?.entityLabel,
      });
      return {
        success: false,
        queued: q.queued,
        blockedByCapacity: q.blockedByCapacity,
        error: q.blockedByCapacity ? q.error : err?.message || 'Network exception',
      };
    }
    };

    // Per-key latest-payload coalescing: at most 1 in-flight + 1 pending latest payload.
    // Prevents concurrent Lock: transactionid / Lock: tuple chains AND unbounded FIFO queues.
    let promise: Promise<MutateResult>;
    if (!coalesceKey) {
      promise = executeSingle();
    } else {
      const activeEntry = coalescedUpsertEntries.get(coalesceKey);
      if (activeEntry) {
        promise = new Promise<MutateResult>((resolve, reject) => {
          if (activeEntry.pending) {
            activeEntry.supersededResolvers.push(activeEntry.pending.resolve);
          }
          activeEntry.pending = { execute: executeSingle, resolve, reject };
        });
      } else {
        const entry: CoalescedUpsertEntry = {
          supersededResolvers: [],
        };
        coalescedUpsertEntries.set(coalesceKey, entry);

        promise = new Promise<MutateResult>((resolveFirst, rejectFirst) => {
          const drain = async () => {
            let lastVersion: number | undefined;
            try {
              const firstRes = await executeSingle();
              if (firstRes.success && typeof firstRes.newVersion === 'number') {
                lastVersion = firstRes.newVersion;
              }
              resolveFirst(firstRes);
            } catch (err) {
              rejectFirst(err);
            }

            while (entry.pending) {
              const next = entry.pending;
              const superseded = entry.supersededResolvers.splice(0);
              entry.pending = undefined;
              try {
                const nextRes = await next.execute(lastVersion);
                if (nextRes.success && typeof nextRes.newVersion === 'number') {
                  lastVersion = nextRes.newVersion;
                }
                next.resolve(nextRes);
                for (const sr of superseded) {
                  sr(nextRes);
                }
              } catch (err) {
                next.reject(err);
                const errRes: MutateResult = {
                  success: false,
                  queued: false,
                  error: err instanceof Error ? err.message : 'Upsert failed',
                };
                for (const sr of superseded) {
                  sr(errRes);
                }
              }
            }

            if (coalescedUpsertEntries.get(coalesceKey) === entry) {
              coalescedUpsertEntries.delete(coalesceKey);
            }
          };
          void drain();
        });
      }
    }

    if (isApplyingUndoContext()) {
      trackUndoDbPromise(table, payload?.id ? String(payload.id) : undefined, promise);
    }
    return promise;
  },

  /**
   * Restores a soft-deleted record (`deleted_at = null`) for Undo operations.
   * Also cancels any un-flushed soft_delete queued offline for the same record.
   */
  async restoreRow(
    table: string,
    id: string,
    restoredByStaffId?: string | null
  ): Promise<{ success: boolean; queued: boolean; blockedByCapacity?: boolean; permanentError?: boolean; error?: string }> {
    const promise = (async () => {
    if (isPhase2_5TableQuarantined(table)) {
      return { success: false, queued: false, permanentError: true, error: 'PHASE2_5_QUARANTINED' };
    }
    const recordId = toValidUuid(id);
    const staffUuid = restoredByStaffId ? normalizeUuidOrNull(restoredByStaffId) : null;
    cancelQueuedMutations(table, recordId, ['soft_delete']);

    const client = getSupabaseClient();
    if (!client || !isSupabaseConfigured() || !isEffectiveOnline()) {
      const q = tryEnqueueMutation({
        kind: 'restore',
        table,
        recordId,
        deletedByStaffId: staffUuid,
      });
      return { success: false, queued: q.queued, blockedByCapacity: q.blockedByCapacity, error: q.error };
    }

    if (getDevNetworkMode() === 'slow_3g') {
      await new Promise((r) => setTimeout(r, 900));
    }

    try {
      let restoreQuery: any = (client as any)
        .from(table)
        .update({
          deleted_at: null,
          updated_at: new Date().toISOString(),
          ...(staffUuid ? { updated_by_staff_id: staffUuid } : {}),
        })
        .eq('id', recordId);

      if (restoreQuery && typeof restoreQuery.select === 'function') {
        restoreQuery = restoreQuery.select('id');
      }

      const { data, error } = await restoreQuery;

      if (error) {
        if (isNonRetryableError(error)) {
          const permRes: MutateResult = {
            success: false,
            queued: false,
            permanentError: true,
            error: error.message || 'Validation or permission error',
          };
          recordSyncOutcome(table, recordId, permRes);
          return permRes;
        }
        const q = tryEnqueueMutation({
          kind: 'restore',
          table,
          recordId,
          deletedByStaffId: staffUuid,
        });
        return {
          success: false,
          queued: q.queued,
          blockedByCapacity: q.blockedByCapacity,
          error: q.blockedByCapacity ? q.error : error.message,
        };
      }
      if (Array.isArray(data) && data.length === 0) {
        const zeroRowRes: MutateResult = {
          success: false,
          queued: false,
          permanentError: true,
          error: 'ROW_NOT_FOUND_OR_RLS_DENIED',
        };
        recordSyncOutcome(table, recordId, zeroRowRes);
        return zeroRowRes;
      }
      invalidateKnownServerVersion(table, recordId);
      const okRestore: MutateResult = { success: true, queued: false };
      recordSyncOutcome(table, recordId, okRestore);
      return okRestore;
    } catch (err: any) {
      if (isNonRetryableError(err)) {
        const permCatch: MutateResult = {
          success: false,
          queued: false,
          permanentError: true,
          error: formatPostgresDomainError(err, 'Validation or permission error'),
        };
        recordSyncOutcome(table, recordId, permCatch);
        return permCatch;
      }
      const q = tryEnqueueMutation({
        kind: 'restore',
        table,
        recordId,
        deletedByStaffId: staffUuid,
      });
      return {
        success: false,
        queued: q.queued,
        blockedByCapacity: q.blockedByCapacity,
        error: q.blockedByCapacity ? q.error : err?.message || 'Network exception',
      };
    }
    })();
    if (isApplyingUndoContext()) {
      trackUndoDbPromise(table, toValidUuid(id), promise);
    }
    return promise;
  },

  /**
   * Single-request batch array upsert with offline queue fallback.
   */
  async mutateBatchUpsert(
    table: string,
    rows: Array<Record<string, any>>,
    options?: { onConflict?: string; branchId?: string; category?: BusinessCategory }
  ): Promise<{ success: boolean; queued: boolean; blockedByCapacity?: boolean; permanentError?: boolean; count: number; error?: string }> {
    const promise = (async () => {
    if (isPhase2_5TableQuarantined(table)) {
      return { success: false, queued: false, permanentError: true, count: 0, error: 'PHASE2_5_QUARANTINED' };
    }
    if (rows.length === 0) return { success: true, queued: false, count: 0 };

    const queueBatchRows = (fallbackError?: string) => {
      if (!canAcceptQueueAdditions(rows.length)) {
        return {
          success: false,
          queued: false,
          blockedByCapacity: true,
          count: 0,
          error: 'QUEUE_AT_CAPACITY: Offline sync queue is full (500/500).',
        };
      }
      for (const row of rows) {
        const q = tryEnqueueMutation({
          kind: 'upsert',
          table,
          payload: row,
          branchId: options?.branchId || (row?.branch_id ? String(row.branch_id) : undefined),
          category: options?.category,
          idempotencyKey: generateIdempotencyKey('bups'),
          onConflict: options?.onConflict,
        });
        if (!q.queued) {
          return {
            success: false,
            queued: false,
            blockedByCapacity: q.blockedByCapacity,
            count: 0,
            error: q.error,
          };
        }
      }
      return { success: false, queued: true, count: rows.length, error: fallbackError };
    };

    const client = getSupabaseClient();
    if (!client || !isSupabaseConfigured() || !isEffectiveOnline()) {
      return queueBatchRows();
    }

    if (getDevNetworkMode() === 'slow_3g') {
      await new Promise((r) => setTimeout(r, 1100));
    }

    try {
      const { error } = await (client as any)
        .from(table)
        .upsert(rows, options?.onConflict ? { onConflict: options.onConflict } : undefined);
      if (error) {
        if (isNonRetryableError(error)) {
          const permBatch = {
            success: false,
            queued: false,
            permanentError: true,
            count: 0,
            error: error.message || 'Validation or permission error',
          };
          recordSyncOutcome(table, undefined, permBatch);
          return permBatch;
        }
        return queueBatchRows(error.message);
      }
      const okBatch = { success: true, queued: false, count: rows.length };
      recordSyncOutcome(table, undefined, okBatch);
      return okBatch;
    } catch (err: any) {
      if (isNonRetryableError(err)) {
        const permCatch = {
          success: false,
          queued: false,
          permanentError: true,
          count: 0,
          error: err?.message || 'Validation or permission error',
        };
        recordSyncOutcome(table, undefined, permCatch);
        return permCatch;
      }
      return queueBatchRows(err?.message || 'Network exception');
    }
    })();
    if (isApplyingUndoContext()) {
      trackUndoDbPromise(table, undefined, promise);
    }
    return promise;
  },

  /**
   * Performs a partial UPDATE by primary key (`id`) with optimistic version guard
   * and offline queue fallback, avoiding NOT NULL violations triggered by incomplete UPSERT payloads.
   */
  async mutateOrQueueUpdate(
    table: string,
    id: string,
    patch: Record<string, any>,
    options?: MutateOptions
  ): Promise<MutateResult> {
    const promise = (async (): Promise<MutateResult> => {
    if (isPhase2_5TableQuarantined(table)) {
      return { success: false, queued: false, error: 'PHASE2_5_QUARANTINED' };
    }
    const inUndoContext = isApplyingUndoContext();
    const recordId = toValidUuid(id);
    const versionCol = options?.versionColumn || 'version';
    const knownVer = inUndoContext ? getKnownServerVersion(table, recordId) : undefined;
    const rawExpectedVersion = options?.expectedVersion;
    const expectedVersion =
      inUndoContext && knownVer !== undefined && (typeof rawExpectedVersion !== 'number' || knownVer > rawExpectedVersion)
        ? knownVer
        : rawExpectedVersion;
    const updatePayload: Record<string, any> = {
      ...patch,
      updated_at: patch.updated_at || new Date().toISOString(),
    };
    if (expectedVersion !== undefined) {
      updatePayload[versionCol] = expectedVersion;
    }

    const client = getSupabaseClient();
    if (!client || !isSupabaseConfigured() || !isEffectiveOnline()) {
      const q = tryEnqueueMutation({
        kind: 'update',
        table,
        recordId,
        branchId: options?.branchId || (patch?.branch_id ? String(patch.branch_id) : undefined),
        category: options?.category,
        idempotencyKey: options?.idempotencyKey || generateIdempotencyKey('upd'),
        payload: updatePayload,
        expectedVersion,
        versionColumn: versionCol,
        entityType: options?.entityType,
        entityLabel: options?.entityLabel,
      });
      return { success: false, queued: q.queued, blockedByCapacity: q.blockedByCapacity, error: q.error };
    }

    if (getDevNetworkMode() === 'slow_3g') {
      await new Promise((r) => setTimeout(r, 1100));
    }

    try {
      let query = (client as any)
        .from(table)
        .update(updatePayload)
        .eq('id', recordId);

      if (expectedVersion !== undefined) {
        query = query.eq(versionCol, expectedVersion);
        if (query && typeof query.select === 'function') {
          query = query.select(`id, ${versionCol}`);
        }
      } else if (query && typeof query.select === 'function') {
        query = query.select('id');
      }

      let { data, error } = await query;

      let isZeroRowMismatch =
        !error && expectedVersion !== undefined && Array.isArray(data) && data.length === 0;
      const isUnversionedZeroRow =
        !error && expectedVersion === undefined && Array.isArray(data) && data.length === 0;

      if (isUnversionedZeroRow) {
        const zeroRowRes: MutateResult = {
          success: false,
          queued: false,
          permanentError: true,
          error: 'ROW_NOT_FOUND_OR_RLS_DENIED',
        };
        recordSyncOutcome(table, recordId, zeroRowRes);
        return zeroRowRes;
      }

      if ((isZeroRowMismatch || isStaleVersionError(error)) && inUndoContext) {
        const latestRow = await fetchServerRowForConflict(client, table, recordId);
        if (latestRow && typeof latestRow[versionCol] === 'number') {
          const serverVer = Number(latestRow[versionCol]);
          recordKnownServerVersion(table, recordId, serverVer);
          const retryPayload = { ...updatePayload, [versionCol]: serverVer };
          const retried = await (client as any)
            .from(table)
            .update(retryPayload)
            .eq('id', recordId)
            .eq(versionCol, serverVer)
            .select(`id, ${versionCol}`);
          data = retried.data;
          error = retried.error;
          isZeroRowMismatch =
            !error && Array.isArray(data) && data.length === 0;
        }
      }

      if (isZeroRowMismatch || isStaleVersionError(error)) {
        const serverData = await fetchServerRowForConflict(client, table, recordId);
        // Only treat 0-row mismatch as a conflict if the record actually exists on the server with a newer version
        if (serverData || isStaleVersionError(error)) {
          const serverVersion = Number(serverData?.[versionCol] ?? Number(expectedVersion ?? 1) + 1);
          emitConcurrencyConflict({
            id: `conflict_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            table,
            recordId,
            entityType: options?.entityType,
            entityLabel: options?.entityLabel,
            expectedVersion: Number(expectedVersion ?? 1),
            serverVersion,
            localData: options?.localData || updatePayload,
            serverData,
            versionColumn: versionCol,
            detectedAt: new Date().toISOString(),
            onApplyResolution: options?.onApplyResolution,
          });
          return {
            success: false,
            queued: false,
            conflict: true,
            serverData,
            error: error?.message || 'CONFLICT_STALE_VERSION',
          };
        }
        const notFoundRes: MutateResult = {
          success: false,
          queued: false,
          permanentError: true,
          error: 'ROW_NOT_FOUND_OR_RLS_DENIED',
        };
        recordSyncOutcome(table, recordId, notFoundRes);
        return notFoundRes;
      }

      if (error) {
        if (isNonRetryableError(error)) {
          const permUpd: MutateResult = {
            success: false,
            queued: false,
            permanentError: true,
            error: error.message || 'Validation or permission error',
          };
          recordSyncOutcome(table, recordId, permUpd);
          return permUpd;
        }
        const q = tryEnqueueMutation({
          kind: 'update',
          table,
          recordId,
          branchId: options?.branchId || (patch?.branch_id ? String(patch.branch_id) : undefined),
          category: options?.category,
          idempotencyKey: options?.idempotencyKey || generateIdempotencyKey('upd'),
          payload: updatePayload,
          expectedVersion,
          versionColumn: versionCol,
          entityType: options?.entityType,
          entityLabel: options?.entityLabel,
        });
        return {
          success: false,
          queued: q.queued,
          blockedByCapacity: q.blockedByCapacity,
          error: q.blockedByCapacity ? q.error : error.message,
        };
      }

      const firstRow = Array.isArray(data) ? data[0] : data;
      const newVersion =
        firstRow && typeof firstRow[versionCol] === 'number'
          ? Number(firstRow[versionCol])
          : undefined;
      const okUpd: MutateResult = { success: true, queued: false, newVersion };
      recordSyncOutcome(table, recordId, okUpd);
      if (newVersion !== undefined) {
        recordKnownServerVersion(table, recordId, newVersion);
        emitReconciledMutation({
          table,
          recordId,
          newVersion,
          updatedAt: new Date().toISOString(),
        });
      }
      return okUpd;
    } catch (err: any) {
      if (isStaleVersionError(err)) {
        const serverData = await fetchServerRowForConflict(client, table, recordId);
        const serverVersion = Number(serverData?.[versionCol] ?? Number(expectedVersion ?? 1) + 1);
        emitConcurrencyConflict({
          id: `conflict_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          table,
          recordId,
          entityType: options?.entityType,
          entityLabel: options?.entityLabel,
          expectedVersion: Number(expectedVersion ?? 1),
          serverVersion,
          localData: options?.localData || updatePayload,
          serverData,
          versionColumn: versionCol,
          detectedAt: new Date().toISOString(),
          onApplyResolution: options?.onApplyResolution,
        });
        return {
          success: false,
          queued: false,
          conflict: true,
          serverData,
          error: err?.message || 'CONFLICT_STALE_VERSION',
        };
      }

      if (isNonRetryableError(err)) {
        const permCatch: MutateResult = {
          success: false,
          queued: false,
          permanentError: true,
          error: err?.message || 'Validation or permission error',
        };
        recordSyncOutcome(table, recordId, permCatch);
        return permCatch;
      }

      const q = tryEnqueueMutation({
        kind: 'update',
        table,
        recordId,
        branchId: options?.branchId || (patch?.branch_id ? String(patch.branch_id) : undefined),
        category: options?.category,
        idempotencyKey: options?.idempotencyKey || generateIdempotencyKey('upd'),
        payload: updatePayload,
        expectedVersion,
        versionColumn: versionCol,
        entityType: options?.entityType,
        entityLabel: options?.entityLabel,
      });
      return {
        success: false,
        queued: q.queued,
        blockedByCapacity: q.blockedByCapacity,
        error: q.blockedByCapacity ? q.error : err?.message || 'Network exception',
      };
    }
    })();
    if (isApplyingUndoContext()) {
      trackUndoDbPromise(table, toValidUuid(id), promise);
    }
    return promise;
  },

  /**
   * Soft-deletes a record (`deleted_at = now()`) instead of hard DELETE.
   */
  async softDeleteRow(
    table: string,
    id: string,
    deletedByStaffId?: string | null
  ): Promise<{ success: boolean; queued: boolean; blockedByCapacity?: boolean; permanentError?: boolean; error?: string }> {
    const promise = (async () => {
    if (isPhase2_5TableQuarantined(table)) {
      return { success: false, queued: false, permanentError: true, error: 'PHASE2_5_QUARANTINED' };
    }
    const recordId = toValidUuid(id);
    const staffUuid = deletedByStaffId ? normalizeUuidOrNull(deletedByStaffId) : null;
    const client = getSupabaseClient();

    if (!client || !isSupabaseConfigured() || !isEffectiveOnline()) {
      const q = tryEnqueueMutation({
        kind: 'soft_delete',
        table,
        recordId,
        deletedByStaffId: staffUuid,
      });
      return { success: false, queued: q.queued, blockedByCapacity: q.blockedByCapacity, error: q.error };
    }

    if (getDevNetworkMode() === 'slow_3g') {
      await new Promise((r) => setTimeout(r, 900));
    }

    try {
      let delQuery: any = (client as any)
        .from(table)
        .update({
          deleted_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          ...(staffUuid ? { updated_by_staff_id: staffUuid } : {}),
        })
        .eq('id', recordId);

      if (delQuery && typeof delQuery.select === 'function') {
        delQuery = delQuery.select('id');
      }

      const { data, error } = await delQuery;

      if (error) {
        if (isNonRetryableError(error)) {
          const permDel: MutateResult = {
            success: false,
            queued: false,
            permanentError: true,
            error: error.message,
          };
          recordSyncOutcome(table, recordId, permDel);
          return permDel;
        }
        const q = tryEnqueueMutation({
          kind: 'soft_delete',
          table,
          recordId,
          deletedByStaffId: staffUuid,
        });
        return {
          success: false,
          queued: q.queued,
          blockedByCapacity: q.blockedByCapacity,
          error: q.blockedByCapacity ? q.error : error.message,
        };
      }
      if (Array.isArray(data) && data.length === 0) {
        const zeroDelRes: MutateResult = {
          success: false,
          queued: false,
          permanentError: true,
          error: 'ROW_NOT_FOUND_OR_RLS_DENIED',
        };
        recordSyncOutcome(table, recordId, zeroDelRes);
        return zeroDelRes;
      }
      invalidateKnownServerVersion(table, recordId);
      const okDel: MutateResult = { success: true, queued: false };
      recordSyncOutcome(table, recordId, okDel);
      return okDel;
    } catch (err: any) {
      if (isNonRetryableError(err)) {
        const permCatch: MutateResult = {
          success: false,
          queued: false,
          permanentError: true,
          error: formatPostgresDomainError(err, 'Validation or permission error'),
        };
        recordSyncOutcome(table, recordId, permCatch);
        return permCatch;
      }
      const q = tryEnqueueMutation({
        kind: 'soft_delete',
        table,
        recordId,
        deletedByStaffId: staffUuid,
      });
      return {
        success: false,
        queued: q.queued,
        blockedByCapacity: q.blockedByCapacity,
        error: q.blockedByCapacity ? q.error : err?.message || 'Network exception',
      };
    }
    })();
    if (isApplyingUndoContext()) {
      trackUndoDbPromise(table, toValidUuid(id), promise);
    }
    return promise;
  },

  async rpcOrQueue<T = any>(
    fn: string,
    args: Record<string, any>,
    conflictOptions?: {
      table: string;
      recordId: string;
      versionColumn?: string;
      expectedVersion?: number;
      entityType?: string;
      entityLabel?: string;
      branchId?: string;
      category?: BusinessCategory;
      idempotencyKey?: string;
      localData?: Record<string, any>;
      onApplyResolution?: ConcurrencyConflictEvent['onApplyResolution'];
    }
  ): Promise<{
    success: boolean;
    data?: T;
    queued: boolean;
    blockedByCapacity?: boolean;
    permanentError?: boolean;
    conflict?: boolean;
    serverData?: Record<string, any> | null;
    error?: string;
  }> {
    const promise = (async () => {
    if (isPhase2_5RpcQuarantined(fn) || isPhase2_5TableQuarantined(conflictOptions?.table)) {
      return { success: false, queued: false, permanentError: true, error: 'PHASE2_5_QUARANTINED' };
    }
    const branchId = conflictOptions?.branchId || (args?.p_branch_id ? String(args.p_branch_id) : undefined);
    const idempotencyKey = conflictOptions?.idempotencyKey || generateIdempotencyKey('rpc');
    const client = getSupabaseClient();
    if (!client || !isSupabaseConfigured() || !isEffectiveOnline()) {
      const q = tryEnqueueMutation({
        kind: 'rpc',
        fn,
        args,
        branchId,
        category: conflictOptions?.category,
        idempotencyKey,
        table: conflictOptions?.table,
        recordId: conflictOptions?.recordId,
        expectedVersion: conflictOptions?.expectedVersion,
        versionColumn: conflictOptions?.versionColumn,
        entityType: conflictOptions?.entityType,
        entityLabel: conflictOptions?.entityLabel,
      });
      return { success: false, queued: q.queued, blockedByCapacity: q.blockedByCapacity, error: q.error };
    }

    if (getDevNetworkMode() === 'slow_3g') {
      await new Promise((r) => setTimeout(r, 1100));
    }

    const handleRpcConflict = async (errObj: any) => {
      let serverData: Record<string, any> | null = null;
      if (conflictOptions?.table && conflictOptions?.recordId) {
        serverData = await fetchServerRowForConflict(
          client,
          conflictOptions.table,
          toValidUuid(conflictOptions.recordId)
        );
        const versionCol = conflictOptions.versionColumn || 'version';
        const expectedVer = Number(conflictOptions.expectedVersion ?? 1);
        const serverVer = Number(serverData?.[versionCol] ?? expectedVer + 1);
        emitConcurrencyConflict({
          id: `conflict_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          table: conflictOptions.table,
          recordId: toValidUuid(conflictOptions.recordId),
          entityType: conflictOptions.entityType,
          entityLabel: conflictOptions.entityLabel,
          expectedVersion: expectedVer,
          serverVersion: serverVer,
          localData: conflictOptions.localData || args,
          serverData,
          versionColumn: versionCol,
          detectedAt: new Date().toISOString(),
          onApplyResolution: conflictOptions.onApplyResolution,
        });
      }
      return {
        success: false,
        queued: false,
        conflict: true,
        serverData,
        error: errObj?.message || 'CONFLICT_STALE_VERSION',
      };
    };

    try {
      const { data, error } = await (client as any).rpc(fn, args);
      if (error) {
        if (isStaleVersionError(error)) {
          return await handleRpcConflict(error);
        }
        if (isNonRetryableError(error)) {
          const permRpc: MutateResult = {
            success: false,
            queued: false,
            permanentError: true,
            error: formatPostgresDomainError(error, 'RPC rejected by database rules'),
          };
          recordSyncOutcome(conflictOptions?.table || fn, conflictOptions?.recordId, permRpc);
          return permRpc;
        }
        const q = tryEnqueueMutation({
          kind: 'rpc',
          fn,
          args,
          branchId,
          category: conflictOptions?.category,
          idempotencyKey,
          table: conflictOptions?.table,
          recordId: conflictOptions?.recordId,
          expectedVersion: conflictOptions?.expectedVersion,
          versionColumn: conflictOptions?.versionColumn,
          entityType: conflictOptions?.entityType,
          entityLabel: conflictOptions?.entityLabel,
        });
        return {
          success: false,
          queued: q.queued,
          blockedByCapacity: q.blockedByCapacity,
          error: q.blockedByCapacity ? q.error : error.message,
        };
      }
      const okRpc = { success: true, data, queued: false };
      recordSyncOutcome(conflictOptions?.table || fn, conflictOptions?.recordId, okRpc);
      return okRpc;
    } catch (err: any) {
      if (isStaleVersionError(err)) {
        return await handleRpcConflict(err);
      }
      if (isNonRetryableError(err)) {
        const permCatchRpc: MutateResult = {
          success: false,
          queued: false,
          permanentError: true,
          error: err?.message || 'RPC rejected by database rules',
        };
        recordSyncOutcome(conflictOptions?.table || fn, conflictOptions?.recordId, permCatchRpc);
        return permCatchRpc;
      }
      const q = tryEnqueueMutation({
        kind: 'rpc',
        fn,
        args,
        branchId,
        category: conflictOptions?.category,
        idempotencyKey,
        table: conflictOptions?.table,
        recordId: conflictOptions?.recordId,
        expectedVersion: conflictOptions?.expectedVersion,
        versionColumn: conflictOptions?.versionColumn,
        entityType: conflictOptions?.entityType,
        entityLabel: conflictOptions?.entityLabel,
      });
      return {
        success: false,
        queued: q.queued,
        blockedByCapacity: q.blockedByCapacity,
        error: q.blockedByCapacity ? q.error : err?.message || 'Network exception',
      };
    }
    })();
    if (isApplyingUndoContext()) {
      trackUndoDbPromise(conflictOptions?.table || fn, conflictOptions?.recordId, promise);
    }
    return promise;
  },

  flushQueue: flushOfflineQueue,
};
