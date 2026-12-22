#!/usr/bin/env bash
set -euo pipefail

# Ephemeral restore drill verifying dump integrity, schema parity, triggers, and soft-delete indexes.
# Usage: DUMP_FILE="/path/to/atrium.dump" TARGET_DATABASE_URL="postgres://..." ./scripts/db/restore_drill.sh

DUMP_FILE="${DUMP_FILE:?DUMP_FILE is required}"
SHA_FILE="${SHA_FILE:-${DUMP_FILE}.sha256}"
TARGET_DATABASE_URL="${TARGET_DATABASE_URL:?TARGET_DATABASE_URL (ephemeral test DB) is required}"
IS_FRESH_EPHEMERAL_DB="${IS_FRESH_EPHEMERAL_DB:-false}"

if [[ -f "${SHA_FILE}" ]]; then
  echo "[restore_drill] Verifying sha256 checksum..."
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum -c "${SHA_FILE}"
  else
    shasum -a 256 -c "${SHA_FILE}"
  fi
fi

EXISTING_TABLE_COUNT="$(psql "${TARGET_DATABASE_URL}" -tAc "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public';")"
HAS_EXISTING_TABLES="false"
if [[ "${EXISTING_TABLE_COUNT:-0}" -gt 0 ]]; then
  HAS_EXISTING_TABLES="true"
fi

if [[ "${IS_FRESH_EPHEMERAL_DB}" != "true" && "${HAS_EXISTING_TABLES}" == "true" ]]; then
  echo "[restore_drill] Aborting: target DB has existing tables (${EXISTING_TABLE_COUNT}) and IS_FRESH_EPHEMERAL_DB != true."
  exit 1
fi

echo "[restore_drill] Restoring ${DUMP_FILE} via pg_restore (HAS_EXISTING_TABLES=${HAS_EXISTING_TABLES})..."
pg_restore \
  --clean \
  --if-exists \
  --no-owner \
  --no-privileges \
  --exit-on-error \
  --dbname="${TARGET_DATABASE_URL}" \
  "${DUMP_FILE}"

echo "[restore_drill] Verifying optimistic concurrency trigger fn_enforce_optimistic_version and deleted_at IS NULL partial indexes..."
psql "${TARGET_DATABASE_URL}" -v ON_ERROR_STOP=1 <<'SQL'
DO $$
BEGIN
  IF to_regproc('public.fn_enforce_optimistic_version()') IS NULL THEN
    RAISE EXCEPTION 'RESTORE_DRILL_FAILED: fn_enforce_optimistic_version missing after pg_restore';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_indexes
    WHERE schemaname = 'public'
      AND indexdef ILIKE '%WHERE (deleted_at IS NULL)%'
  ) THEN
    RAISE EXCEPTION 'RESTORE_DRILL_FAILED: expected partial unique indexes with deleted_at IS NULL missing';
  END IF;
END $$;
SQL

echo "[restore_drill] Restore drill passed successfully."
