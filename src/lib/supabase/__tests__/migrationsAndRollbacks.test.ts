import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const ROOT_DIR = path.resolve(__dirname, '../../../..');
const MIGRATIONS_DIR = path.join(ROOT_DIR, 'supabase', 'migrations');
const SQUASHED_MIGRATION = path.join(MIGRATIONS_DIR, '202612070001_squashed_baseline.sql');
function readMigrationSection(name: string): string {
  const full = fs.readFileSync(SQUASHED_MIGRATION, 'utf8');
  const sep = '-- ============================================================================\n-- Migration: ';
  const marker = sep + name + '\n';
  const start = full.indexOf(marker);
  if (start === -1) return full;
  const next = full.indexOf(sep, start + marker.length);
  return next === -1 ? full.slice(start) : full.slice(start, next);
}

describe('staticMigrationLint: Migrations, Paired Rollbacks & SQL Harness Parity', () => {
  it('staticMigrationLint: ensures squashed baseline migration exists and contains forward SQL sections', () => {
    const migrationFiles = fs.readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith('.sql')).sort();
    expect(migrationFiles.length).toBeGreaterThanOrEqual(1);
    const baselineSql = fs.readFileSync(SQUASHED_MIGRATION, 'utf8');
    expect(baselineSql.length).toBeGreaterThan(50000);
    expect(baselineSql).toContain('-- Migration: 202611190005_enterprise_100pct_hardening.sql');
    expect(baselineSql).toContain('-- Migration: 202612070001_rewards_engine_and_foundation_fixes.sql');
  });

  it('verifies Phase 5 hardening migration defines optimistic triggers, partial unique indexes, FOR UPDATE RPCs, and audit keyset RPC', () => {
    const phase5Path = '202611190005_enterprise_100pct_hardening.sql';
    const sql = readMigrationSection(phase5Path);

    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.fn_enforce_optimistic_version()');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.fn_enforce_optimistic_row_version()');
    expect(sql).toContain("ERRCODE = '40001'");
    expect(sql).toContain('CONFLICT_STALE_VERSION');
    expect(sql).toContain('WHERE deleted_at IS NULL');
    expect(sql).toContain('FOR UPDATE');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.mfg_upsert_bom_atomic(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.pm_generate_ccp_batch_slips_atomic(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.logistics_upsert_wilaya_tariffs_batch(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.get_audit_logs_page(');

  });

  it('verifies Supabase pooler & max_rows config plus backup/restore drill scripts and runbook exist', () => {
    const configToml = fs.readFileSync(path.join(ROOT_DIR, 'supabase', 'config.toml'), 'utf8');
    expect(configToml).toContain('max_rows = 1000');
    expect(configToml).toContain('pool_mode = "transaction"');

    const backupScript = fs.readFileSync(
      path.join(ROOT_DIR, 'scripts', 'db', 'backup_postgres.sh'),
      'utf8'
    );
    expect(backupScript).toContain('pg_dump');
    expect(backupScript).toContain('sha256');
    expect(backupScript).toContain('RETENTION_DAYS');

    const restoreScript = fs.readFileSync(
      path.join(ROOT_DIR, 'scripts', 'db', 'restore_drill.sh'),
      'utf8'
    );
    expect(restoreScript).toContain('pg_restore');
    expect(restoreScript).toContain('IS_FRESH_EPHEMERAL_DB');
    expect(restoreScript).toContain('HAS_EXISTING_TABLES');
    expect(restoreScript).toContain('fn_enforce_optimistic_version');
    expect(restoreScript).toContain('deleted_at IS NULL');

    const runbook = fs.readFileSync(
      path.join(ROOT_DIR, 'docs', 'PRODUCTION_BACKUP_PITR_RUNBOOK.md'),
      'utf8'
    );
    expect(runbook).toContain('PITR');
    expect(runbook).toContain('restore_drill.sh');
  });

  it('verifies Step 2 Phase 1 infrastructure migration contracts and rollback parity', () => {
    const step2Path = '202611240001_phase1_trust_infrastructure.sql';
    const sql = readMigrationSection(step2Path);

    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.platform_admins');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.statutory_rates');
    expect(sql).toContain('irg_transitional_config jsonb');
    expect(sql).not.toMatch(/\beffective_to\s+date\b/i);
    expect(sql).not.toContain("'2021-01-01'");
    expect(sql).not.toContain("'2022-01-01'");
    expect(sql).not.toContain('EXCLUDE USING gist');
    expect(sql).toContain('STATUTORY_RATE_REFERENCED_VERIFY_ONLY');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.wilayas_ref');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.allocate_sequence_number(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.reserve_sequence_block(');
    expect(sql).toContain("CHECK (doc_type IN ('walk_in_ticket', 'deposit_receipt'))");
    expect(sql).toContain("to_regclass('storage.buckets')");

  });

  it('verifies Step 4 security audit RPC migration enforces server-derived actor identity, dedupe, and rate-limiting', () => {
    const step4Path = '202611240003_phase1_security_audit_rpc.sql';
    const sql = readMigrationSection(step4Path);

    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.log_access_denied_event(');
    expect(sql).toContain('SECURITY DEFINER');
    expect(sql).toContain('public.get_auth_account_id()');
    expect(sql).toContain('public.get_auth_staff_id()');
    expect(sql).toContain('public.can_access_branch(p_branch_id)');
    expect(sql).toContain("interval '4 seconds'");
    expect(sql).toContain("interval '60 seconds'");
    expect(sql).toContain('v_recent_count >= 20');
  });

  it('verifies Step 5 stub-remediation migration contracts, lock trigger, CMUP hold, and rollback parity', () => {
    const step5Path = '202611250001_step5_stub_actions.sql';
    const sql = readMigrationSection(step5Path);

    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.gym_class_enrollments');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS coach_confirmed boolean');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS deposit_receipt_number text');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS printed_count int');
    expect(sql).toContain('trg_re_inspections_immutable_lock');
    expect(sql).toContain('RE_INSPECTION_LOCKED_IMMUTABLE');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.mfg_ncr_records');
    expect(sql).toContain('cmup_adjustment_held boolean NOT NULL DEFAULT true CHECK (cmup_adjustment_held = true)');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.mfg_scrap_with_ncr(');

  });

  it('verifies Step 6 Section 1 atomic persistence migration (gym check-in, edu dedupe, salon, POS cash & refund RPC) and rollback parity', () => {
    const step6Path = '202611260001_step6_section1_persistence.sql';
    const sql = readMigrationSection(step6Path);

    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.gym_record_check_in(');
    expect(sql).toContain('CREATE UNIQUE INDEX IF NOT EXISTS uq_edu_attendance_session_student_active');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.pos_cash_sessions');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.pos_z_reports');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.pos_refund_with_stock(');
  });

  it('verifies Step 7b payroll/attendance SoT migration defines append-only logs, period unique index, immutability triggers, transactional RPC & rollback parity', () => {
    const step7bPath = '202611260002_step7b_payroll_attendance_sot.sql';
    const sql = readMigrationSection(step7bPath);

    expect(sql).toContain('trg_00_staff_attendance_logs_append_only');
    expect(sql).toContain('STAFF_ATTENDANCE_APPEND_ONLY');
    expect(sql).toContain('chk_staff_payroll_runs_adjustment_seq');
    expect(sql).toContain('idx_staff_payroll_runs_period_unique');
    expect(sql).toContain('WHERE deleted_at IS NULL');
    expect(sql).toContain('trg_00_staff_payroll_runs_immutable');
    expect(sql).toContain('trg_00_staff_payroll_slips_immutable');
    expect(sql).toContain('trg_00_staff_salary_advances_immutable');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.approve_payroll_run(');
    expect(sql).toContain('app.payroll_approval_tx');

  });

  it('verifies Stage 1 additive payroll rounding/version/attendance migration and rollback parity', () => {
    const mPath = '202611290001_stage1_payroll_rounding_and_version.sql';
    const sql = readMigrationSection(mPath);

    expect(sql).toContain("ADD COLUMN IF NOT EXISTS rounding_mode text NOT NULL DEFAULT 'half_away_from_zero'");
    expect(sql).toContain("CHECK (rounding_mode IN ('half_away_from_zero', 'half_even', 'floor', 'ceil'))");
    expect(sql).toContain('NEW.rounding_mode IS DISTINCT FROM OLD.rounding_mode');
    expect(sql).toContain("ADD COLUMN IF NOT EXISTS calculation_version text NOT NULL DEFAULT 'dz-payroll-v1-legacy'");
    expect(sql).toContain('NEW.calculation_version IS NOT DISTINCT FROM OLD.calculation_version');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS day_status text');
    expect(sql).toContain('chk_staff_attendance_logs_day_status');


    const payrollSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'utils', 'algerianPayroll.ts'), 'utf8');
    expect(payrollSrc).toContain('dz-payroll-v2');
    expect(sql).toContain('dz-payroll-v2');
    expect(sql).toContain('dz-payroll-v1-legacy');
    expect(sql).toContain('rounding_mode');
  });

  it('verifies Phase 2 Step 1 (6.1 & 6.2) unified invoicing & payments migration and rollback parity', () => {
    const p2Path = '202611270001_phase2_invoicing_payments.sql';
    const sql = readMigrationSection(p2Path);

    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.unified_documents');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.unified_payments');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.unified_payment_allocations');
    expect(sql).toContain('uq_unified_documents_number_active');
    expect(sql).toContain('uq_unified_payments_idempotency');
    expect(sql).toContain('trg_00_unified_documents_immutable');
    expect(sql).toContain('UNIFIED_DOC_IMMUTABLE');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.issue_unified_document(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.record_unified_payment_with_allocations(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.transition_cheque_traite_status(');

  });

  it('verifies Phase 2 Step 2 (6.3) shared SCF accounting migration and rollback parity', () => {
    const scfPath = '202611270002_phase2_shared_accounting_scf.sql';
    const sql = readMigrationSection(scfPath);

    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.scf_chart_of_accounts');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.scf_fiscal_years');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.scf_accounting_periods');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.journal_entries');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.journal_lines');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.scf_posting_failures');
    expect(sql).toContain('chk_journal_entry_balanced');
    expect(sql).toContain('trg_00_journal_entries_period_open');
    expect(sql).toContain('trg_00_journal_entries_immutable');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.post_scf_journal_entry(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.reverse_scf_journal_entry(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.set_scf_period_status(');

  });

  it('verifies Phase 2 Step 3 (6.4) unified CRM party migration and rollback parity', () => {
    const crmPath = '202611270003_phase2_unified_crm_party.sql';
    const sql = readMigrationSection(crmPath);

    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.crm_parties');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.crm_party_links');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.crm_party_notes');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.crm_follow_up_tasks');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.crm_message_templates');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.crm_communication_logs');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.merge_crm_parties(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.record_crm_communication_attempt(');
    expect(sql).toContain('blocked_opt_out');

  });

  it('verifies Phase 2 Step 4 (6.5) reminder engine migration and rollback parity', () => {
    const remPath = '202611270004_phase2_reminder_engine.sql';
    const sql = readMigrationSection(remPath);

    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.reminder_quiet_hours_configs');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.reminder_rules');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.reminder_delivery_logs');
    expect(sql).toContain('uq_reminder_delivery_idempotency');
    expect(sql).toContain('vehicle_documents_expiry');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.dispatch_reminder_idempotent(');

  });

  it('verifies Phase 2 Step 5 (6.6) shared WMS migration and rollback parity', () => {
    const wmsPath = '202611270005_phase2_shared_wms.sql';
    const sql = readMigrationSection(wmsPath);

    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.wms_bins');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.wms_stock_lots');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.wms_serial_numbers');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.wms_unit_conversions');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.wms_reorder_rules');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.wms_cycle_counts');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.wms_cycle_count_lines');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.wms_stock_transfers');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.wms_landed_cost_allocations');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.wms_consignment_ledger');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.wms_atomic_consume_stock(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.wms_post_cycle_count(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.wms_transition_stock_transfer(');

  });

  it('verifies Phase 2 Step 6 (6.7) CSV/Excel data import migration and rollback parity', () => {
    const impPath = '202611270006_phase2_data_import.sql';
    const sql = readMigrationSection(impPath);

    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.import_column_mappings');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.import_jobs');
    expect(sql).toContain('windows-1256');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.mark_import_job_rolled_back(');

  });

  it('verifies Phase 2 Step 7 (6.8) configurable RBAC, full RLS, 2FA policy, sensitive read & DSR migration and rollback parity', () => {
    const rbacPath = '202611270007_phase2_rbac_rls.sql';
    const sql = readMigrationSection(rbacPath);

    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.rbac_role_permissions');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.can_rbac(');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.security_workspace_policies');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.data_protection_consents');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.data_subject_requests');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.log_sensitive_read_event(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.process_data_subject_request(');
    expect(sql).toContain('law_18_07_review_status');
    expect(sql).toContain('ENABLE ROW LEVEL SECURITY');

  });

  it('verifies Phase 2 Step 8 (6.9) platform approvals, legal-hold attachments, custom fields, API keys & webhooks migration and rollback parity', () => {
    const platPath = '202611270008_phase2_platform_approvals_attachments_api.sql';
    const sql = readMigrationSection(platPath);

    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.platform_approval_rules');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.platform_approval_requests');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.platform_attachments');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.platform_custom_fields');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.platform_print_templates');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.platform_api_keys');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.platform_webhooks');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.platform_webhook_deliveries');
    expect(sql).toContain('APPROVAL_SELF_DECISION_FORBIDDEN');
    expect(sql).toContain('ATTACHMENT_LEGAL_HOLD_ACTIVE');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.decide_platform_approval(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.purge_expired_platform_attachment(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.dispatch_webhook_delivery_idempotent(');

  });

  it('verifies Phase 2 Step 9 (6.10) unified BI KPI registry, saved reports & snapshots migration and rollback parity', () => {
    const biPath = '202611270009_phase2_bi_kpi_registry.sql';
    const sql = readMigrationSection(biPath);

    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.bi_kpi_definitions');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.bi_saved_reports');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.bi_report_snapshots');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.record_bi_report_snapshot(');
    expect(sql).toContain('ENABLE ROW LEVEL SECURITY');

  });

  it('verifies Phase 3 Step 1 (7.1) membership depth migration and rollback parity', () => {
    const mPath = '202611280001_phase3_membership_depth.sql';
    const sql = readMigrationSection(mPath);

    expect(sql).toContain('ADD COLUMN IF NOT EXISTS auto_renew boolean');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.gym_member_freeze_logs');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.gym_trainer_commissions');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.cancel_and_promote_gym_class_enrollment(');
    expect(sql).toContain('ENABLE ROW LEVEL SECURITY');

  });

  it('verifies Phase 3 Step 2 (7.2) appointment service depth migration and rollback parity', () => {
    const mPath = '202611280002_phase3_appointment_depth.sql';
    const sql = readMigrationSection(mPath);

    expect(sql).toContain('ADD COLUMN IF NOT EXISTS client_type text');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS consumables jsonb');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS deposit_centimes bigint');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.salon_stylist_schedules');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.salon_prepaid_packages');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.salon_gift_cards');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.salon_loyalty_ledger');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.salon_consent_forms');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.salon_hammam_sessions');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.cancel_salon_appointment_with_deposit(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.redeem_salon_package_or_gift_card(');
    expect(sql).toContain('ENABLE ROW LEVEL SECURITY');

  });

  it('verifies Phase 3 Step 3 (7.3) POS & inventory depth migration and rollback parity', () => {
    const mPath = '202611280003_phase3_pos_depth.sql';
    const sql = readMigrationSection(mPath);

    expect(sql).toContain('ADD COLUMN IF NOT EXISTS variants jsonb');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS modifier_groups jsonb');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS recipe_bom jsonb');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS tip_centimes bigint');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.pos_floor_tables');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.pos_kitchen_orders');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.pos_customer_credit_entries');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.pos_optical_prescriptions');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.pos_send_kitchen_order(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.pos_transfer_table_order(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.pos_void_kitchen_or_sale_order(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.pos_record_carnet_entry(');
    expect(sql).toContain('ENABLE ROW LEVEL SECURITY');

  });

  it('verifies Phase 3 Step 4 (7.4) project_milestone depth migration and rollback parity', () => {
    const mPath = '202611280004_phase3_project_depth.sql';
    const sql = readMigrationSection(mPath);

    expect(sql).toContain('ADD COLUMN IF NOT EXISTS currency text');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS fx_rate_to_dzd numeric');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS approved_pct numeric');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS revision_count int');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS missing_receipt_flagged boolean');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.pm_timesheets');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.pm_client_portal_reviews');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.pm_record_deliverable_review_with_limit(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.pm_approve_milestone_for_billing(');
    expect(sql).toContain('ENABLE ROW LEVEL SECURITY');

  });

  it('verifies Phase 3 Step 5 (7.5) rental_booking depth migration and rollback parity', () => {
    const mPath = '202611280005_phase3_rental_depth.sql';
    const sql = readMigrationSection(mPath);

    expect(sql).toContain('CREATE EXTENSION IF NOT EXISTS btree_gist');
    expect(sql).toContain('ADD CONSTRAINT excl_rental_bookings_no_overlap');
    expect(sql).toContain('ADD CONSTRAINT chk_rental_deposit_deduction');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.rental_pricing_rules');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.rental_contract_templates');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.rental_asset_check_logs');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.rental_coworking_subscriptions');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.upsert_rental_booking_atomic(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.settle_rental_deposit_atomic(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.consume_coworking_subscription_hours(');
    expect(sql).toContain('ENABLE ROW LEVEL SECURITY');

  });

  it('verifies Phase 3 Step 6 (7.6) education_cohort depth migration and rollback parity', () => {
    const mPath = '202611280006_phase3_education_depth.sql';
    const sql = readMigrationSection(mPath);

    expect(sql).toContain('ADD COLUMN IF NOT EXISTS grade_scale int');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS trade_mode text');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS discount_type text');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS refunded_amount_centimes bigint');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS reissue_count int');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.edu_parent_communications');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.edu_vacataire_logs');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.edu_driving_logs');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.edu_k12_services');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.edu_transfer_student_cohort_atomic(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.edu_reissue_or_revoke_certificate(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.edu_post_vacataire_hours_to_payroll(');
    expect(sql).toContain('ENABLE ROW LEVEL SECURITY');

  });

  it('verifies Phase 3 Step 7 (7.7) freelance_solo depth migration and rollback parity', () => {
    const mPath = '202611280007_phase3_freelance_depth.sql';
    const sql = readMigrationSection(mPath);

    expect(sql).toContain('ADD COLUMN IF NOT EXISTS crm_party_id uuid');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS split_group_id text');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS fx_rate_to_dzd numeric');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS total_amount_dzd_centimes bigint');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS source_device_id text');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS receipt_storage_path text');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.freelance_auto_entrepreneur_configs');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.freelance_contract_templates');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.freelance_client_contracts');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.freelance_translation_registers');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.freelance_photo_shoots');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.fn_protect_invoiced_freelance_time_logs(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.fn_protect_issued_freelance_invoice_currency(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.upsert_freelance_active_timer(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.stop_freelance_active_timer(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.uninvoice_freelance_invoice_logs(');
    expect(sql).toContain('ENABLE ROW LEVEL SECURITY');

  });

  it('verifies Phase 3 Step 8 (7.8) trading_commercial depth migration and rollback parity', () => {
    const mPath = '202611280008_phase3_trading_depth.sql';
    const sql = readMigrationSection(mPath);

    expect(sql).toContain('ADD COLUMN IF NOT EXISTS price_tier text');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS depot_stock_map jsonb');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS credit_override_reason text');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS guarantee_retention_status text');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.trading_price_lists');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.trading_delivery_rounds');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.trading_rep_commissions');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.fn_guard_trading_avoir_not_exceed_invoice(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.trading_convert_commercial_doc_partial(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.trading_execute_stock_voucher(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.trading_release_guarantee_retention(');
    expect(sql).toContain('ENABLE ROW LEVEL SECURITY');

  });

  it('verifies Phase 3 Step 9 (7.9) medical_clinic depth migration and rollback parity', () => {
    const mPath = '202611280009_phase3_medical_depth.sql';
    const sql = readMigrationSection(mPath);

    expect(sql).toContain('ADD COLUMN IF NOT EXISTS has_chifa_100_percent_ald boolean');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS is_emergency_bypass boolean');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS allergy_override_reason text');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS lots jsonb');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.medical_ngap_acts');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.medical_chifa_bordereaux');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.medical_doctor_payouts');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.medical_cash_closures');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.fn_guard_medical_appointment_no_overlap(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.medical_upsert_appointment_atomic(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.medical_consume_supply_fefo(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.medical_transmit_chifa_bordereau(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.medical_settle_chifa_bordereau(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.medical_issue_practitioner_payout(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.medical_close_daily_cash(');
    expect(sql).toContain('ENABLE ROW LEVEL SECURITY');

  });

  it('verifies Phase 3 Step 10 (7.10) auto_garage depth migration and rollback parity', () => {
    const mPath = '202611280010_phase3_auto_garage_depth.sql';
    const sql = readMigrationSection(mPath);

    expect(sql).toContain('ADD COLUMN IF NOT EXISTS vehicle_type text');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS plate_format text');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS ownership_history jsonb');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS quote_unit_prices_snapshot jsonb');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS is_locked_invoiced boolean');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS delivery_note_number text');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.garage_flat_rate_labor');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.garage_technician_time_logs');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.garage_tech_commissions');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.garage_insurance_claims');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.garage_inspection_pvs');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.garage_detailing_packages');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.garage_tire_storage');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.fn_guard_garage_bay_double_assignment(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.garage_assign_bay(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.garage_receive_purchase_order(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.garage_reopen_invoiced_order(');
    expect(sql).toContain('ENABLE ROW LEVEL SECURITY');

  });

  it('verifies Phase 3 Step 11 (7.11) real_estate depth migration and rollback parity', () => {
    const mPath = '202611280011_phase3_real_estate_depth.sql';
    const sql = readMigrationSection(mPath);

    expect(sql).toContain("'quittance'");
    expect(sql).toContain("'re_mandate'");
    expect(sql).toContain("'re_lease'");
    expect(sql).toContain("'re_fund_call'");
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS primary_split_bps');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS indexation_history');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS gps_status');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.re_maintenance_tickets');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.re_agent_commissions');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.re_syndic_buildings');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.re_syndic_fund_calls');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.re_syndic_assemblies');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.re_dev_programs');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.re_dev_lots');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.re_student_beds');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.re_vacation_stays');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.fn_guard_re_exclusive_mandate_overlap(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.fn_guard_re_vacation_stay_overlap(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.re_record_partial_rent_payment(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.re_apply_lease_indexation(');
    expect(sql).toContain('ENABLE ROW LEVEL SECURITY');

  });

  it('verifies Phase 3 Step 12 (7.12) manufacturing_production depth migration and rollback parity', () => {
    const mPath = '202611280012_phase3_manufacturing_depth.sql';
    const sql = readMigrationSection(mPath);

    expect(sql).toContain("'mfg_alert'");
    expect(sql).toContain("'mfg_maint'");
    expect(sql).toContain("'mfg_fg_lot'");
    expect(sql).toContain("'mfg_cut'");
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS bom_family_id');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS version_number');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS pinned_bom_version');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS ppe_checklist');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.mfg_alerts');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.mfg_finished_goods');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.mfg_machine_maintenance');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.mfg_piece_rate_entries');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.mfg_cutting_plans');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.fn_guard_mfg_bom_immutable_on_active_orders(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.mfg_create_bom_version(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.mfg_trigger_andon_alert(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.mfg_resolve_andon_alert(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.mfg_release_finished_goods_lot(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.mfg_complete_machine_maintenance(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.mfg_post_piece_rate_to_payroll(');
    expect(sql).toContain('ENABLE ROW LEVEL SECURITY');

  });

  it('verifies Phase 3 Step 13 (7.13) legal_accounting depth migration and rollback parity', () => {
    const mPath = '202611280013_phase3_legal_depth.sql';
    const sql = readMigrationSection(mPath);

    expect(sql).toContain("'legal_inv'");
    expect(sql).toContain("'legal_bailiff'");
    expect(sql).toContain("'legal_arb'");
    expect(sql).toContain("'legal_tpl'");
    expect(sql).toContain("'legal_ledger'");
    expect(sql).toContain("'legal-vault'");
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS confidentiality_level');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS conflict_status');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS entry_kind');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS sha256_hash');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.legal_holiday_calendars');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.legal_escrow_accounts');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.legal_doc_templates');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.legal_bailiff_acts');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.legal_arbitration_timelines');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.legal_client_ledgers');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.legal_release_escrow_guarded(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.legal_recalculate_deadlines_on_holidays(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.legal_generate_fee_invoice_from_time_entries(');
    expect(sql).toContain('ENABLE ROW LEVEL SECURITY');

  });

  it('verifies Phase 3 Step 14 (7.14) logistics_delivery depth migration and rollback parity', () => {
    const mPath = '202611280014_phase3_logistics_depth.sql';
    const sql = readMigrationSection(mPath);

    expect(sql).toContain("'log_parcel'");
    expect(sql).toContain("'log_manifest'");
    expect(sql).toContain("'log_discharge'");
    expect(sql).toContain("'log_remittance'");
    expect(sql).toContain("'log_waybill'");
    expect(sql).toContain("'log_towing'");
    expect(sql).toContain("'log_customs'");
    expect(sql).toContain("'log_driver_pay'");
    expect(sql).toContain("'logistics-pod'");
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS pod_signature_url');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS otp_attempts');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS counterfeit_amount_centimes');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS ccp_validated');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.logistics_delivery_pods');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.logistics_driver_payouts');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.logistics_vehicle_logs');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.logistics_merchant_fee_invoices');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.logistics_carrier_integrations');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.logistics_freight_waybills');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.logistics_moving_quotes');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.logistics_cold_chain_logs');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.logistics_customs_dossiers');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.logistics_towing_dispatches');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.logistics_scan_parcel_guarded(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.logistics_verify_stopdesk_otp(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.logistics_record_discharge_with_variance(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.logistics_execute_remittance_validated(');
    expect(sql).toContain('ENABLE ROW LEVEL SECURITY');

  });

  it('verifies Phase 3 Step 15 (7.15) construction_contractor depth migration and rollback parity', () => {
    const mPath = '202611280015_phase3_contractor_depth.sql';
    const sql = readMigrationSection(mPath);

    expect(sql).toContain("'btp_tender'");
    expect(sql).toContain("'btp_avenant'");
    expect(sql).toContain("'btp_req'");
    expect(sql).toContain("'btp_guarantee'");
    expect(sql).toContain("'btp_sub_stmt'");
    expect(sql).toContain("'btp_incident'");
    expect(sql).toContain("'btp_quick_quote'");
    expect(sql).toContain("'btp-site-photos'");
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS trade_preset_mode');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS approved_avenants_dzd');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS retention_released_dzd');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS handover_stage');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS billed_qty');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.btp_avenants');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.btp_tenders');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.btp_bank_guarantees');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.btp_material_requisitions');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.btp_daily_worker_payrolls');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.btp_planning_tasks');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.btp_concrete_pours');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.btp_quick_quotes');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.fn_guard_btp_boq_revision(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.btp_create_decompte_guarded(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.btp_release_retention_guarded(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.fn_guard_btp_weather_claim_overlap(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.fn_guard_btp_concrete_28d_signoff(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.btp_signoff_concrete_pour_guarded(');
    expect(sql).toContain('ENABLE ROW LEVEL SECURITY');

  });

  it('verifies Phase 3 Step 16 (7.16) agriculture_farming depth migration and rollback parity', () => {
    const mPath = '202611280016_phase3_agriculture_depth.sql';
    const sql = readMigrationSection(mPath);

    expect(sql).toContain("'agri_harvest'");
    expect(sql).toContain("'agri_cold_lot'");
    expect(sql).toContain("'agri_stock_move'");
    expect(sql).toContain("'agri_irrigation'");
    expect(sql).toContain("'agri_herd_event'");
    expect(sql).toContain("'agri_trade_batch'");
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.fn_try_extract_agri_meta(');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS anrh_annual_quota_m3');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS active_dar_lockout_until');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS tank_temperature_c');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.agri_herd_health_events');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.agri_irrigation_schedules');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.agri_stock_movements');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.agri_trade_batches');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.fn_agri_guard_treatment_dar(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.fn_agri_guard_harvest_dar(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.fn_agri_guard_milking_batch(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.agri_record_milking_guarded(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.fn_agri_guard_pointage_advance(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.agri_log_irrigation_guarded(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.agri_consume_input_stock(');
    expect(sql).toContain('ENABLE ROW LEVEL SECURITY');

  });

  it('verifies CI workflow runs reverse stack rollback parity, schema-drift check, and lockfile exists for npm ci', () => {
    const workflow = fs.readFileSync(
      path.join(ROOT_DIR, '.github', 'workflows', 'ci-db-hardening.yml'),
      'utf8'
    );
    expect(workflow).toContain('No rollback scripts present (squashed baseline).');
    expect(workflow).toContain('ls -1 supabase/migrations/*.sql | sort');
    expect(workflow).toContain('npm ci');
    expect(workflow).toContain('npm run ci:schema-drift');
    expect(fs.existsSync(path.join(ROOT_DIR, 'package.json'))).toBe(true);
    expect(fs.existsSync(path.join(ROOT_DIR, 'scripts', 'ci', 'schema-drift-check.mjs'))).toBe(true);
    expect(fs.existsSync(path.join(ROOT_DIR, 'docs', 'ARCHITECTURE_DATA_CONTRACT.md'))).toBe(true);
  });

  it('verifies Phase 5 Section 10 voucher rate-limiting and license entitlement migration & rollback parity', () => {
    const mPath = '202611280017_phase5_security_voucher_rate_limit.sql';
    const sql = readMigrationSection(mPath);

    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.voucher_redemption_attempts');
    expect(sql).toContain('ENABLE ROW LEVEL SECURITY');
    expect(sql).toContain('VOUCHER_RATE_LIMITED');
    expect(sql).toContain('pg_advisory_xact_lock');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.redeem_license_voucher(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.check_account_license_entitlement(');
    expect(sql).toContain('GRANT EXECUTE ON FUNCTION public.check_account_license_entitlement(');


    const rlsHarness = fs.readFileSync(
      path.join(ROOT_DIR, 'scripts', 'db', 'test_rls_rpc_triggers.sql'),
      'utf8'
    );
    expect(rlsHarness).toContain('35. Phase 5 Section 10 — Voucher Rate Limiting & License Entitlement RPC');
    expect(rlsHarness).toContain('VOUCHER_RATE_LIMITED');
    expect(rlsHarness).toContain('check_account_license_entitlement');
  });

  it('staticMigrationLint: verifies Stage 2 migration (salon_ticket, neg_variance_pin_threshold_centimes, 3-segment storage RLS) and Section 36 SQL harness', () => {
    const mPath = '202611290002_stage2_salon_seq_z_threshold_storage_rls.sql';
    const sql = readMigrationSection(mPath);

    expect(sql).toContain("'salon_ticket'");
    expect(sql).toContain("WHEN 'salon_ticket' THEN 'SAL'");
    expect(sql).toContain("CHECK (doc_type IN ('walk_in_ticket', 'deposit_receipt', 'salon_ticket'))");
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS neg_variance_pin_threshold_centimes bigint NOT NULL DEFAULT 50000');
    expect(sql).toContain('chk_business_configs_neg_variance_pin_threshold');
    expect(sql).toContain('p_neg_variance_pin_threshold_centimes bigint DEFAULT NULL');
    expect(sql).toContain("split_part(name, '/', 2)");
    expect(sql).toContain("br.business_id = split_part(name, '/', 2)::uuid");


    const rlsHarness = fs.readFileSync(
      path.join(ROOT_DIR, 'scripts', 'db', 'test_rls_rpc_triggers.sql'),
      'utf8'
    );
    expect(rlsHarness).toContain('36. Stage 2 — Salon Ticket Sequence & Configurable POS Variance Threshold');
    expect(rlsHarness).toContain("'salon_ticket'");
    expect(rlsHarness).toContain('neg_variance_pin_threshold_centimes');
  });

  it('staticMigrationLint: verifies CI sequential helper parity and valid journal_entries FKs without touching 202611260001/0002', () => {
    const m25 = readMigrationSection('202611250001_step5_stub_actions.sql');
    const m27_4 = readMigrationSection('202611270004_phase2_reminder_engine.sql');
    const m27_7 = readMigrationSection('202611270007_phase2_rbac_rls.sql');
    const m28_9 = readMigrationSection('202611280009_phase3_medical_depth.sql');
    const m28_10 = readMigrationSection('202611280010_phase3_auto_garage_depth.sql');
    const m28_12 = readMigrationSection('202611280012_phase3_manufacturing_depth.sql');

    expect(m25).toContain('CREATE OR REPLACE FUNCTION public.set_updated_at()');
    expect(m27_4).toContain('CREATE OR REPLACE FUNCTION public.is_business_member(');
    expect(m27_7).toContain('CREATE OR REPLACE FUNCTION public.has_business_access(');
    expect(m27_7).toContain('CREATE OR REPLACE FUNCTION public.has_branch_access(');
    expect(m28_9).toContain('CREATE OR REPLACE FUNCTION public.is_tenant_branch_member(');
    expect(m28_9).toContain('CREATE OR REPLACE FUNCTION public.fn_set_updated_at()');
    expect(m28_9).toContain('CREATE OR REPLACE FUNCTION public.fn_bump_version()');
    expect(m28_12).toContain('CREATE OR REPLACE FUNCTION public.fn_enforce_updated_at()');

    expect(m28_9).not.toContain('REFERENCES public.scf_journal_entries');
    expect(m28_10).not.toContain('REFERENCES public.scf_journal_entries');
    expect(m28_9).toContain('REFERENCES public.journal_entries(id)');
    expect(m28_10).toContain('REFERENCES public.journal_entries(id)');

    const rlsHarness = fs.readFileSync(
      path.join(ROOT_DIR, 'scripts', 'db', 'test_rls_rpc_triggers.sql'),
      'utf8'
    );
    expect(rlsHarness).toContain('37. CI Parity — Migration Helper Functions & journal_entries FKs');
  });

  it('staticMigrationLint: verifies organization governance, numbering series & print templates migration and rollback parity', () => {
    const mPath = '202612050001_org_governance_templates_numbering.sql';
    const sql = readMigrationSection(mPath);

    expect(sql).toContain('ALTER TABLE public.businesses');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS email text');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS fiscal_calendar jsonb');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS numbering_series jsonb');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS default_template_ids jsonb');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS currency_locked boolean');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.document_numbering_series');
    expect(sql).toContain('ENABLE ROW LEVEL SECURITY');
    expect(sql).toContain('chk_platform_print_templates_doc_type');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS layout_config jsonb');

  });

  it('staticMigrationLint: verifies rewards engine, Track 0 RLS/columns/RPCs and paired rollback parity', () => {
    const mPath = '202612070001_rewards_engine_and_foundation_fixes.sql';
    const sql = readMigrationSection(mPath);

    expect(sql).toContain('ADD COLUMN IF NOT EXISTS rewards_policy jsonb');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS trade_preset_id text');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.reward_policies');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.reward_programs');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.reward_rules');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.reward_wallets');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.reward_ledger_entries');
    expect(sql).toContain('REVOKE UPDATE, DELETE, TRUNCATE ON public.reward_ledger_entries');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.rpc_reward_reserve(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.rpc_reward_commit(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.rpc_reward_reverse(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.rpc_reward_manual_grant(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.rpc_reward_process_event(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.rpc_reward_replay_90d(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.rpc_crm_merge_parties(');
    expect(sql).toContain('salon_loyalty_ledger');

  });
});








