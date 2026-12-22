/**
 * Central Feature Flag & Phase 2-5 Activation Policy (Phase 2-5 Active).
 *
 * Policy:
 * - Phase 2-5 capabilities (202611270001-202611280017, 16 vertical depth packs,
 *   BI/WMS/SCF/RBAC, 160 trade presets) are ENABLED by default across dev, test,
 *   and production builds.
 * - Emergency rollback kill-switch: setting `VITE_ATRIUM_ENABLE_PHASE2_5 === 'false'`
 *   or `VITE_ATRIUM_STAGING_MIGRATED === 'false'` re-enables full Phase 2-5 table,
 *   RPC, sync, offline queue, route, and UI quarantine cleanly.
 */

export const PHASE2_5_TABLES: ReadonlySet<string> = new Set([
  // Phase 2 core shared engines & BI/Security/Platform
  'unified_documents',
  'unified_payment_allocations',
  'unified_payments',
  'scf_accounting_periods',
  'scf_chart_of_accounts',
  'scf_fiscal_years',
  'scf_posting_failures',
  'journal_entries',
  'journal_lines',
  'crm_communication_logs',
  'crm_follow_up_tasks',
  'crm_message_templates',
  'crm_parties',
  'crm_party_links',
  'crm_party_notes',
  'reminder_delivery_logs',
  'reminder_quiet_hours_configs',
  'reminder_rules',
  'wms_bins',
  'wms_consignment_ledger',
  'wms_cycle_count_lines',
  'wms_cycle_counts',
  'wms_landed_cost_allocations',
  'wms_reorder_rules',
  'wms_serial_numbers',
  'wms_stock_lots',
  'wms_stock_transfers',
  'wms_unit_conversions',
  'import_column_mappings',
  'import_jobs',
  'rbac_role_permissions',
  'security_workspace_policies',
  'data_protection_consents',
  'data_subject_requests',
  'platform_api_keys',
  'platform_approval_requests',
  'platform_approval_rules',
  'platform_attachments',
  'platform_custom_fields',
  'platform_print_templates',
  'platform_webhook_deliveries',
  'platform_webhooks',
  'bi_kpi_definitions',
  'bi_report_snapshots',
  'bi_saved_reports',
  // Phase 3 vertical depth tables (202611280001 - 202611280016)
  'gym_member_freeze_logs',
  'gym_trainer_commissions',
  'pos_customer_credit_entries',
  'pos_floor_tables',
  'pos_kitchen_orders',
  'pos_optical_prescriptions',
  'freelance_auto_entrepreneur_configs',
  'freelance_client_contracts',
  'freelance_contract_templates',
  'freelance_photo_shoots',
  'freelance_translation_registers',
  'rental_asset_check_logs',
  'rental_contract_templates',
  'rental_coworking_subscriptions',
  'rental_pricing_rules',
  'edu_driving_logs',
  'edu_k12_services',
  'edu_parent_communications',
  'edu_vacataire_logs',
  'pm_client_portal_reviews',
  'pm_timesheets',
  'trading_delivery_rounds',
  'trading_price_lists',
  'trading_rep_commissions',
  'medical_cash_closures',
  'medical_chifa_bordereaux',
  'medical_doctor_payouts',
  'medical_ngap_acts',
  'garage_cash_closures',
  'garage_detailing_packages',
  'garage_flat_rate_labor',
  'garage_inspection_pvs',
  'garage_insurance_claims',
  'garage_tech_commissions',
  'garage_technician_time_logs',
  'garage_tire_storage',
  're_agent_commissions',
  're_dev_lots',
  're_dev_programs',
  're_maintenance_tickets',
  're_student_beds',
  're_syndic_assemblies',
  're_syndic_buildings',
  're_syndic_fund_calls',
  're_vacation_stays',
  'mfg_alerts',
  'mfg_cutting_plans',
  'mfg_finished_goods',
  'mfg_machine_maintenance',
  'mfg_ncr_records',
  'mfg_piece_rate_entries',
  'legal_arbitration_timelines',
  'legal_bailiff_acts',
  'legal_client_ledgers',
  'legal_daily_closures',
  'legal_doc_templates',
  'legal_escrow_accounts',
  'legal_holiday_calendars',
  'logistics_carrier_integrations',
  'logistics_cold_chain_logs',
  'logistics_customs_dossiers',
  'logistics_delivery_pods',
  'logistics_driver_payouts',
  'logistics_freight_waybills',
  'logistics_merchant_fee_invoices',
  'logistics_moving_quotes',
  'logistics_towing_dispatches',
  'logistics_vehicle_logs',
  'btp_avenants',
  'btp_bank_guarantees',
  'btp_concrete_pours',
  'btp_daily_worker_payrolls',
  'btp_material_requisitions',
  'btp_planning_tasks',
  'btp_quick_quotes',
  'btp_tenders',
  'agri_herd_health_events',
  'agri_irrigation_schedules',
  'agri_stock_movements',
  'agri_trade_batches',
  // Phase 5 rate-limit tracking table
  'voucher_redemption_attempts',
  // Phase 6 Enterprise CRM 360, Auto-ID & Vertical Clients
  'crm_credentials',
  'crm_party_relationships',
  'crm_wallets',
  'scan_audit_events',
  'garage_clients',
  'logistics_clients',
  'mfg_clients',
  'contractor_clients',
  'agri_clients',
  'regional_branch_assignments',
  'bi_daily_branch_snapshots',
  'workspace_goals',
  'workspace_alerts',
  'workspace_branch_visits',
]);

export const PHASE2_5_RPCS: ReadonlySet<string> = new Set([
  'issue_unified_document',
  'record_unified_payment_with_allocations',
  'transition_cheque_traite_status',
  'seed_scf_chart_of_accounts',
  'post_scf_journal_entry',
  'reverse_scf_journal_entry',
  'set_scf_period_status',
  'reconcile_scf_journal_lines',
  'merge_crm_parties',
  'record_crm_communication_attempt',
  'dispatch_reminder_idempotent',
  'wms_atomic_consume_stock',
  'wms_post_cycle_count',
  'wms_transition_stock_transfer',
  'mark_import_job_rolled_back',
  'can_rbac',
  'process_data_subject_request',
  'log_sensitive_read_event',
  'decide_platform_approval',
  'dispatch_webhook_delivery_idempotent',
  'purge_expired_platform_attachment',
  'record_bi_report_snapshot',
  'cancel_and_promote_gym_class_enrollment',
  'pos_record_carnet_entry',
  'pos_send_kitchen_order',
  'pos_transfer_table_order',
  'pos_void_kitchen_or_sale_order',
  'upsert_freelance_active_timer',
  'stop_freelance_active_timer',
  'uninvoice_freelance_invoice_logs',
  'consume_coworking_subscription_hours',
  'upsert_rental_booking_atomic',
  'settle_rental_deposit_atomic',
  'edu_transfer_student_cohort_atomic',
  'edu_reissue_or_revoke_certificate',
  'edu_post_vacataire_hours_to_payroll',
  'pm_approve_milestone_for_billing',
  'pm_record_deliverable_review_with_limit',
  'trading_convert_commercial_doc_partial',
  'trading_execute_stock_voucher',
  'trading_release_guarantee_retention',
  'medical_upsert_appointment_atomic',
  'medical_consume_supply_fefo',
  'medical_transmit_chifa_bordereau',
  'medical_settle_chifa_bordereau',
  'medical_issue_practitioner_payout',
  'medical_close_daily_cash',
  'garage_receive_purchase_order',
  'garage_reopen_invoiced_order',
  're_record_partial_rent_payment',
  're_apply_lease_indexation',
  'mfg_create_bom_version',
  'mfg_trigger_andon_alert',
  'mfg_resolve_andon_alert',
  'mfg_complete_machine_maintenance',
  'mfg_release_finished_goods_lot',
  'mfg_post_piece_rate_to_payroll',
  'mfg_scrap_with_ncr',
  'mfg_upsert_bom_atomic',
  'legal_generate_fee_invoice_from_time_entries',
  'legal_recalculate_deadlines_on_holidays',
  'legal_release_escrow_guarded',
  'logistics_execute_remittance_validated',
  'logistics_record_discharge_with_variance',
  'logistics_scan_parcel_guarded',
  'logistics_upsert_wilaya_tariffs_batch',
  'logistics_verify_stopdesk_otp',
  'btp_create_decompte_guarded',
  'btp_release_retention_guarded',
  'btp_signoff_concrete_pour_guarded',
  'agri_consume_input_stock',
  'agri_log_irrigation_guarded',
  'agri_record_milking_guarded',
]);

let testPhase2_5Override: boolean | null = null;
let prodSimOverrideForTests: boolean | null = null;

function readViteEnv(key: string): string | undefined {
  const metaEnv =
    typeof import.meta !== 'undefined' && (import.meta as { env?: Record<string, unknown> }).env
      ? (import.meta as { env?: Record<string, unknown> }).env
      : undefined;
  const fromMeta = metaEnv?.[key];
  if (typeof fromMeta === 'string') return fromMeta;
  if (typeof process !== 'undefined' && process.env && typeof process.env[key] === 'string') {
    return process.env[key];
  }
  return undefined;
}

function isTestRuntime(): boolean {
  const metaEnv =
    typeof import.meta !== 'undefined' && (import.meta as { env?: Record<string, unknown> }).env
      ? (import.meta as { env?: Record<string, unknown> }).env
      : undefined;
  if (metaEnv?.VITEST) return true;
  if (typeof process !== 'undefined' && process.env) {
    if (
      process.env.VITEST === 'true' ||
      process.env.NODE_ENV === 'test' ||
      Boolean(process.env.NODE_TEST_CONTEXT)
    ) {
      return true;
    }
  }
  return false;
}

export function isProductionBuildMode(): boolean {
  if (prodSimOverrideForTests !== null && isTestRuntime()) {
    return prodSimOverrideForTests;
  }
  if (isTestRuntime()) return false;
  const metaEnv =
    typeof import.meta !== 'undefined' && (import.meta as { env?: Record<string, unknown> }).env
      ? (import.meta as { env?: Record<string, unknown> }).env
      : undefined;
  return Boolean(metaEnv?.PROD);
}

/**
 * Test-only override helper. Ignored completely in real production builds and
 * disabled when `setProductionSimulationForTests(true)` is active.
 */
export function setPhase2_5EnabledForTests(enabled: boolean | null): void {
  if (!isTestRuntime()) return;
  testPhase2_5Override = enabled;
}

/**
 * Test-only helper to verify strict production lock (no override possible in PROD).
 */
export function setProductionSimulationForTests(isProd: boolean | null): void {
  if (!isTestRuntime()) return;
  prodSimOverrideForTests = isProd;
}

/**
 * Master Phase 2-5 feature flag.
 * - Enabled by default across dev, test, and production builds.
 * - Emergency rollback kill-switch: setting `VITE_ATRIUM_ENABLE_PHASE2_5 === 'false'`
 *   or `VITE_ATRIUM_STAGING_MIGRATED === 'false'` re-enables full Phase 2-5 quarantine.
 * - Production simulation blocks runtime test overrides (`setPhase2_5EnabledForTests`).
 */
export function isPhase2_5Enabled(): boolean {
  if (readViteEnv('VITE_ATRIUM_STAGING_MIGRATED') === 'false') {
    return false;
  }
  if (readViteEnv('VITE_ATRIUM_ENABLE_PHASE2_5') === 'false') {
    return false;
  }

  if (isProductionBuildMode()) {
    return true;
  }

  if (isTestRuntime() && testPhase2_5Override !== null) {
    return testPhase2_5Override;
  }

  return true;
}

export function isPhase2_5TableQuarantined(tableName: string | undefined | null): boolean {
  if (!tableName) return false;
  if (isPhase2_5Enabled()) return false;
  return PHASE2_5_TABLES.has(tableName);
}

export function isPhase2_5RpcQuarantined(rpcName: string | undefined | null): boolean {
  if (!rpcName) return false;
  if (isPhase2_5Enabled()) return false;
  return PHASE2_5_RPCS.has(rpcName) || REWARDS_RPCS.has(rpcName);
}

export const phase2_5Flags = {
  isEnabled: isPhase2_5Enabled,
  isBiReportsEnabled: isPhase2_5Enabled,
  isRbacMatrixEnabled: isPhase2_5Enabled,
  isUnifiedInvoicingEnabled: isPhase2_5Enabled,
  isScfAccountingEnabled: isPhase2_5Enabled,
  isWmsEnabled: isPhase2_5Enabled,
  isCrm360Enabled: isPhase2_5Enabled,
  isReminderEngineEnabled: isPhase2_5Enabled,
  isDataImportEnabled: isPhase2_5Enabled,
  isPlatformGovernanceEnabled: isPhase2_5Enabled,
  isSpecialtyPresetsEnabled: isPhase2_5Enabled,
} as const;

export const TASKS_AND_WEBSITES_TABLES: ReadonlySet<string> = new Set([
  'teams',
  'team_members',
  'task_types',
  'task_recurrences',
  'tasks',
  'task_assignees',
  'task_checklist_items',
  'task_comments',
  'task_activity',
  'task_saved_filters',
  'automation_rules',
  'automation_run_logs',
  'notifications',
  'notification_deliveries',
  'notification_prefs',
  'push_subscriptions',
  'staff_pin_lockouts',
  'platform_admins',
  'sites',
  'site_versions',
  'site_domains',
  'site_assets',
  'site_items',
  'site_catalog_items',
  'site_showcase',
  'site_settings',
  'site_submissions',
  'site_events_daily',
]);

export function isCanaryTenantAllowed(accountId?: string | null): boolean {
  const raw = readViteEnv('VITE_ATRIUM_CANARY_TENANT_IDS') || readViteEnv('CANARY_TENANT_IDS') || '';
  if (!raw.trim()) return true;
  if (!accountId) return false;
  const allow = new Set(
    raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  );
  return allow.size === 0 || allow.has(accountId.trim());
}

export function isTasksModuleEnabled(accountId?: string | null): boolean {
  if (readViteEnv('VITE_ATRIUM_ENABLE_TASKS') === 'false') return false;
  return isPhase2_5Enabled() && isCanaryTenantAllowed(accountId);
}

export function isTaskAutomationsEnabled(accountId?: string | null): boolean {
  if (readViteEnv('VITE_ATRIUM_ENABLE_TASK_AUTOMATIONS') === 'false') return false;
  return isTasksModuleEnabled(accountId);
}

export function isWebsitesModuleEnabled(accountId?: string | null): boolean {
  if (readViteEnv('VITE_ATRIUM_ENABLE_WEBSITES') === 'false') return false;
  return isPhase2_5Enabled() && isCanaryTenantAllowed(accountId);
}

export const REWARDS_TABLES: ReadonlySet<string> = new Set([
  'reward_policies',
  'reward_programs',
  'reward_tiers',
  'reward_rules',
  'reward_events',
  'reward_wallets',
  'reward_ledger_entries',
  'reward_vouchers',
  'reward_redemptions',
  'reward_referrals',
]);

export const REWARDS_RPCS: ReadonlySet<string> = new Set([
  'rpc_reward_reserve',
  'rpc_reward_commit',
  'rpc_reward_reverse',
  'rpc_reward_manual_grant',
  'rpc_reward_process_event',
  'rpc_reward_replay_90d',
  'rpc_crm_merge_parties',
]);

export function isRewardsModuleEnabled(accountId?: string | null): boolean {
  if (readViteEnv('VITE_ATRIUM_ENABLE_REWARDS') === 'false') return false;
  return isPhase2_5Enabled() && isCanaryTenantAllowed(accountId);
}

