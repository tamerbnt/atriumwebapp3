import type { BusinessCategory } from '../../types/index';
import { getSupabaseClient, isSupabaseConfigured } from './client';
import { isPhase2_5RpcQuarantined, isPhase2_5TableQuarantined } from '../../config/featureFlags';
import { publishTabSyncEvent, subscribeTabSyncEvents, withLeaderLock } from './tabLeader';
import {
  getDevNetworkMode,
  isEffectiveOnline,
  registerQueueFlushScheduler,
  setQueueSyncProgress,
  updateQueueMetrics,
} from './syncStatusStore';
import {
  canAttemptBackendRequest,
  extractBackendErrorCode,
  isTransientBackendOverloadError,
  recordBackendFailure,
} from './backendCircuitBreaker';
export { generateIdempotencyKey } from './syncStatusStore';

export type OfflineMutationKind = 'upsert' | 'update' | 'soft_delete' | 'restore' | 'rpc';

export interface OfflineMutationItem {
  id: string;
  kind: OfflineMutationKind;
  table?: string;
  fn?: string;
  payload?: Record<string, any>;
  args?: Record<string, any>;
  recordId?: string;
  branchId?: string;
  category?: BusinessCategory;
  idempotencyKey?: string;
  deletedByStaffId?: string | null;
  onConflict?: string;
  expectedVersion?: number;
  versionColumn?: string;
  entityType?: string;
  entityLabel?: string;
  dependsOnId?: string;
  enqueuedAt: string;
  attempts: number;
  lastError?: string;
  nextRetryAt?: string;
}

export interface QuarantinedMutationItem extends OfflineMutationItem {
  quarantinedAt: string;
  quarantineReason: 'max_attempts' | 'non_retryable_error';
  errorCode?: string;
}

export class OfflineQueueCapacityError extends Error {
  public readonly code = 'QUEUE_AT_CAPACITY' as const;
  public readonly pendingCount: number;
  public readonly maxCapacity: number;

  constructor(pendingCount: number, maxCapacity = MAX_QUEUE_SIZE) {
    super(
      `QUEUE_AT_CAPACITY: Offline sync queue is full (${pendingCount}/${maxCapacity}). Sync online or export your queue before making new changes.`
    );
    this.name = 'OfflineQueueCapacityError';
    this.pendingCount = pendingCount;
    this.maxCapacity = maxCapacity;
  }
}

export class OfflineQueueQuarantinedError extends Error {
  public readonly code = 'PHASE2_5_QUARANTINED' as const;
  public readonly target: string;

  constructor(target: string) {
    super(`PHASE2_5_QUARANTINED: Mutation targeting "${target}" is blocked while Phase 2-5 features are quarantined.`);
    this.name = 'OfflineQueueQuarantinedError';
    this.target = target;
  }
}

export interface OfflineReplayConflict {
  item: OfflineMutationItem;
  serverData: Record<string, any> | null;
  serverVersion: number;
}

export interface OfflineQueueAlert {
  type: 'near_capacity' | 'at_capacity' | 'item_quarantined';
  pendingCount: number;
  quarantinedCount: number;
  item?: OfflineMutationItem | QuarantinedMutationItem;
}

export interface OfflineQueueStatus {
  pendingCount: number;
  quarantinedCount: number;
  maxCapacity: number;
  warnThreshold: number;
  isNearCapacity: boolean;
  isAtCapacity: boolean;
  nextRetryAt: string | null;
}

export interface FlushOfflineQueueOptions {
  ignoreBackoff?: boolean;
  nowMs?: number;
  branchId?: string;
}

let activeBranchIdGetter: (() => string | undefined) | null = null;
export function registerOfflineQueueBranchGetter(getter: () => string | undefined): void {
  activeBranchIdGetter = getter;
}

export const QUEUE_STORAGE_KEY = 'atrium_offline_mutation_queue_v1';
export const QUARANTINE_STORAGE_KEY = 'atrium_offline_quarantine_v1';
export const MAX_RETRY_ATTEMPTS = 5;
export const WARN_QUEUE_SIZE = 200;
export const MAX_QUEUE_SIZE = 500;
export const BASE_BACKOFF_MS = 2_000;
export const MAX_BACKOFF_MS = 60_000;

const NON_RETRYABLE_SQL_CODES = new Set([
  '22P02', // invalid_text_representation
  '22003', // numeric_value_out_of_range
  '23502', // not_null_violation
  '23503', // foreign_key_violation
  '23505', // unique_violation
  '23514', // check_violation
  '42501', // insufficient_privilege / RLS
  'PGRST202', // missing RPC / signature mismatch
  'PGRST204', // unknown column
]);

export type PostgresDomainErrorCode =
  | 'RENTAL_DOUBLE_BOOKING'
  | 'DAR_WITHHOLDING'
  | 'WITHHOLDING_LOCK'
  | 'ANRH_QUOTA_EXCEEDED'
  | 'TANK_TEMP_BREACH'
  | 'CONFLICT_STALE_VERSION'
  | 'DOMAIN_RULE_REJECTED';

export interface DecodedPostgresDomainError {
  domainCode: PostgresDomainErrorCode;
  sqlCode: string;
  rawMessage: string;
  userMessage: string;
  isNonRetryable: boolean;
}

/**
 * Dependency priority tiers ensure parent rows sync before child rows or RPCs.
 * Lower numbers flush first.
 */
const TABLE_REPLAY_PRIORITY: Record<string, number> = {
  businesses: 10,
  branches: 12,
  business_configs: 14,
  document_numbering_series: 15,
  category_formules: 15,
  category_promotions: 15,
  promotion_redemptions: 45,
  staff: 16,
  gym_plans: 18,
  gym_members: 20,
  members: 20,
  gym_schedule_events: 22,
  edu_courses: 18,
  edu_classrooms: 18,
  edu_cohorts: 20,
  edu_students: 20,
  edu_enrollments: 25,
  edu_sessions: 24,
  freelance_clients: 20,
  freelance_projects: 24,
  freelance_auto_entrepreneur_configs: 18,
  freelance_contract_templates: 18,
  freelance_active_timers: 25,
  freelance_client_contracts: 26,
  freelance_translation_registers: 30,
  freelance_photo_shoots: 30,
  freelance_time_logs: 40,
  freelance_proposals: 40,
  freelance_expenses: 40,
  freelance_invoices: 42,
  re_properties: 20,
  re_tenants: 20,
  re_leases: 24,
  pos_products: 20,
  pos_floor_tables: 21,
  pos_cash_sessions: 22,
  raw_materials: 20,
  mfg_boms: 22,
  staff_payroll_runs: 24,
  // Child / transaction entities
  gym_check_ins: 40,
  gym_walk_in_tickets: 40,
  gym_class_enrollments: 40,
  edu_attendance: 40,
  edu_grades: 40,
  edu_certificates: 42,
  edu_admissions: 22,
  edu_parent_communications: 41,
  edu_vacataire_logs: 42,
  edu_driving_logs: 41,
  edu_k12_services: 40,
  pos_optical_prescriptions: 38,
  pos_kitchen_orders: 39,
  pos_sales: 40,
  pos_cash_movements: 42,
  pos_customer_credit_entries: 43,
  pos_z_reports: 45,
  rental_units: 20,
  rental_renters: 20,
  rental_pricing_rules: 21,
  rental_contract_templates: 21,
  rental_coworking_subscriptions: 25,
  rental_bookings: 40,
  rental_asset_check_logs: 43,
  rental_security_deposits: 44,
  re_inspections: 42,
  mfg_workstations: 19,
  mfg_raw_materials: 20,
  mfg_bom_recipes: 22,
  mfg_bom_ingredients: 24,
  mfg_machine_maintenance: 32,
  mfg_cutting_plans: 34,
  mfg_orders: 40,
  mfg_workstation_logs: 41,
  mfg_material_vouchers: 42,
  mfg_qc_inspections: 43,
  mfg_ncr_records: 44,
  mfg_finished_goods: 44,
  mfg_alerts: 45,
  mfg_piece_rate_entries: 45,
  staff_attendance_logs: 40,
  staff_salary_advances: 40,
  staff_payroll_slips: 46,
  unified_documents: 35,
  unified_payments: 41,
  unified_payment_allocations: 42,
  scf_chart_of_accounts: 15,
  scf_fiscal_years: 16,
  scf_accounting_periods: 17,
  journal_entries: 44,
  journal_lines: 45,
  scf_posting_failures: 47,
  crm_message_templates: 18,
  crm_parties: 19,
  salon_clients: 20,
  pos_customers: 20,
  garage_clients: 20,
  logistics_clients: 20,
  mfg_clients: 20,
  contractor_clients: 20,
  agri_clients: 20,
  crm_party_links: 26,
  crm_party_relationships: 27,
  crm_credentials: 28,
  crm_party_notes: 38,
  crm_follow_up_tasks: 39,
  crm_wallets: 40,
  crm_communication_logs: 43,
  scan_audit_events: 49,
  reminder_quiet_hours_configs: 16,
  reminder_rules: 19,
  reminder_delivery_logs: 44,
  wms_bins: 23,
  wms_unit_conversions: 24,
  wms_reorder_rules: 25,
  wms_stock_lots: 26,
  wms_serial_numbers: 27,
  wms_cycle_counts: 36,
  wms_cycle_count_lines: 37,
  wms_stock_transfers: 38,
  wms_landed_cost_allocations: 41,
  wms_consignment_ledger: 42,
  import_column_mappings: 20,
  import_jobs: 48,
  rbac_role_permissions: 15,
  security_workspace_policies: 16,
  data_protection_consents: 35,
  data_subject_requests: 39,
  platform_approval_rules: 16,
  platform_custom_fields: 17,
  platform_print_templates: 17,
  platform_api_keys: 18,
  platform_webhooks: 18,
  platform_approval_requests: 39,
  platform_attachments: 40,
  platform_webhook_deliveries: 45,
  bi_kpi_definitions: 21,
  bi_saved_reports: 26,
  bi_report_snapshots: 52,
  gym_member_freeze_logs: 41,
  gym_trainer_commissions: 43,
  salon_workstations: 18,
  salon_services: 18,
  salon_chair_stations: 21,
  salon_stylist_schedules: 22,
  salon_prepaid_packages: 25,
  salon_gift_cards: 25,
  salon_appointments: 30,
  salon_sales: 40,
  salon_sale_items: 41,
  salon_hammam_sessions: 40,
  salon_consent_forms: 42,
  salon_loyalty_ledger: 44,
  salon_stylist_payouts: 45,
  pm_clients: 19,
  pm_projects: 20,
  pm_milestones: 24,
  pm_print_orders: 30,
  pm_bat_deliverables: 32,
  pm_expenses: 36,
  pm_timesheets: 38,
  pm_client_portal_reviews: 41,
  trading_price_lists: 20,
  trading_delivery_rounds: 32,
  trading_rep_commissions: 42,
  medical_staff: 16,
  medical_departments: 17,
  medical_patients: 20,
  medical_consumables: 22,
  medical_ngap_acts: 22,
  medical_appointments: 32,
  medical_consultations: 36,
  medical_chifa_bordereaux: 40,
  medical_invoices: 42,
  medical_doctor_payouts: 45,
  medical_cash_closures: 46,
  garage_staff: 16,
  garage_bays: 18,
  garage_suppliers: 19,
  garage_vehicles: 20,
  garage_fleet_contracts: 20,
  garage_parts: 22,
  garage_flat_rate_labor: 22,
  garage_detailing_packages: 22,
  garage_purchase_orders: 32,
  garage_work_orders: 34,
  garage_tire_storage: 36,
  garage_technician_time_logs: 38,
  garage_insurance_claims: 40,
  garage_inspection_pvs: 40,
  garage_invoices: 42,
  garage_tech_commissions: 44,
  re_staff: 16,
  re_clients: 20,
  re_leads: 21,
  re_syndic_buildings: 21,
  re_dev_programs: 21,
  re_mandates: 23,
  re_dev_lots: 25,
  re_student_beds: 25,
  re_visits: 32,
  re_vacation_stays: 34,
  re_sales: 36,
  re_maintenance_tickets: 38,
  re_rent_schedules: 40,
  re_syndic_fund_calls: 40,
  re_syndic_assemblies: 41,
  re_owner_ledger: 42,
  re_agent_commissions: 44,
  legal_staff: 16,
  legal_holiday_calendars: 17,
  legal_doc_templates: 18,
  legal_clients: 20,
  legal_matters: 22,
  legal_client_ledgers: 26,
  legal_hearings: 32,
  legal_deadlines: 33,
  legal_escrow_accounts: 34,
  legal_bailiff_acts: 35,
  legal_arbitration_timelines: 35,
  legal_time_entries: 36,
  legal_disbursements: 37,
  legal_escrow_movements: 40,
  legal_invoices: 42,
  legal_cash_receipts: 43,
  legal_documents: 44,
  logistics_staff: 16,
  logistics_wilaya_tariffs: 17,
  logistics_fleet: 18,
  logistics_drivers: 19,
  logistics_merchants: 20,
  logistics_carrier_integrations: 22,
  logistics_courier_bags: 25,
  logistics_parcels: 28,
  logistics_parcel_events: 34,
  logistics_delivery_pods: 36,
  logistics_discharges: 38,
  logistics_remittances: 40,
  logistics_driver_payouts: 42,
  logistics_vehicle_logs: 42,
  logistics_merchant_fee_invoices: 43,
  logistics_freight_waybills: 36,
  logistics_moving_quotes: 36,
  logistics_cold_chain_logs: 38,
  logistics_customs_dossiers: 38,
  logistics_towing_dispatches: 38,
  btp_staff: 16,
  btp_subcontractors: 18,
  btp_projects: 20,
  btp_tenders: 21,
  btp_materials: 22,
  btp_equipment: 22,
  btp_boq_items: 24,
  btp_avenants: 26,
  btp_bank_guarantees: 28,
  btp_planning_tasks: 29,
  btp_material_requisitions: 32,
  btp_daily_logs: 34,
  btp_concrete_pours: 35,
  btp_safety_incidents: 36,
  btp_daily_worker_payrolls: 37,
  btp_cacobatph_dossiers: 38,
  btp_subcontract_claims: 40,
  btp_decomptes: 42,
  btp_quick_quotes: 43,
  agri_staff: 16,
  agri_parcels: 20,
  agri_stock_items: 22,
  agri_cold_storage: 22,
  agri_livestock: 22,
  agri_crop_cycles: 24,
  agri_trade_batches: 26,
  agri_herd_health_events: 32,
  agri_irrigation_schedules: 34,
  agri_treatments: 36,
  agri_stock_movements: 38,
  agri_milking_logs: 40,
  agri_harvests: 42,
  agri_sales: 43,
  logistics_tickets: 44,
  teams: 18,
  team_members: 20,
  task_types: 18,
  task_recurrences: 22,
  tasks: 28,
  task_assignees: 30,
  task_checklist_items: 32,
  task_comments: 34,
  task_saved_filters: 22,
  automation_rules: 20,
  notifications: 30,
  notification_prefs: 20,
  sites: 20,
  site_settings: 22,
  site_domains: 23,
  site_versions: 24,
  site_assets: 25,
  site_items: 26,
  site_catalog_items: 27,
  site_showcase: 28,
  site_submissions: 35,
  reward_policies: 15,
  reward_programs: 18,
  reward_tiers: 19,
  reward_rules: 20,
  reward_wallets: 25,
  reward_vouchers: 28,
  reward_events: 38,
  reward_redemptions: 40,
  reward_ledger_entries: 42,
  reward_referrals: 44,
  immutable_audit_logs: 50,
};

let memoryFallbackQueue: OfflineMutationItem[] = [];
let memoryFallbackQuarantine: QuarantinedMutationItem[] = [];
let scheduledBackoffTimer: ReturnType<typeof setTimeout> | null = null;

export interface ReconciledMutationEvent {
  table?: string;
  recordId?: string;
  newVersion?: number;
  updatedAt: string;
}

const replayConflictListeners = new Set<(conflict: OfflineReplayConflict) => void>();
const queueAlertListeners = new Set<(alert: OfflineQueueAlert) => void>();
const reconciledListeners = new Set<(event: ReconciledMutationEvent) => void>();

export function registerReconciledMutationListener(
  listener: (event: ReconciledMutationEvent) => void
): () => void {
  reconciledListeners.add(listener);
  return () => {
    reconciledListeners.delete(listener);
  };
}

export function emitReconciledMutation(event: ReconciledMutationEvent): void {
  reconciledListeners.forEach((fn) => {
    try {
      fn(event);
    } catch {
      // ignore listener errors
    }
  });
}

export function registerQueueConflictListener(
  listener: (conflict: OfflineReplayConflict) => void
): () => void {
  replayConflictListeners.add(listener);
  return () => {
    replayConflictListeners.delete(listener);
  };
}

export function registerQueueAlertListener(
  listener: (alert: OfflineQueueAlert) => void
): () => void {
  queueAlertListeners.add(listener);
  return () => {
    queueAlertListeners.delete(listener);
  };
}

function emitQueueAlert(alert: OfflineQueueAlert): void {
  queueAlertListeners.forEach((fn) => {
    try {
      fn(alert);
    } catch {
      // ignore listener errors
    }
  });
}

export function isStaleVersionError(err: any): boolean {
  if (!err) return false;
  const code = String(err.code || err.sqlstate || '');
  const msg = String(err.message || err.details || err || '');
  return (
    code === '40001' ||
    msg.includes('CONFLICT_STALE_VERSION') ||
    msg.includes('stale version') ||
    msg.includes('stale row_version')
  );
}

export function decodePostgresDomainError(err: any): DecodedPostgresDomainError | null {
  if (!err) return null;
  const sqlCode = String(err.code || err.sqlstate || '');
  const rawMessage = String(err.message || err.details || err.hint || err || '');
  const upper = rawMessage.toUpperCase();

  if (isStaleVersionError(err)) {
    return {
      domainCode: 'CONFLICT_STALE_VERSION',
      sqlCode,
      rawMessage,
      userMessage: 'Record modified by another session. Refresh and resolve version conflict.',
      isNonRetryable: false,
    };
  }

  if (upper.includes('RENTAL_DOUBLE_BOOKING') || upper.includes('OVERLAPPING_RENTAL')) {
    return {
      domainCode: 'RENTAL_DOUBLE_BOOKING',
      sqlCode: sqlCode || 'P0001',
      rawMessage,
      userMessage: 'Booking dates overlap an existing active reservation for this unit.',
      isNonRetryable: true,
    };
  }

  if (upper.includes('DAR') || upper.includes('PRE_HARVEST') || upper.includes('DELAI AVANT RECOLTE')) {
    return {
      domainCode: 'DAR_WITHHOLDING',
      sqlCode: sqlCode || 'P0001',
      rawMessage,
      userMessage: 'Harvest blocked: mandatory pre-harvest withholding period (DAR) has not elapsed.',
      isNonRetryable: true,
    };
  }

  if (upper.includes('WITHHOLDING') || upper.includes('MILK_WITHHOLD') || upper.includes('DELAI_ATTENTE')) {
    return {
      domainCode: 'WITHHOLDING_LOCK',
      sqlCode: sqlCode || 'P0001',
      rawMessage,
      userMessage: 'Operation blocked: livestock antibiotic/treatment withholding period is still active.',
      isNonRetryable: true,
    };
  }

  if (upper.includes('ANRH') || upper.includes('WATER_QUOTA') || upper.includes('IRRIGATION_QUOTA')) {
    return {
      domainCode: 'ANRH_QUOTA_EXCEEDED',
      sqlCode: sqlCode || 'P0001',
      rawMessage,
      userMessage: 'Irrigation blocked: ANRH annual parcel water quota has been exceeded.',
      isNonRetryable: true,
    };
  }

  if (upper.includes('TANK_TEMP') || upper.includes('COLD_CHAIN_BREACH')) {
    return {
      domainCode: 'TANK_TEMP_BREACH',
      sqlCode: sqlCode || 'P0001',
      rawMessage,
      userMessage: 'Cold-chain threshold violated: tank temperature is outside safe limits.',
      isNonRetryable: true,
    };
  }

  if (sqlCode === 'P0001' || sqlCode === 'P0002' || sqlCode === 'P0003') {
    return {
      domainCode: 'DOMAIN_RULE_REJECTED',
      sqlCode,
      rawMessage,
      userMessage: rawMessage || 'Database business rule rejected this operation.',
      isNonRetryable: true,
    };
  }

  return null;
}

export function formatPostgresDomainError(err: any, fallback = 'Database rule rejected mutation'): string {
  const decoded = decodePostgresDomainError(err);
  if (decoded) {
    return `${decoded.domainCode}: ${decoded.userMessage}`;
  }
  return String(err?.message || err?.details || fallback);
}

export function isNonRetryableError(err: any): boolean {
  if (!err) return false;
  if (isStaleVersionError(err)) return false;
  const code = String(err.code || err.sqlstate || '');
  if (NON_RETRYABLE_SQL_CODES.has(code)) return true;
  const decoded = decodePostgresDomainError(err);
  if (decoded?.isNonRetryable) return true;
  const status = Number(err.status || err.statusCode || 0);
  if (status >= 400 && status < 500 && status !== 408 && status !== 409 && status !== 429) {
    return true;
  }
  return false;
}

export function computeBackoffMs(attempts: number): number {
  const safeAttempt = Math.max(1, attempts);
  return Math.min(MAX_BACKOFF_MS, BASE_BACKOFF_MS * Math.pow(2, safeAttempt - 1));
}

function hasLocalStorage(): boolean {
  try {
    return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
  } catch {
    return false;
  }
}

function readJsonArray<T>(key: string, fallbackRef: () => T[]): T[] {
  if (!hasLocalStorage()) return fallbackRef();
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeJsonArray<T>(key: string, items: T[], setFallback: (v: T[]) => void): void {
  setFallback(items);
  if (!hasLocalStorage()) return;
  try {
    window.localStorage.setItem(key, JSON.stringify(items));
  } catch {
    // Fallback already updated in memory
  }
}

function computePendingByBranch(items: OfflineMutationItem[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const item of items) {
    const b =
      item.branchId ||
      (item.payload?.branch_id ? String(item.payload.branch_id) : undefined) ||
      (item.args?.p_branch_id ? String(item.args.p_branch_id) : undefined) ||
      'global';
    counts[b] = (counts[b] || 0) + 1;
  }
  return counts;
}

export function syncOfflineQueueMetrics(): void {
  const q = readQueue();
  const quar = readQuarantine();
  updateQueueMetrics({
    pendingQueueCount: q.length,
    quarantinedCount: quar.length,
    pendingByBranch: computePendingByBranch(q),
  });
}

export function scheduleNextQueueFlush(explicitDelayMs?: number): void {
  if (typeof window === 'undefined') return;
  if (scheduledBackoffTimer !== null) {
    clearTimeout(scheduledBackoffTimer);
    scheduledBackoffTimer = null;
  }

  const queue = readQueue();
  if (queue.length === 0) return;
  if (!isEffectiveOnline() || !isSupabaseConfigured()) return;
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;

  let delayMs = explicitDelayMs ?? 0;
  if (explicitDelayMs === undefined) {
    const now = Date.now();
    let earliest = Infinity;
    for (const item of queue) {
      if (!item.nextRetryAt) {
        earliest = now + 250;
        break;
      }
      const parsed = Date.parse(item.nextRetryAt);
      if (Number.isFinite(parsed) && parsed < earliest) earliest = parsed;
    }
    if (!Number.isFinite(earliest)) return;
    delayMs = Math.max(150, earliest - now);
  }

  scheduledBackoffTimer = setTimeout(() => {
    scheduledBackoffTimer = null;
    if (!isEffectiveOnline()) return;
    const activeBranchId = activeBranchIdGetter?.();
    void flushOfflineQueue(activeBranchId ? { branchId: activeBranchId } : undefined).catch(() => {});
  }, delayMs);
}

registerQueueFlushScheduler((delayMs) => scheduleNextQueueFlush(delayMs));

function readQueue(): OfflineMutationItem[] {
  return readJsonArray<OfflineMutationItem>(QUEUE_STORAGE_KEY, () => memoryFallbackQueue);
}

function writeQueue(items: OfflineMutationItem[]): void {
  writeJsonArray(QUEUE_STORAGE_KEY, items, (v) => {
    memoryFallbackQueue = v;
  });
  updateQueueMetrics({
    pendingQueueCount: items.length,
    quarantinedCount: readQuarantine().length,
    pendingByBranch: computePendingByBranch(items),
  });
  publishTabSyncEvent('queue_updated', QUEUE_STORAGE_KEY, { count: items.length });
  if (items.length > 0) {
    scheduleNextQueueFlush();
  }
}

function readQuarantine(): QuarantinedMutationItem[] {
  return readJsonArray<QuarantinedMutationItem>(QUARANTINE_STORAGE_KEY, () => memoryFallbackQuarantine);
}

function writeQuarantine(items: QuarantinedMutationItem[]): void {
  writeJsonArray(QUARANTINE_STORAGE_KEY, items, (v) => {
    memoryFallbackQuarantine = v;
  });
  updateQueueMetrics({
    pendingQueueCount: readQueue().length,
    quarantinedCount: items.length,
    pendingByBranch: computePendingByBranch(readQueue()),
  });
  publishTabSyncEvent('quarantine_updated', QUARANTINE_STORAGE_KEY, { count: items.length });
}

export function subscribeOfflineQueueChanges(
  listener: (kind: 'queue' | 'quarantine') => void
): () => void {
  return subscribeTabSyncEvents((ev) => {
    if (ev.topic === 'queue_updated' || ev.storageKey === QUEUE_STORAGE_KEY) {
      listener('queue');
    } else if (ev.topic === 'quarantine_updated' || ev.storageKey === QUARANTINE_STORAGE_KEY) {
      listener('quarantine');
    }
  });
}

export function getQueuedMutations(): OfflineMutationItem[] {
  return readQueue();
}

export function getQuarantinedMutations(): QuarantinedMutationItem[] {
  return readQuarantine();
}

export function getOfflineQueueCount(): number {
  return readQueue().length;
}

export function getOfflineQueueStatus(): OfflineQueueStatus {
  const queue = readQueue();
  const quarantine = readQuarantine();
  const pendingCount = queue.length;
  const quarantinedCount = quarantine.length;
  const retryTimes = queue
    .map((q) => q.nextRetryAt)
    .filter((v): v is string => Boolean(v))
    .sort();
  return {
    pendingCount,
    quarantinedCount,
    maxCapacity: MAX_QUEUE_SIZE,
    warnThreshold: WARN_QUEUE_SIZE,
    isNearCapacity: pendingCount >= WARN_QUEUE_SIZE,
    isAtCapacity: pendingCount >= MAX_QUEUE_SIZE,
    nextRetryAt: retryTimes[0] ?? null,
  };
}

export function clearOfflineQueue(): void {
  writeQueue([]);
}

export function clearQuarantinedMutations(): void {
  writeQuarantine([]);
}

export function retryQuarantinedMutation(id: string): OfflineMutationItem | null {
  const queue = readQueue();
  const quarantine = readQuarantine();
  if (queue.length >= MAX_QUEUE_SIZE) {
    emitQueueAlert({
      type: 'at_capacity',
      pendingCount: queue.length,
      quarantinedCount: quarantine.length,
    });
    throw new OfflineQueueCapacityError(queue.length, MAX_QUEUE_SIZE);
  }
  const idx = quarantine.findIndex((q) => q.id === id);
  if (idx === -1) return null;
  const target = quarantine[idx];
  const rest = quarantine.filter((q) => q.id !== id);
  writeQuarantine(rest);

  const { quarantinedAt: _qa, quarantineReason: _qr, errorCode: _ec, ...base } = target;
  const requeued: OfflineMutationItem = {
    ...base,
    attempts: 0,
    nextRetryAt: undefined,
    lastError: undefined,
  };
  queue.push(requeued);
  writeQueue(queue);
  return requeued;
}

export function dismissQuarantinedMutation(id: string): boolean {
  const quarantine = readQuarantine();
  const next = quarantine.filter((q) => q.id !== id);
  if (next.length === quarantine.length) return false;
  writeQuarantine(next);
  return true;
}

export function exportOfflineQueueSnapshot(): {
  exportedAt: string;
  pendingCount: number;
  quarantinedCount: number;
  pending: OfflineMutationItem[];
  quarantined: QuarantinedMutationItem[];
} {
  const pending = readQueue();
  const quarantined = readQuarantine();
  return {
    exportedAt: new Date().toISOString(),
    pendingCount: pending.length,
    quarantinedCount: quarantined.length,
    pending,
    quarantined,
  };
}

export function cancelQueuedMutations(
  table: string,
  recordId: string,
  kinds?: OfflineMutationKind[]
): number {
  const queue = readQueue();
  const next = queue.filter((q) => {
    const matchesTable = q.table === table;
    const matchesRecord = q.recordId === recordId || q.payload?.id === recordId;
    const matchesKind = !kinds || kinds.includes(q.kind);
    return !(matchesTable && matchesRecord && matchesKind);
  });
  const removed = queue.length - next.length;
  if (removed > 0) {
    writeQueue(next);
  }
  return removed;
}

function computeMutationDedupKey(mutation: {
  table?: string;
  onConflict?: string;
  recordId?: string;
  payload?: Record<string, any>;
}): string | null {
  if (!mutation.table) return null;
  if (mutation.onConflict && mutation.payload) {
    const cols = mutation.onConflict
      .split(',')
      .map((c) => c.trim())
      .filter(Boolean);
    if (cols.length > 0) {
      const vals = cols.map((c) => mutation.payload?.[c]);
      if (vals.every((v) => v !== undefined && v !== null && String(v) !== '')) {
        return `conflict:${cols.join(',')}:${vals.map((v) => String(v)).join('|')}`;
      }
    }
  }
  const targetId = mutation.recordId || mutation.payload?.id;
  return targetId ? `id:${String(targetId)}` : null;
}

export function enqueueMutation(
  mutation: Omit<OfflineMutationItem, 'id' | 'enqueuedAt' | 'attempts'>
): OfflineMutationItem {
  if (isPhase2_5TableQuarantined(mutation.table)) {
    throw new OfflineQueueQuarantinedError(mutation.table || 'unknown_table');
  }
  if (mutation.kind === 'rpc' && isPhase2_5RpcQuarantined(mutation.fn)) {
    throw new OfflineQueueQuarantinedError(mutation.fn || 'unknown_rpc');
  }

  const queue = readQueue();
  const targetId = mutation.recordId || mutation.payload?.id;

  let mergedPayload = mutation.payload;
  let preservedExpectedVersion = mutation.expectedVersion;
  let preservedDependsOnId = mutation.dependsOnId;
  if (mutation.kind === 'update' && targetId && mutation.table) {
    const prevUpdate = queue.find(
      (q) =>
        q.kind === 'update' &&
        q.table === mutation.table &&
        (q.recordId === targetId || q.payload?.id === targetId)
    );
    if (prevUpdate?.payload) {
      mergedPayload = { ...prevUpdate.payload, ...mutation.payload };
    }
    if (preservedExpectedVersion === undefined && prevUpdate?.expectedVersion !== undefined) {
      preservedExpectedVersion = prevUpdate.expectedVersion;
    }
    if (!preservedDependsOnId && prevUpdate?.dependsOnId) {
      preservedDependsOnId = prevUpdate.dependsOnId;
    }
  }

  const item: OfflineMutationItem = {
    ...mutation,
    payload: mergedPayload,
    expectedVersion: preservedExpectedVersion,
    dependsOnId: preservedDependsOnId,
    id: `mut_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    enqueuedAt: new Date().toISOString(),
    attempts: 0,
  };

  // Deduplicate identical upsert / update / soft_delete for the same table + conflict key / record id so queue stays compact
  const incomingDedupKey = computeMutationDedupKey(item);
  const filtered =
    incomingDedupKey && item.table
      ? queue.filter(
          (q) =>
            !(
              q.table === item.table &&
              q.kind === item.kind &&
              (computeMutationDedupKey(q) === incomingDedupKey ||
                (Boolean(targetId) && (q.recordId === targetId || q.payload?.id === targetId)))
            )
        )
      : queue;

  // At 500 capacity: BLOCK new mutations visibly; never drop old mutations or overflow into quarantine.
  if (filtered.length >= MAX_QUEUE_SIZE) {
    emitQueueAlert({
      type: 'at_capacity',
      pendingCount: queue.length,
      quarantinedCount: readQuarantine().length,
      item,
    });
    throw new OfflineQueueCapacityError(queue.length, MAX_QUEUE_SIZE);
  }

  filtered.push(item);
  writeQueue(filtered);

  if (filtered.length >= WARN_QUEUE_SIZE) {
    emitQueueAlert({
      type: 'near_capacity',
      pendingCount: filtered.length,
      quarantinedCount: readQuarantine().length,
      item,
    });
  }

  return item;
}

export function canAcceptQueueAdditions(additionalDistinctSlots = 1): boolean {
  const queue = readQueue();
  if (queue.length + additionalDistinctSlots > MAX_QUEUE_SIZE) {
    emitQueueAlert({
      type: 'at_capacity',
      pendingCount: queue.length,
      quarantinedCount: readQuarantine().length,
    });
    return false;
  }
  return true;
}

function getKindPriority(kind: OfflineMutationKind): number {
  switch (kind) {
    case 'upsert':
      return 1;
    case 'update':
      return 2;
    case 'restore':
      return 3;
    case 'rpc':
      return 4;
    case 'soft_delete':
      return 5;
  }
}

function getItemReplayPriority(item: OfflineMutationItem): number {
  if (item.kind === 'rpc') {
    if (item.fn === 'issue_unified_document') return 356;
    if (item.fn === 'record_unified_payment_with_allocations') return 430;
    if (item.fn === 'transition_cheque_traite_status') return 440;
    if (item.fn === 'post_scf_journal_entry') return 450;
    if (item.fn === 'reverse_scf_journal_entry') return 460;
    if (item.fn === 'set_scf_period_status') return 175;
    if (item.fn === 'reconcile_scf_journal_lines') return 470;
    if (item.fn === 'approve_payroll_run') return 480;
    if (item.fn === 'merge_crm_parties') return 268;
    if (item.fn === 'record_crm_communication_attempt') return 435;
    if (item.fn === 'dispatch_reminder_idempotent') return 445;
    if (item.fn === 'mark_import_job_rolled_back') return 485;
    if (item.fn === 'process_data_subject_request') return 395;
    if (item.fn === 'cancel_and_promote_gym_class_enrollment') return 405;
    if (item.fn === 'edu_transfer_student_cohort_atomic') return 410;
    if (item.fn === 'edu_reissue_or_revoke_certificate') return 425;
    if (item.fn === 'edu_post_vacataire_hours_to_payroll') return 435;
    if (item.fn === 'medical_upsert_appointment_atomic') return 325;
    if (item.fn === 'medical_consume_supply_fefo') return 380;
    if (item.fn === 'medical_transmit_chifa_bordereau') return 415;
    if (item.fn === 'medical_settle_chifa_bordereau') return 420;
    if (item.fn === 'medical_issue_practitioner_payout') return 455;
    if (item.fn === 'medical_close_daily_cash') return 465;
    if (item.fn === 're_record_partial_rent_payment') return 412;
    if (item.fn === 're_apply_lease_indexation') return 365;
    if (item.fn === 'record_bi_report_snapshot') return 520;
    if (item.fn === 'log_sensitive_read_event') return 500;
    if (item.fn === 'agri_log_irrigation_guarded') return 350;
    if (item.fn === 'agri_consume_input_stock') return 385;
    if (item.fn === 'agri_record_milking_guarded') return 405;
    if (item.fn === 'cancel_salon_appointment_with_deposit') return 325;
    if (item.fn === 'redeem_salon_package_or_gift_card') return 350;
    if (item.fn === 'salon_checkout_appointment') return 405;
  }
  return (item.table ? TABLE_REPLAY_PRIORITY[item.table] ?? 35 : 48) * 10 + getKindPriority(item.kind);
}

export function sortQueueForReplay(queue: OfflineMutationItem[]): OfflineMutationItem[] {
  const byId = new Map(queue.map((q) => [q.id, q]));
  const getDepth = (item: OfflineMutationItem, seen = new Set<string>()): number => {
    if (!item.dependsOnId || seen.has(item.id)) return 0;
    seen.add(item.id);
    const parent = byId.get(item.dependsOnId);
    return parent ? 1 + getDepth(parent, seen) : 0;
  };

  return [...queue].sort((a, b) => {
    const depthDiff = getDepth(a) - getDepth(b);
    if (depthDiff !== 0) return depthDiff;

    const prioA = getItemReplayPriority(a);
    const prioB = getItemReplayPriority(b);
    if (prioA !== prioB) return prioA - prioB;

    return a.enqueuedAt.localeCompare(b.enqueuedAt);
  });
}

let activeFlushPromise: Promise<{
  processed: number;
  succeeded: number;
  failed: number;
  conflicts: number;
}> | null = null;

async function fetchLatestServerRow(
  client: any,
  table: string | undefined,
  recordId: string | undefined
): Promise<Record<string, any> | null> {
  if (!client || !table || !recordId) return null;
  try {
    const { data } = await client.from(table).select('*').eq('id', recordId).maybeSingle();
    return data ?? null;
  } catch {
    return null;
  }
}

function moveToQuarantine(
  item: OfflineMutationItem,
  reason: QuarantinedMutationItem['quarantineReason'],
  errorMsg: string,
  errorCode?: string
): void {
  const quarantine = readQuarantine();
  const entry: QuarantinedMutationItem = {
    ...item,
    lastError: errorMsg,
    quarantinedAt: new Date().toISOString(),
    quarantineReason: reason,
    errorCode,
  };
  quarantine.push(entry);
  writeQuarantine(quarantine);
  emitQueueAlert({
    type: 'item_quarantined',
    pendingCount: readQueue().length,
    quarantinedCount: quarantine.length,
    item: entry,
  });
}

export async function flushOfflineQueue(
  options: FlushOfflineQueueOptions = {}
): Promise<{
  processed: number;
  succeeded: number;
  failed: number;
  conflicts: number;
}> {
  if (activeFlushPromise) return activeFlushPromise;

  activeFlushPromise = withLeaderLock(
    'atrium:offline_queue_flush',
    async () => {
      const client = getSupabaseClient();
      const rawQueue = readQueue();

      if (!client || !isSupabaseConfigured() || rawQueue.length === 0 || !isEffectiveOnline()) {
        syncOfflineQueueMetrics();
        return { processed: 0, succeeded: 0, failed: 0, conflicts: 0 };
      }

      if (!canAttemptBackendRequest()) {
        syncOfflineQueueMetrics();
        return { processed: 0, succeeded: 0, failed: 0, conflicts: 0 };
      }

      if (getDevNetworkMode() === 'slow_3g') {
        await new Promise((r) => setTimeout(r, 900));
      }

      const orderedQueue = sortQueueForReplay(rawQueue);
      const nowMs = options.nowMs ?? Date.now();
      const targetBranchId = options.branchId?.trim() || undefined;
      const getItemBranchId = (item: OfflineMutationItem): string | undefined =>
        item.branchId ||
        (item.payload?.branch_id ? String(item.payload.branch_id) : undefined) ||
        (item.args?.p_branch_id ? String(item.args.p_branch_id) : undefined) ||
        undefined;
      const remaining: OfflineMutationItem[] = [];
      const failedIdsInCycle = new Set<string>();

      let processed = 0;
      let succeeded = 0;
      let failed = 0;
      let conflicts = 0;

      setQueueSyncProgress(true, { processed: 0, total: orderedQueue.length });

      try {
        for (let idx = 0; idx < orderedQueue.length; idx++) {
          const item = orderedQueue[idx];
          // Never replay another branch's queued mutations while scoped to targetBranchId
          const itemBranchId = getItemBranchId(item);
          if (targetBranchId && itemBranchId && itemBranchId !== targetBranchId) {
            failedIdsInCycle.add(item.id);
            remaining.push(item);
            continue;
          }

          // Never flush quarantined Phase 2-5 mutations while feature flag is OFF
          if (
            isPhase2_5TableQuarantined(item.table) ||
            (item.kind === 'rpc' && isPhase2_5RpcQuarantined(item.fn))
          ) {
            failedIdsInCycle.add(item.id);
            remaining.push(item);
            continue;
          }

          // Defer if parent dependency failed or is still pending in this flush cycle
          if (item.dependsOnId && failedIdsInCycle.has(item.dependsOnId)) {
            failedIdsInCycle.add(item.id);
            remaining.push(item);
            continue;
          }

          // Honor exponential backoff window unless explicitly overridden
          if (!options.ignoreBackoff && item.nextRetryAt) {
            const retryAtMs = Date.parse(item.nextRetryAt);
            if (Number.isFinite(retryAtMs) && retryAtMs > nowMs) {
              failedIdsInCycle.add(item.id);
              remaining.push(item);
              continue;
            }
          }

          processed += 1;
          setQueueSyncProgress(true, { processed, total: orderedQueue.length });

          try {
            let errorObj: any = null;
            let isConflict = false;
            let returnedVersion: number | undefined;
            const versionCol = item.versionColumn || 'version';
            const targetId = item.recordId || item.payload?.id;

            if (item.kind === 'upsert' && item.table && item.payload) {
              const upsertOp = (client as any)
                .from(item.table)
                .upsert(item.payload, item.onConflict ? { onConflict: item.onConflict } : undefined);
              const { data, error } =
                (upsertOp && typeof upsertOp.select === 'function'
                  ? await upsertOp.select(`id, ${versionCol}`).maybeSingle()
                  : await upsertOp) || {};
              if (error) {
                errorObj = error;
                isConflict = isStaleVersionError(error);
              } else if (data && typeof data[versionCol] === 'number') {
                returnedVersion = Number(data[versionCol]);
              }
            } else if (item.kind === 'update' && item.table && item.recordId && item.payload) {
              let query = (client as any)
                .from(item.table)
                .update(item.payload)
                .eq('id', item.recordId);

              if (item.expectedVersion !== undefined) {
                query = query.eq(versionCol, item.expectedVersion);
                if (query && typeof query.select === 'function') {
                  query = query.select(`id, ${versionCol}`);
                }
              } else if (query && typeof query.select === 'function') {
                query = query.select('id');
              }

              const { data, error } = (await query) || {};
              if (error) {
                errorObj = error;
                isConflict = isStaleVersionError(error);
              } else if (item.expectedVersion !== undefined && Array.isArray(data) && data.length === 0) {
                isConflict = true;
                errorObj = { message: 'CONFLICT_STALE_VERSION' };
              } else if (item.expectedVersion === undefined && Array.isArray(data) && data.length === 0) {
                errorObj = { status: 404, code: 'PGRST116', message: 'ROW_NOT_FOUND_OR_RLS_DENIED' };
              } else {
                const firstRow = Array.isArray(data) ? data[0] : data;
                if (firstRow && typeof firstRow[versionCol] === 'number') {
                  returnedVersion = Number(firstRow[versionCol]);
                }
              }
            } else if (item.kind === 'soft_delete' && item.table && item.recordId) {
              const eventIso = item.enqueuedAt || new Date().toISOString();
              let delQuery: any = (client as any)
                .from(item.table)
                .update({
                  deleted_at: eventIso,
                  updated_at: eventIso,
                  ...(item.deletedByStaffId ? { updated_by_staff_id: item.deletedByStaffId } : {}),
                })
                .eq('id', item.recordId);
              if (delQuery && typeof delQuery.select === 'function') {
                delQuery = delQuery.select('id');
              }
              const { data, error } = (await delQuery) || {};
              if (error) {
                errorObj = error;
              } else if (Array.isArray(data) && data.length === 0) {
                errorObj = { status: 404, code: 'PGRST116', message: 'ROW_NOT_FOUND_OR_RLS_DENIED' };
              }
            } else if (item.kind === 'restore' && item.table && item.recordId) {
              const eventIso = item.enqueuedAt || new Date().toISOString();
              let restoreQuery: any = (client as any)
                .from(item.table)
                .update({
                  deleted_at: null,
                  updated_at: eventIso,
                  ...(item.deletedByStaffId ? { updated_by_staff_id: item.deletedByStaffId } : {}),
                })
                .eq('id', item.recordId);
              if (restoreQuery && typeof restoreQuery.select === 'function') {
                restoreQuery = restoreQuery.select('id');
              }
              const { data, error } = (await restoreQuery) || {};
              if (error) {
                errorObj = error;
              } else if (Array.isArray(data) && data.length === 0) {
                errorObj = { status: 404, code: 'PGRST116', message: 'ROW_NOT_FOUND_OR_RLS_DENIED' };
              }
            } else if (item.kind === 'rpc' && item.fn) {
              const { error } = await (client as any).rpc(item.fn, item.args || {});
              if (error) {
                errorObj = error;
                isConflict = isStaleVersionError(error);
              }
            }

            if (!errorObj) {
              succeeded += 1;
              if (item.table && targetId) {
                reconciledListeners.forEach((fn) => {
                  try {
                    fn({
                      table: item.table,
                      recordId: String(targetId),
                      newVersion: returnedVersion,
                      updatedAt: new Date().toISOString(),
                    });
                  } catch {
                    // ignore listener error
                  }
                });
              }
            } else if (isConflict) {
              conflicts += 1;
              const serverData = await fetchLatestServerRow(client, item.table, targetId);
              const serverVersion = Number(serverData?.[versionCol] ?? (item.expectedVersion ?? 1) + 1);
              replayConflictListeners.forEach((fn) => {
                try {
                  fn({ item, serverData, serverVersion });
                } catch {
                  // ignore listener error
                }
              });
            } else {
              failed += 1;
              failedIdsInCycle.add(item.id);
              const nextAttempts = item.attempts + 1;
              const decodedDomain = decodePostgresDomainError(errorObj);
              const errMessage = decodedDomain
                ? `${decodedDomain.domainCode}: ${decodedDomain.userMessage}`
                : errorObj?.message || 'Sync error';
              const errCode = errorObj?.code || errorObj?.sqlstate || decodedDomain?.domainCode;

              if (isNonRetryableError(errorObj)) {
                moveToQuarantine({ ...item, attempts: nextAttempts }, 'non_retryable_error', errMessage, errCode);
              } else if (isTransientBackendOverloadError(errorObj)) {
                const overloadCode = extractBackendErrorCode(errorObj);
                recordBackendFailure({
                  status: Number(errorObj?.status || errorObj?.statusCode || 0) || null,
                  code: overloadCode,
                  immediate: overloadCode === 'PGRST003',
                });
                remaining.push({
                  ...item,
                  lastError: errMessage,
                });
                // Pause the flush loop immediately so remaining items are not hammered against an overloaded pool
                for (let restIdx = idx + 1; restIdx < orderedQueue.length; restIdx++) {
                  remaining.push(orderedQueue[restIdx]);
                }
                break;
              } else if (nextAttempts >= MAX_RETRY_ATTEMPTS) {
                moveToQuarantine({ ...item, attempts: nextAttempts }, 'max_attempts', errMessage, errCode);
              } else {
                const backoffMs = computeBackoffMs(nextAttempts);
                remaining.push({
                  ...item,
                  attempts: nextAttempts,
                  lastError: errMessage,
                  nextRetryAt: new Date(nowMs + backoffMs).toISOString(),
                });
              }
            }
          } catch (err: any) {
            if (isStaleVersionError(err)) {
              conflicts += 1;
              const targetId = item.recordId || item.payload?.id;
              const serverData = await fetchLatestServerRow(client, item.table, targetId);
              const versionCol = item.versionColumn || 'version';
              const serverVersion = Number(serverData?.[versionCol] ?? (item.expectedVersion ?? 1) + 1);
              replayConflictListeners.forEach((fn) => {
                try {
                  fn({ item, serverData, serverVersion });
                } catch {
                  // ignore listener error
                }
              });
            } else {
              failed += 1;
              failedIdsInCycle.add(item.id);
              const nextAttempts = item.attempts + 1;
              const errMessage = err?.message || 'Network exception';
              if (isNonRetryableError(err)) {
                moveToQuarantine({ ...item, attempts: nextAttempts }, 'non_retryable_error', errMessage, err?.code);
              } else if (isTransientBackendOverloadError(err)) {
                const overloadCode = extractBackendErrorCode(err);
                recordBackendFailure({
                  status: Number(err?.status || err?.statusCode || 0) || null,
                  code: overloadCode,
                  immediate: overloadCode === 'PGRST003',
                });
                remaining.push({
                  ...item,
                  lastError: errMessage,
                });
                for (let restIdx = idx + 1; restIdx < orderedQueue.length; restIdx++) {
                  remaining.push(orderedQueue[restIdx]);
                }
                break;
              } else if (nextAttempts >= MAX_RETRY_ATTEMPTS) {
                moveToQuarantine({ ...item, attempts: nextAttempts }, 'max_attempts', errMessage, err?.code);
              } else {
                const backoffMs = computeBackoffMs(nextAttempts);
                remaining.push({
                  ...item,
                  attempts: nextAttempts,
                  lastError: errMessage,
                  nextRetryAt: new Date(nowMs + backoffMs).toISOString(),
                });
              }
            }
          }
        }
      } finally {
        setQueueSyncProgress(false, null);
      }

      writeQueue(remaining);
      return { processed, succeeded, failed, conflicts };
    },
    {
      ifAvailable: true,
      onBusy: () => ({ processed: 0, succeeded: 0, failed: 0, conflicts: 0 }),
    }
  );

  try {
    return await activeFlushPromise;
  } finally {
    activeFlushPromise = null;
  }
}

// Initialize reactive queue counters once on load
syncOfflineQueueMetrics();
