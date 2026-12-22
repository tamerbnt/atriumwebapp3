/**
 * Canonical Schema Registry (Phase 5 Section 9).
 *
 * Reconciles SQL tables across `supabase_schema.sql` + `supabase/migrations/*.sql`
 * with TypeScript references in `CATEGORY_TABLE_MAP`, `TABLE_REPLAY_PRIORITY`,
 * and `src/lib/supabase/services/*.ts`.
 *
 * Guarded by `scripts/ci/schema-drift-check.mjs` (`npm run ci:schema-drift`).
 */

export interface ReservedTableEntry {
  table: string;
  category: 'isolated_vertical_staff' | 'child_line_items' | 'isolated_realtime_slice' | 'system_rpc_only';
  rationale: string;
}

/**
 * Legacy queue replay keys kept in `TABLE_REPLAY_PRIORITY` solely so pre-migration
 * browser offline queues flush cleanly after Phase 2 Group A table isolation.
 */
export const LEGACY_QUEUE_TABLE_ALIASES: Readonly<Record<string, string>> = {
  members: 'gym_members',
  re_tenants: 're_clients',
  raw_materials: 'mfg_raw_materials',
  mfg_boms: 'mfg_bom_recipes',
};

/**
 * Tables created and RLS-hardened in SQL migrations (`202611180002`, `202611180003`, etc.)
 * that are intentionally accessed either through parent composite documents/RPCs or reserved
 * as partitioned Group A Realtime/RLS tables while the app transitions onto the unified contract.
 */
export const DOCUMENTED_RESERVED_TABLES: readonly ReservedTableEntry[] = [
  // Per-vertical partitioned staff tables (populated via shared `staff` / `staff_branch_assignments` RPCs)
  { table: 'gym_staff', category: 'isolated_vertical_staff', rationale: 'Isolated membership_session staff table; writes currently route via staffService on `staff`' },
  { table: 'salon_staff', category: 'isolated_vertical_staff', rationale: 'Isolated appointment_service staff table; writes currently route via staffService on `staff`' },
  { table: 'pos_staff', category: 'isolated_vertical_staff', rationale: 'Isolated pos_inventory staff table; writes currently route via staffService on `staff`' },
  { table: 'rental_staff', category: 'isolated_vertical_staff', rationale: 'Isolated rental_booking staff table; writes currently route via staffService on `staff`' },
  { table: 'edu_staff', category: 'isolated_vertical_staff', rationale: 'Isolated education_cohort staff table; writes currently route via staffService on `staff`' },
  { table: 'freelance_staff', category: 'isolated_vertical_staff', rationale: 'Isolated freelance_solo staff table; writes currently route via staffService on `staff`' },
  { table: 'trading_staff', category: 'isolated_vertical_staff', rationale: 'Isolated trading_commercial staff table; writes currently route via staffService on `staff`' },
  { table: 'garage_staff', category: 'isolated_vertical_staff', rationale: 'Isolated auto_garage staff table; writes currently route via staffService on `staff`' },
  { table: 're_staff', category: 'isolated_vertical_staff', rationale: 'Isolated real_estate staff table; writes currently route via staffService on `staff`' },
  { table: 'mfg_staff', category: 'isolated_vertical_staff', rationale: 'Isolated manufacturing_production staff table; writes currently route via staffService on `staff`' },
  { table: 'legal_staff', category: 'isolated_vertical_staff', rationale: 'Isolated legal_accounting staff table; writes currently route via staffService on `staff`' },
  { table: 'logistics_staff', category: 'isolated_vertical_staff', rationale: 'Isolated logistics_delivery staff table; writes currently route via staffService on `staff`' },
  { table: 'btp_staff', category: 'isolated_vertical_staff', rationale: 'Isolated construction_contractor staff table; writes currently route via staffService on `staff`' },
  { table: 'agri_staff', category: 'isolated_vertical_staff', rationale: 'Isolated agriculture_farming staff table; writes currently route via staffService on `staff`' },

  // Parent-embedded JSONB / relational child line tables
  { table: 'gym_sale_items', category: 'child_line_items', rationale: 'Embedded line items within `gym_sales` / `pos_sales` checkout RPCs' },
  { table: 'salon_sale_items', category: 'child_line_items', rationale: 'Embedded line items within `salon_sales` / appointment checkout RPCs' },
  { table: 'pos_sale_items', category: 'child_line_items', rationale: 'Child line items of `pos_sales` persisted via atomic `pos_checkout` JSONB payload' },
  { table: 'rental_booking_addons', category: 'child_line_items', rationale: 'Child add-ons persisted inside `rental_bookings` parent service' },
  { table: 'freelance_invoice_items', category: 'child_line_items', rationale: 'Child line items embedded inside `freelance_invoices` & `unified_documents`' },
  { table: 'trading_commercial_doc_items', category: 'child_line_items', rationale: 'Child lines of `trading_commercial_docs` normalized via parent upsert' },
  { table: 'trading_purchase_doc_items', category: 'child_line_items', rationale: 'Child lines of `trading_purchase_docs` normalized via parent upsert' },
  { table: 'trading_stock_voucher_items', category: 'child_line_items', rationale: 'Child lines of `trading_stock_vouchers` normalized via parent upsert' },
  { table: 'garage_work_order_items', category: 'child_line_items', rationale: 'Child lines of `garage_work_orders` managed via garageService' },
  { table: 'garage_part_requisitions', category: 'child_line_items', rationale: 'Requisition child records stored on `garage_work_orders` + `garage_parts`' },

  // Isolated Group A/B tables reserved for incremental vertical consolidation
  { table: 'gym_registrations', category: 'isolated_realtime_slice', rationale: 'Reserved isolated registration slice; active queue uses `gym_registration_leads`' },
  { table: 'gym_products', category: 'isolated_realtime_slice', rationale: 'Reserved isolated shop products slice; active retail stock routes via `pos_products` / `wms_*`' },
  { table: 'gym_sales', category: 'isolated_realtime_slice', rationale: 'Reserved isolated gym sales ledger; active checkout routes via `pos_sales` / `unified_documents`' },
  { table: 'salon_products', category: 'isolated_realtime_slice', rationale: 'Reserved isolated salon retail products; consolidated via `pos_products`' },
  { table: 'freelance_services', category: 'isolated_realtime_slice', rationale: 'Reserved freelance catalog table; consolidated into `category_formules`' },
  { table: 'mfg_batches', category: 'isolated_realtime_slice', rationale: 'Reserved manufacturing batch table; active production lots live on `mfg_orders` + `wms_stock_lots`' },
  { table: 'legal_disbursements', category: 'isolated_realtime_slice', rationale: 'Reserved legal disbursements ledger; consolidated inside `legal_escrow_movements` + `legal_invoices`' },
  { table: 'logistics_tickets', category: 'isolated_realtime_slice', rationale: 'Reserved logistics support tickets table provisioned for merchant portal phase' },
];

export const DOCUMENTED_RESERVED_TABLE_SET = new Set(
  DOCUMENTED_RESERVED_TABLES.map((entry) => entry.table)
);
