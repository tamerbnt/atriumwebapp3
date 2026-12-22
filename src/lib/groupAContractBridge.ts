import {
  getUnifiedSliceSnapshot,
  hydrateUnifiedSliceFromRemote,
  scheduleVaultSliceWrite,
} from './unifiedCategoryStore';

export interface GroupASliceDescriptor {
  stateKey: string;
  sliceKey: string;
  table: string;
}

/**
 * Canonical registry mapping all 8 Group A business verticals' state arrays
 * onto branch-scoped IndexedDB Vault slices (`atrium_unified_vault_v1`).
 * Ensures Group A (Cat 1-8) and Group B + Agriculture (Cat 9-16) share one
 * branch-sliced Vault + DataAccessContract persistence backbone alongside core org state.
 */
export const GROUP_A_SLICE_SPECS: readonly GroupASliceDescriptor[] = [
  // Cat 1: Membership & Session
  { stateKey: 'members', sliceKey: 'group_a:members', table: 'gym_members' },
  { stateKey: 'leads', sliceKey: 'group_a:leads', table: 'gym_registration_leads' },
  { stateKey: 'schedule', sliceKey: 'group_a:schedule', table: 'gym_schedule_events' },
  { stateKey: 'classEnrollments', sliceKey: 'group_a:class_enrollments', table: 'gym_class_enrollments' },
  { stateKey: 'memberCheckIns', sliceKey: 'group_a:member_check_ins', table: 'gym_check_ins' },
  { stateKey: 'walkInTickets', sliceKey: 'group_a:walk_in_tickets', table: 'gym_walk_in_tickets' },

  // Cat 2: Appointment & Service
  { stateKey: 'appointments', sliceKey: 'group_a:appointments', table: 'salon_appointments' },
  { stateKey: 'servicesCatalog', sliceKey: 'group_a:services_catalog', table: 'salon_services' },
  { stateKey: 'salonWorkstations', sliceKey: 'group_a:salon_workstations', table: 'salon_workstations' },
  { stateKey: 'stylistSchedules', sliceKey: 'group_a:stylist_schedules', table: 'salon_stylist_schedules' },
  { stateKey: 'salonPrepaidPackages', sliceKey: 'group_a:salon_prepaid_packages', table: 'salon_prepaid_packages' },
  { stateKey: 'salonGiftCards', sliceKey: 'group_a:salon_gift_cards', table: 'salon_gift_cards' },
  { stateKey: 'salonLoyaltyLedger', sliceKey: 'group_a:salon_loyalty_ledger', table: 'salon_loyalty_ledger' },
  { stateKey: 'salonConsentForms', sliceKey: 'group_a:salon_consent_forms', table: 'salon_consent_forms' },
  { stateKey: 'salonHammamSessions', sliceKey: 'group_a:salon_hammam_sessions', table: 'salon_hammam_sessions' },

  // Cat 3: POS & Inventory
  { stateKey: 'products', sliceKey: 'group_a:products', table: 'pos_products' },
  { stateKey: 'sales', sliceKey: 'group_a:sales', table: 'pos_sales' },
  { stateKey: 'parkedOrders', sliceKey: 'group_a:parked_orders', table: 'pos_parked_orders' },
  { stateKey: 'stockMovements', sliceKey: 'group_a:stock_movements', table: 'pos_stock_movements' },
  { stateKey: 'posCashSessions', sliceKey: 'group_a:pos_cash_sessions', table: 'pos_cash_sessions' },
  { stateKey: 'posCashMovements', sliceKey: 'group_a:pos_cash_movements', table: 'pos_cash_movements' },
  { stateKey: 'posZReports', sliceKey: 'group_a:pos_z_reports', table: 'pos_z_reports' },
  { stateKey: 'posFloorTables', sliceKey: 'group_a:pos_floor_tables', table: 'pos_floor_tables' },
  { stateKey: 'posKitchenOrders', sliceKey: 'group_a:pos_kitchen_orders', table: 'pos_kitchen_orders' },
  { stateKey: 'posCustomerCreditEntries', sliceKey: 'group_a:pos_credit_entries', table: 'pos_credit_entries' },
  { stateKey: 'posOpticalPrescriptions', sliceKey: 'group_a:pos_optical_prescriptions', table: 'pos_optical_prescriptions' },

  // Cat 4: Project & Milestone
  { stateKey: 'pmClients', sliceKey: 'group_a:pm_clients', table: 'pm_clients' },
  { stateKey: 'pmProjects', sliceKey: 'group_a:pm_projects', table: 'pm_projects' },
  { stateKey: 'pmMilestones', sliceKey: 'group_a:pm_milestones', table: 'pm_milestones' },
  { stateKey: 'pmPrintOrders', sliceKey: 'group_a:pm_print_orders', table: 'pm_print_orders' },
  { stateKey: 'pmBatDeliverables', sliceKey: 'group_a:pm_bat_deliverables', table: 'pm_bat_deliverables' },
  { stateKey: 'pmTalents', sliceKey: 'group_a:pm_talents', table: 'pm_talents' },
  { stateKey: 'pmMissions', sliceKey: 'group_a:pm_missions', table: 'pm_missions' },
  { stateKey: 'pmAttendances', sliceKey: 'group_a:pm_attendances', table: 'pm_attendances' },
  { stateKey: 'pmExpenses', sliceKey: 'group_a:pm_expenses', table: 'pm_expenses' },
  { stateKey: 'pmPayrollBatches', sliceKey: 'group_a:pm_payroll_batches', table: 'pm_payroll_batches' },
  { stateKey: 'pmCcpSlips', sliceKey: 'group_a:pm_ccp_slips', table: 'pm_ccp_slips' },
  { stateKey: 'pmEquipmentStock', sliceKey: 'group_a:pm_equipment_stock', table: 'pm_equipment_stock' },
  { stateKey: 'pmTimesheets', sliceKey: 'group_a:pm_timesheets', table: 'pm_timesheets' },
  { stateKey: 'pmClientPortalReviews', sliceKey: 'group_a:pm_client_portal_reviews', table: 'pm_client_portal_reviews' },

  // Cat 5: Rental & Booking
  { stateKey: 'rentableUnits', sliceKey: 'group_a:rentable_units', table: 'rental_units' },
  { stateKey: 'rentalBookings', sliceKey: 'group_a:rental_bookings', table: 'rental_bookings' },
  { stateKey: 'rentalRenters', sliceKey: 'group_a:rental_renters', table: 'rental_renters' },
  { stateKey: 'securityDeposits', sliceKey: 'group_a:security_deposits', table: 'rental_security_deposits' },
  { stateKey: 'rentalPricingRules', sliceKey: 'group_a:rental_pricing_rules', table: 'rental_pricing_rules' },
  { stateKey: 'rentalContractTemplates', sliceKey: 'group_a:rental_contract_templates', table: 'rental_contract_templates' },
  { stateKey: 'rentalAssetLogs', sliceKey: 'group_a:rental_asset_logs', table: 'rental_asset_logs' },
  { stateKey: 'rentalCoworkingSubscriptions', sliceKey: 'group_a:rental_coworking_subs', table: 'rental_coworking_subscriptions' },

  // Cat 6: Education & Cohort
  { stateKey: 'eduCourses', sliceKey: 'group_a:edu_courses', table: 'edu_courses' },
  { stateKey: 'eduClassrooms', sliceKey: 'group_a:edu_classrooms', table: 'edu_classrooms' },
  { stateKey: 'eduCohorts', sliceKey: 'group_a:edu_cohorts', table: 'edu_cohorts' },
  { stateKey: 'eduStudents', sliceKey: 'group_a:edu_students', table: 'edu_students' },
  { stateKey: 'eduEnrollments', sliceKey: 'group_a:edu_enrollments', table: 'edu_enrollments' },
  { stateKey: 'eduSessions', sliceKey: 'group_a:edu_sessions', table: 'edu_sessions' },
  { stateKey: 'eduAttendance', sliceKey: 'group_a:edu_attendance', table: 'edu_attendance' },
  { stateKey: 'eduGrades', sliceKey: 'group_a:edu_grades', table: 'edu_grades' },
  { stateKey: 'eduCertificates', sliceKey: 'group_a:edu_certificates', table: 'edu_certificates' },
  { stateKey: 'eduAdmissions', sliceKey: 'group_a:edu_admissions', table: 'edu_admissions' },
  { stateKey: 'eduParentComms', sliceKey: 'group_a:edu_parent_comms', table: 'edu_parent_comms' },
  { stateKey: 'eduVacataireLogs', sliceKey: 'group_a:edu_vacataire_logs', table: 'edu_vacataire_logs' },
  { stateKey: 'eduDrivingLogs', sliceKey: 'group_a:edu_driving_logs', table: 'edu_driving_logs' },
  { stateKey: 'eduK12Services', sliceKey: 'group_a:edu_k12_services', table: 'edu_k12_services' },

  // Cat 7: Freelance & Solo
  { stateKey: 'freelanceClients', sliceKey: 'group_a:freelance_clients', table: 'freelance_clients' },
  { stateKey: 'freelanceProjects', sliceKey: 'group_a:freelance_projects', table: 'freelance_projects' },
  { stateKey: 'timeLogs', sliceKey: 'group_a:time_logs', table: 'freelance_time_logs' },
  { stateKey: 'freelanceInvoices', sliceKey: 'group_a:freelance_invoices', table: 'freelance_invoices' },
  { stateKey: 'freelanceProposals', sliceKey: 'group_a:freelance_proposals', table: 'freelance_proposals' },
  { stateKey: 'freelanceExpenses', sliceKey: 'group_a:freelance_expenses', table: 'freelance_expenses' },
  { stateKey: 'freelanceAeConfigs', sliceKey: 'group_a:freelance_ae_configs', table: 'freelance_ae_configs' },
  { stateKey: 'freelanceContractTemplates', sliceKey: 'group_a:freelance_contract_templates', table: 'freelance_contract_templates' },
  { stateKey: 'freelanceClientContracts', sliceKey: 'group_a:freelance_client_contracts', table: 'freelance_client_contracts' },
  { stateKey: 'freelanceTranslationEntries', sliceKey: 'group_a:freelance_translation_entries', table: 'freelance_translation_entries' },
  { stateKey: 'freelancePhotoShoots', sliceKey: 'group_a:freelance_photo_shoots', table: 'freelance_photo_shoots' },

  // Cat 8: Trading & Commercial
  { stateKey: 'b2bClients', sliceKey: 'group_a:b2b_clients', table: 'trading_b2b_clients' },
  { stateKey: 'b2bSuppliers', sliceKey: 'group_a:b2b_suppliers', table: 'trading_b2b_suppliers' },
  { stateKey: 'warehouses', sliceKey: 'group_a:warehouses', table: 'trading_warehouses' },
  { stateKey: 'commercialDocs', sliceKey: 'group_a:commercial_docs', table: 'trading_commercial_docs' },
  { stateKey: 'purchaseDocs', sliceKey: 'group_a:purchase_docs', table: 'trading_purchase_docs' },
  { stateKey: 'stockVouchers', sliceKey: 'group_a:stock_vouchers', table: 'trading_stock_vouchers' },
  { stateKey: 'tradingPriceLists', sliceKey: 'group_a:trading_price_lists', table: 'trading_price_lists' },
  { stateKey: 'tradingDeliveryRounds', sliceKey: 'group_a:trading_delivery_rounds', table: 'trading_delivery_rounds' },
  { stateKey: 'tradingRepCommissions', sliceKey: 'group_a:trading_rep_commissions', table: 'trading_rep_commissions' },
] as const;

type BranchScopedRecord = {
  id: string;
  branchId?: string;
  facilityId?: string;
  deletedAt?: string | null;
};

function belongsToBranch(row: BranchScopedRecord, branchId: string): boolean {
  if (!row || row.deletedAt) return false;
  const rowBranch = row.branchId || row.facilityId;
  return Boolean(rowBranch) && rowBranch === branchId;
}

/**
 * Mirrors active-branch records for all 8 Group A verticals into the branch-sliced
 * IndexedDB Vault (`atrium_unified_vault_v1`) so persistence & eviction work uniformly
 * across all 16 business categories.
 */
export function syncGroupABranchSlicesToVault(
  state: Record<string, unknown>,
  branchId?: string
): void {
  const safeBranchId = branchId || (typeof state.currentBranchId === 'string' ? state.currentBranchId : '');
  if (!safeBranchId) return;

  for (const spec of GROUP_A_SLICE_SPECS) {
    const raw = state[spec.stateKey];
    if (!Array.isArray(raw)) continue;
    const branchRows = (raw as BranchScopedRecord[]).filter((row) => belongsToBranch(row, safeBranchId));
    scheduleVaultSliceWrite(safeBranchId, spec.sliceKey, branchRows);
  }
}

/**
 * Reads a branch-scoped Group A slice directly from the Unified IndexedDB Vault.
 */
export function readGroupABranchSliceFromVault<T extends { id: string }>(
  branchId: string,
  sliceKey: string
): T[] {
  if (!branchId) return [];
  return getUnifiedSliceSnapshot<T[]>(branchId, sliceKey, []);
}

/**
 * Hydrates any Group A branch slices stored in the Unified IndexedDB Vault when switching
 * onto a branch whose active records aren't yet loaded in hot memory.
 */
export function buildGroupAVaultHydrationPatch(
  state: Record<string, unknown>,
  branchId?: string
): Record<string, unknown> {
  if (!branchId) return {};
  const patch: Record<string, unknown> = {};

  for (const spec of GROUP_A_SLICE_SPECS) {
    const existing = state[spec.stateKey];
    if (!Array.isArray(existing)) continue;
    const vaultRows = getUnifiedSliceSnapshot<BranchScopedRecord[]>(branchId, spec.sliceKey, []);
    if (vaultRows.length === 0) continue;

    const existingIds = new Set((existing as BranchScopedRecord[]).map((item) => item.id));
    const missing = vaultRows.filter((row) => row?.id && !existingIds.has(row.id) && !row.deletedAt);
    if (missing.length > 0) {
      patch[spec.stateKey] = [...(existing as BranchScopedRecord[]), ...missing];
    }
  }

  return patch;
}

/**
 * Reconciles remote rows for a Group A slice into both hot state arrays and the
 * branch-sliced IndexedDB Vault.
 */
export function hydrateGroupAVaultSlice<T extends { id: string }>(
  branchId: string,
  sliceKey: string,
  rows: T[]
): T[] {
  return hydrateUnifiedSliceFromRemote<T>(branchId, sliceKey, rows);
}
