-- ============================================================================
-- Production Hot-Path Indexes (NON-TRANSACTIONAL)
-- ============================================================================
-- Run directly via psql or Supabase SQL Editor (NOT inside BEGIN/COMMIT!).
-- CREATE INDEX CONCURRENTLY cannot execute inside a transaction block.
-- Safe to re-run (all statements use IF NOT EXISTS).
-- ============================================================================

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_card_token_hash_active
  ON public.card (token_hash)
  WHERE deleted_at IS NULL AND token_hash IS NOT NULL;

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_card_event_card_id_at_desc
  ON public.card_event (card_id, at DESC);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_card_scan_logs_card_created_desc
  ON public.card_scan_logs (card_id, created_at DESC);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_gym_members_business_phone_active
  ON public.gym_members (business_id, phone_number)
  WHERE deleted_at IS NULL AND phone_number IS NOT NULL;

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_gym_members_scope_updated_desc
  ON public.gym_members (account_id, business_id, branch_id, updated_at DESC);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_immutable_audit_logs_account_occurred_desc
  ON public.immutable_audit_logs (account_id, occurred_at DESC, id DESC);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_journal_entries_scope_date_desc
  ON public.journal_entries (account_id, business_id, branch_id, entry_date DESC);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_journal_lines_entry_id
  ON public.journal_lines (journal_entry_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_email_send_queue_status_date
  ON public.email_send_queue (status, scheduled_for_date);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_license_vouchers_code_hash
  ON public.license_vouchers (code_hash)
  WHERE code_hash IS NOT NULL;
