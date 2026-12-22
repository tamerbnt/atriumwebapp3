import type { Database, StaffRoleEnum } from './types';
import type {
  Account,
  Business,
  Branch,
  Device,
  Member,
  StaffMember,
  RegistrationLead,
  StaffRole,
  Appointment,
  Product,
  Sale,
  StaffAttendanceLogRecord,
  StaffSalaryAdvance,
  StaffPayrollRunRecord,
  StaffPayrollSlipRecord,
  BusinessCategoryConfig,
  CategoryFormule,
  CategoryPromotion,
  PromotionAppliesTo,
  PromotionDiscountType,
  PromotionRedemption,
  PromotionSourceType,
  BusinessCategory,
  CurrencyCode,
  CategoryFormuleType,
  FormuleDurationUnit,
} from '../../types/index';
import { parseAttendanceDayStatusFromNotes } from '../../utils/algerianPayroll';
import { resolveBusinessSize } from '../../utils/roleCatalog';

type DbBusiness = Database['public']['Tables']['businesses']['Row'];
type DbBranch = Database['public']['Tables']['branches']['Row'];
type DbDevice = Database['public']['Tables']['devices']['Row'];

export const mapStaffRoleToDb = (role: StaffRole): StaffRoleEnum => {
  switch (role) {
    case 'Owner':
      return 'owner';
    case 'Manager':
      return 'manager';
    case 'Cashier':
      return 'cashier';
    case 'Technician':
      return 'technician';
    case 'Stylist':
      return 'stylist';
    case 'Waiter':
      return 'waiter';
    case 'AgencyDirector':
      return 'agency_director';
    case 'ProjectManager':
      return 'project_manager';
    case 'Creative':
      return 'creative';
    case 'FieldSupervisor':
      return 'field_supervisor';
    case 'HrCasting':
      return 'hr_casting';
    case 'Accountant':
      return 'accountant';
    default: {
      const normalized = String(role || '').toLowerCase().trim();
      if (
        normalized === 'owner' ||
        normalized === 'gerant' ||
        normalized === 'directeur_general' ||
        normalized === 'admin' ||
        normalized === 'avocat_associe' ||
        normalized === 'notaire_titulaire' ||
        normalized === 'expert_comptable' ||
        normalized === 'managing_partner' ||
        normalized === 'medecin_chef'
      ) {
        return 'owner';
      }
      if (normalized === 'direction' || normalized === 'agency_director' || normalized === 'agencydirector') {
        return 'agency_director';
      }
      if (normalized === 'chef_projet' || normalized === 'project_manager' || normalized === 'projectmanager') {
        return 'project_manager';
      }
      if (normalized === 'crea' || normalized === 'creative') {
        return 'creative';
      }
      if (
        normalized === 'accountant' ||
        normalized.includes('comptab') ||
        normalized === 'daf' ||
        normalized.includes('auditor') ||
        normalized.includes('auditeur') ||
        normalized.includes('credit_controller') ||
        normalized === 'cac'
      ) {
        return 'accountant';
      }
      if (
        normalized === 'hr_casting' ||
        normalized === 'hrcasting' ||
        normalized === 'rh' ||
        normalized === 'drh'
      ) {
        return 'hr_casting';
      }
      if (
        normalized === 'field_supervisor' ||
        normalized === 'fieldsupervisor' ||
        normalized === 'superviseur' ||
        normalized === 'supervisor' ||
        normalized.includes('conducteur') ||
        normalized.includes('regisseur')
      ) {
        return 'field_supervisor';
      }
      if (
        normalized.includes('cashier') ||
        normalized.includes('caisse') ||
        normalized.includes('scolarite')
      ) {
        return 'cashier';
      }
      if (
        normalized.includes('manager') ||
        normalized.includes('director') ||
        normalized.includes('directeur') ||
        normalized.includes('chef') ||
        normalized.includes('supervis') ||
        normalized.includes('gestionnaire') ||
        normalized.includes('dispatcher') ||
        normalized.includes('coordinator') ||
        normalized.includes('cadre') ||
        normalized === 'doctor'
      ) {
        return 'manager';
      }
      if (
        normalized.includes('tech') ||
        normalized.includes('mecanic') ||
        normalized.includes('magasin') ||
        normalized.includes('operateur') ||
        normalized.includes('qualit') ||
        normalized.includes('maint') ||
        normalized.includes('sorter') ||
        normalized.includes('atelier')
      ) {
        return 'technician';
      }
      if (normalized.includes('stylist') || normalized.includes('esthetic') || normalized.includes('therap')) {
        return 'stylist';
      }
      if (normalized.includes('waiter') || normalized.includes('serveur') || normalized.includes('kitchen')) {
        return 'waiter';
      }
      return 'staff';
    }
  }
};

export const mapDbRoleToStaffRole = (dbRole: string): StaffRole => {
  switch ((dbRole || '').toLowerCase()) {
    case 'owner':
      return 'Owner';
    case 'manager':
      return 'Manager';
    case 'cashier':
      return 'Cashier';
    case 'technician':
      return 'Technician';
    case 'stylist':
      return 'Stylist';
    case 'waiter':
      return 'Waiter';
    case 'agency_director':
      return 'AgencyDirector';
    case 'project_manager':
      return 'ProjectManager';
    case 'creative':
      return 'Creative';
    case 'field_supervisor':
      return 'FieldSupervisor';
    case 'hr_casting':
      return 'HrCasting';
    case 'accountant':
      return 'Accountant';
    default:
      return 'Staff';
  }
};

export const mapAccountFromDb = (row: any): Account => ({
  id: row.id,
  fullName: row.full_name || 'Account Owner',
  email: row.email,
  phone: row.phone_number || row.phone || undefined,
  avatarId: row.avatar_id || undefined,
  isActive: row.is_active,
  createdAt: row.created_at,
});

export const mapBusinessFromDb = (
  row: Omit<DbBusiness, 'updated_at'> & {
    updated_at?: string;
    version?: number;
    archived_at?: string | null;
    archived_by?: string | null;
  }
): Business => ({
  id: row.id,
  accountId: row.account_id,
  category: row.category,
  name: row.name,
  displayName: row.display_name || row.name,
  address: row.address || undefined,
  phone: row.phone || undefined,
  email: (row as { email?: string | null }).email || undefined,
  logoUrl: row.logo_url || undefined,
  isActive: row.is_active,
  archivedAt: row.archived_at || undefined,
  archivedBy: row.archived_by || undefined,
  version: row.version != null ? Number(row.version) : undefined,
  createdAt: row.created_at,
});

export const mapBranchFromDb = (
  row: Omit<DbBranch, 'updated_at'> & {
    updated_at?: string;
    version?: number;
    operational_status?: string | null;
    ramp_up_until?: string | null;
    capacity_unit?: string | null;
    capacity_count?: number | null;
    archived_at?: string | null;
    archived_by?: string | null;
  }
): Branch => ({
  id: row.id,
  accountId: row.account_id,
  businessId: row.business_id,
  name: row.name,
  code: row.code || 'BR-01',
  address: row.address || undefined,
  phone: row.phone || undefined,
  isMainBranch: row.is_main_branch,
  isActive: row.is_active,
  operationalStatus:
    (row.operational_status as Branch['operationalStatus']) ||
    (row.is_active ? 'active' : 'archived'),
  rampUpUntil: row.ramp_up_until || undefined,
  capacityUnit: row.capacity_unit || undefined,
  capacityCount: row.capacity_count != null ? Number(row.capacity_count) : undefined,
  archivedAt: row.archived_at || undefined,
  archivedBy: row.archived_by || undefined,
  version: row.version != null ? Number(row.version) : undefined,
  createdAt: row.created_at,
});

export const mapDeviceFromDb = (row: DbDevice): Device => ({
  id: row.id,
  accountId: row.account_id,
  branchId: row.branch_id,
  hardwareId: row.hardware_id,
  label: row.label || 'POS Terminal',
  isActive: row.is_active,
  lastSeenAt: row.last_seen_at || new Date().toISOString(),
  registeredAt: row.registered_at,
  version: (row as any).version != null ? Number((row as any).version) : undefined,
});

export const mapStaffFromDb = (row: any, facilityId?: string): StaffMember => {
  const role = mapDbRoleToStaffRole(String(row.role || 'staff'));
  const roleRankMap: Record<StaffRole, number> = {
    Owner: 8,
    Manager: 1,
    Cashier: 2,
    Technician: 3,
    Stylist: 7,
    Waiter: 4,
    Staff: 7,
    AgencyDirector: 20,
    ProjectManager: 10,
    Creative: 5,
  };

  return {
    id: row.id,
    accountId: row.account_id || row.tenant_id,
    businessId: row.business_id || undefined,
    branchId: row.branch_id || row.primary_facility_id || facilityId || undefined,
    tenantId: row.account_id || row.tenant_id,
    facilityId: facilityId || row.branch_id || row.primary_facility_id || '',
    fullName: row.full_name,
    email: row.email || '',
    phoneNumber: row.phone || '',
    avatarId: row.avatar_id || undefined,
    authUserId: row.auth_user_id || undefined,
    role: row.role_key || role,
    roleKey: row.role_key || undefined,
    customJobTitle: row.custom_job_title || undefined,
    gender: row.gender === 'female' || row.gender === 'male' ? row.gender : undefined,
    age: row.age != null ? Number(row.age) : undefined,
    address: row.address || undefined,
    canLoginEmail: row.can_login_email !== undefined ? Boolean(row.can_login_email) : undefined,
    canLoginPhone: row.can_login_phone !== undefined ? Boolean(row.can_login_phone) : undefined,
    canLoginPin: row.can_login_pin !== undefined ? Boolean(row.can_login_pin) : undefined,
    mustChangePassword:
      row.must_change_password !== undefined ? Boolean(row.must_change_password) : undefined,
    roleRank: roleRankMap[role] ?? 7,
    isActive: row.is_active ?? true,
    hireDate: (row.created_at || new Date().toISOString()).split('T')[0],
    salary: Number(row.salary || 0),
    paymentDay: Number(row.payment_day || 1),
    ccpNumber: row.ccp_number || undefined,
    ccpKey: row.ccp_key || undefined,
    bankRib: row.bank_rib || undefined,
    paymentMethod: row.payment_method || 'cash',
    cardId: row.card_id || undefined,
    badgeToken: row.badge_token || undefined,
    chairOrStudio: row.chair_or_studio || undefined,
    serviceCommissionRate:
      row.service_commission_rate != null ? Number(row.service_commission_rate) : undefined,
    retailCommissionRate:
      row.retail_commission_rate != null ? Number(row.retail_commission_rate) : undefined,
    status: row.status || 'active',
    pinCode: '****', // Server stores bcrypt pin_hash; client never hydrates plaintext PINs
    allowedModules: ['dashboard', 'members', 'registrations', 'shop', 'scheduler'],
    version: row.version != null ? Number(row.version) : undefined,
  };
};

export const mapMemberFromDb = (row: any): Member => ({
  id: row.id,
  accountId: row.account_id,
  businessId: row.business_id || undefined,
  branchId: row.branch_id,
  staffId: row.staff_id || undefined,
  tenantId: row.account_id,
  facilityId: row.branch_id,
  fullName: row.full_name,
  email: row.email || '',
  phoneNumber: row.phone_number || row.phone || '',
  cardId: row.card_id || row.rfid_tag || row.barcode || undefined,
  membershipPlanId: row.plan_id || undefined,
  membershipPlanName: row.plan_name || undefined,
  status: row.status || (row.is_active ? 'Active' : 'Expired'),
  startDate: row.start_date || (row.created_at || new Date().toISOString()).split('T')[0],
  expirationDate:
    row.expiration_date || new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0],
  remainingSessions: row.remaining_sessions !== undefined && row.remaining_sessions !== null ? Number(row.remaining_sessions) : 12,
  gender: row.gender || 'Other',
  notes: row.notes || undefined,
  emergencyContactName: row.emergency_contact_name || undefined,
  emergencyContactPhone: row.emergency_contact_phone || undefined,
  profileImageUrl: row.profile_image_url || row.photo_url || undefined,
  autoRenew: row.auto_renew !== undefined ? Boolean(row.auto_renew) : undefined,
  billingCycleDays: row.billing_cycle_days != null ? Number(row.billing_cycle_days) : undefined,
  familyGroupId: row.family_group_id || undefined,
  familyRole: row.family_role || undefined,
  frozenAt: row.frozen_at || undefined,
  freezeUntil: row.freeze_until || undefined,
  freezeDaysUsed: row.freeze_days_used != null ? Number(row.freeze_days_used) : undefined,
  freezeFeeCentimes: row.freeze_fee_centimes != null ? Number(row.freeze_fee_centimes) : undefined,
  freezeReason: row.freeze_reason || undefined,
  qrToken: row.qr_token || undefined,
  balance:
    row.balance != null
      ? Number(row.balance)
      : row.balance_centimes != null
      ? Number(row.balance_centimes) / 100
      : undefined,
  clientType: row.client_type || undefined,
  version: row.version != null ? Number(row.version) : undefined,
  deletedAt: row.deleted_at || undefined,
  createdAt: row.created_at,
  updatedAt: row.updated_at || row.created_at,
});

export const mapLeadFromDb = (row: any): RegistrationLead => {
  const p = (row.payload as any) || {};
  return {
    id: row.id,
    accountId: row.account_id,
    businessId: row.business_id || undefined,
    branchId: row.branch_id,
    staffId: row.staff_id || undefined,
    tenantId: row.account_id,
    facilityId: row.branch_id,
    fullName: row.full_name || p.fullName || p.full_name || 'Web Applicant',
    email: row.email || p.email || '',
    phoneNumber: row.phone_number || p.phoneNumber || p.phone || '',
    source: row.source || p.source || 'Web Form',
    status:
      row.status === 'Approved' || row.status === 'approved'
        ? 'Approved'
        : row.status === 'Declined' || row.status === 'declined'
        ? 'Declined'
        : 'Pending',
    notes: row.notes || p.notes,
    preferredPlanName: row.preferred_plan_name || p.preferredPlanName,
    version: row.version != null ? Number(row.version) : undefined,
    createdAt: row.requested_at || row.created_at,
    updatedAt: row.processed_at || row.updated_at || row.requested_at || row.created_at,
  };
};

export const mapAppointmentFromDb = (row: any): Appointment => ({
  id: row.id,
  accountId: row.account_id,
  businessId: row.business_id || undefined,
  branchId: row.branch_id,
  staffId: row.stylist_id || row.staff_id || '',
  tenantId: row.account_id,
  facilityId: row.branch_id,
  clientId: row.client_id || '',
  clientName: row.client_name,
  clientPhone: row.client_phone || '',
  staffName: row.staff_name,
  serviceId: row.service_id || '',
  serviceName: row.service_name,
  date: row.appointment_date || row.date,
  startTime: row.start_time,
  endTime: row.end_time,
  durationMinutes: Number(row.duration_minutes || 45),
  price: Number(row.price || 0),
  status: row.status || 'Confirmed',
  notes: row.notes || undefined,
  depositCentimes: row.deposit_centimes != null ? Number(row.deposit_centimes) : undefined,
  depositStatus: row.deposit_status || undefined,
  cancellationCutoffHours: row.cancellation_cutoff_hours != null ? Number(row.cancellation_cutoff_hours) : undefined,
  refundedDepositCentimes: row.refunded_deposit_centimes != null ? Number(row.refunded_deposit_centimes) : undefined,
  allergyOverrideConfirmed: Boolean(row.allergy_override_confirmed),
  bookingChannel: row.booking_channel || undefined,
  consumablesDeducted: Boolean(row.consumables_deducted),
  packageId: row.package_id || undefined,
  giftCardCode: row.gift_card_code || undefined,
  loyaltyPointsUsed: row.loyalty_points_used != null ? Number(row.loyalty_points_used) : undefined,
  loyaltyPointsEarned: row.loyalty_points_earned != null ? Number(row.loyalty_points_earned) : undefined,
  isPaid: row.is_paid !== undefined ? Boolean(row.is_paid) : undefined,
  paymentMethod: row.payment_method || undefined,
  chairId: row.workstation_id || undefined,
  saleId: row.sale_id || undefined,
  retailProductsTotal: row.retail_products_total != null ? Number(row.retail_products_total) : undefined,
  tipAmount: row.tip_amount != null ? Number(row.tip_amount) : undefined,
  version: row.version != null ? Number(row.version) : undefined,
  createdAt: row.created_at,
});

export const mapProductFromDb = (row: any): Product => ({
  id: row.id,
  accountId: row.account_id,
  businessId: row.business_id || undefined,
  branchId: row.branch_id,
  staffId: row.staff_id || undefined,
  tenantId: row.account_id,
  facilityId: row.branch_id,
  name: row.name,
  description: row.description || '',
  price: { amount: Number(row.price_amount ?? row.price ?? 0), currency: 'DZD' },
  cost: { amount: Number(row.cost_amount ?? row.cost ?? 0), currency: 'DZD' },
  stockQuantity: Number(row.stock_quantity || 0),
  sku: row.sku || 'SKU-GEN',
  barcode: row.barcode || undefined,
  unit: row.unit || undefined,
  category: String(row.category || 'General'),
  imageUrl: row.image_url || undefined,
  reorderLevel: Number(row.reorder_level || 5),
  isActive: row.is_active ?? true,
  isPinned: Boolean(row.is_pinned),
  variants: Array.isArray(row.variants) ? row.variants : undefined,
  modifierGroups: Array.isArray(row.modifier_groups) ? row.modifier_groups : undefined,
  recipeBom: Array.isArray(row.recipe_bom) ? row.recipe_bom : undefined,
  isWeighted: row.is_weighted != null ? Boolean(row.is_weighted) : undefined,
  pluCode: row.plu_code || undefined,
  expiryDate: row.expiry_date || undefined,
  version: row.version != null ? Number(row.version) : undefined,
});

export const mapSaleFromDb = (row: any): Sale => ({
  id: row.id,
  accountId: row.account_id,
  businessId: row.business_id || undefined,
  branchId: row.branch_id,
  staffId: row.staff_id || undefined,
  tenantId: row.account_id,
  facilityId: row.branch_id,
  memberId: row.customer_id || row.member_id || undefined,
  memberName: row.customer_name || row.member_name || undefined,
  totalAmount: Number(row.total_amount || 0),
  tipAmount: row.tip_centimes != null ? Number(row.tip_centimes) / 100 : undefined,
  orderChannel: row.order_channel || undefined,
  tableId: row.table_id || undefined,
  tableLabel: row.table_label || undefined,
  deliveryAddress: row.delivery_address || undefined,
  deliveryCourier: row.delivery_courier || undefined,
  deliveryFee: row.delivery_fee_centimes != null ? Number(row.delivery_fee_centimes) / 100 : undefined,
  paymentMethod: row.payment_method || 'Cash',
  status: (row.status || 'Completed') as Sale['status'],
  items: Array.isArray(row.items) ? row.items : [],
  notes: row.notes || undefined,
  voidedByStaffId: row.voided_by_staff_id || undefined,
  voidReason: row.void_reason || undefined,
  voidPinVerified: row.void_pin_verified != null ? Boolean(row.void_pin_verified) : undefined,
  voidedAt: row.voided_at || undefined,
  version: row.version != null ? Number(row.version) : undefined,
  createdAt: row.sold_at || row.created_at,
});

export const mapAttendanceLogFromDb = (row: any): StaffAttendanceLogRecord => ({
  id: row.id,
  accountId: row.account_id,
  businessId: row.business_id,
  branchId: row.branch_id,
  staffId: row.staff_id,
  staffName: row.staff_name,
  staffRole: row.staff_role,
  timestamp: row.log_timestamp,
  date: row.log_date,
  type: row.type,
  method: row.method,
  source: row.source || row.method || 'kiosk',
  enteredBy: row.entered_by || undefined,
  enteredByName: row.entered_by_name || undefined,
  terminalId: row.terminal_id || undefined,
  notes: row.notes || undefined,
  dayStatus: row.day_status || parseAttendanceDayStatusFromNotes(row.notes) || undefined,
  version: row.version != null ? Number(row.version) : undefined,
});

export const mapSalaryAdvanceFromDb = (row: any): StaffSalaryAdvance => ({
  id: row.id,
  accountId: row.account_id,
  businessId: row.business_id,
  branchId: row.branch_id,
  staffId: row.staff_id,
  staffName: row.staff_name,
  amountDzd: Number(row.amount_dzd || 0),
  dateIssued: row.date_issued,
  paymentMethod: row.payment_method,
  reason: row.reason || undefined,
  voucherNumber: row.voucher_number,
  status: row.status,
  deductedInPeriod: row.deducted_in_period || undefined,
  version: row.version != null ? Number(row.version) : undefined,
});

export const mapPayrollRunFromDb = (row: any): StaffPayrollRunRecord => ({
  id: row.id,
  accountId: row.account_id,
  businessId: row.business_id,
  branchId: row.branch_id,
  category: row.category || undefined,
  periodMonth: Number(row.period_month),
  periodYear: Number(row.period_year),
  title: row.title,
  status: row.status,
  runType: (row.run_type || 'regular') as 'regular' | 'adjustment',
  adjustmentSeq: row.adjustment_seq != null ? Number(row.adjustment_seq) : 0,
  rateSetId: row.rate_set_id ?? null,
  rateBasis: (row.rate_basis || (row.rate_set_id ? 'versioned' : 'legacy')) as 'legacy' | 'versioned',
  rateSnapshot: row.rate_snapshot ?? null,
  calculationVersion:
    row.calculation_version ||
    row.rate_snapshot?.calculationVersion ||
    'dz-payroll-v1-legacy',
  roundingMode: row.rate_snapshot?.roundingMode || undefined,
  totalGrossCotisable: Number(row.total_gross_cotisable || 0),
  totalCnasSalarial: Number(row.total_cnas_salarial || 0),
  totalCnasPatronal: Number(row.total_cnas_patronal || 0),
  totalIrg: Number(row.total_irg || 0),
  totalNet: Number(row.total_net || 0),
  slipsCount: Number(row.slips_count || 0),
  approvedAt: row.approved_at || undefined,
  approvedBy: row.approved_by || null,
  version: row.version != null ? Number(row.version) : undefined,
  createdAt: row.created_at,
});

export const mapPayrollSlipFromDb = (row: any): StaffPayrollSlipRecord => ({
  id: row.id,
  payrollRunId: row.payroll_run_id,
  staffId: row.staff_id,
  matricule: row.matricule,
  staffFullName: row.staff_full_name,
  role: row.role,
  periodMonth: Number(row.period_month),
  periodYear: Number(row.period_year),
  periodLabel: row.period_label,
  baseSalary: Number(row.base_salary || 0),
  actualBaseSalary: Number(row.actual_base_salary || 0),
  workedDays: Number(row.worked_days ?? 0),
  standardDays: Number(row.standard_days ?? 0),
  coachingCommission: Number(row.coaching_commission || 0),
  primesCotisables: Array.isArray(row.primes_cotisables) ? row.primes_cotisables : [],
  salaireBrutCotisable: Number(row.salaire_brut_cotisable || 0),
  cnasSalarial: Number(row.cnas_salarial || 0),
  cnasPatronal: Number(row.cnas_patronal || 0),
  salaireBrutImposable: Number(row.salaire_brut_imposable || 0),
  irgTax: Number(row.irg_tax || 0),
  primesNonImposables: Array.isArray(row.primes_non_imposables) ? row.primes_non_imposables : [],
  acomptesDeduits: Number(row.acomptes_deduits || 0),
  autresRetenues: Number(row.autres_retenues || 0),
  netAPayer: Number(row.net_a_payer || 0),
  paymentMethod: row.payment_method,
  ccpNumber: row.ccp_number || undefined,
  ccpKey: row.ccp_key || undefined,
  bankRib: row.bank_rib || undefined,
  nss: row.nss || undefined,
  isPaid: Boolean(row.is_paid),
  paidDate: row.paid_date || undefined,
  receiptNumber: row.receipt_number,
  calculationVersion:
    row.calculation_version ||
    row.rate_snapshot?.calculationVersion ||
    'dz-payroll-v1-legacy',
  roundingMode: row.rate_snapshot?.roundingMode || undefined,
  rateSetId: row.rate_set_id ?? null,
  rateBasis: (row.rate_basis || (row.rate_set_id ? 'versioned' : 'legacy')) as 'legacy' | 'versioned',
  rateSnapshot: row.rate_snapshot ?? null,
  version: row.version != null ? Number(row.version) : undefined,
});

export const mapBusinessConfigFromDb = (row: any): BusinessCategoryConfig => {
  const category = (row.category || 'membership_session') as BusinessCategory;
  const onboardingContext = (
    row.onboarding_context && typeof row.onboarding_context === 'object' ? row.onboarding_context : {}
  ) as any;
  const resolvedSize = resolveBusinessSize(
    { businessSize: row.business_size, onboardingContext, category },
    category
  );
  const categorySettings = (
    row.category_settings && typeof row.category_settings === 'object' ? row.category_settings : {}
  ) as any;
  const rawMotionTier = categorySettings.defaultMotionTier;
  const defaultMotionTier =
    rawMotionTier === 'full' || rawMotionTier === 'lite' || rawMotionTier === 'off'
      ? rawMotionTier
      : undefined;
  return {
    id: row.id,
    accountId: row.account_id || undefined,
    businessId: row.business_id,
    branchId: row.branch_id || undefined,
    category,
    businessSize: resolvedSize,
    currency: (row.currency || 'DZD') as CurrencyCode,
    defaultTvaRate: Number(row.default_tva_rate ?? 19),
    applyTimbreFiscal: Boolean(row.apply_timbre_fiscal ?? true),
    fiscalProfile: (row.fiscal_ids && typeof row.fiscal_ids === 'object' ? row.fiscal_ids : {}) as any,
    onboardingContext: {
      ...onboardingContext,
      teamScale: onboardingContext.teamScale || resolvedSize,
    },
    categorySettings,
    defaultMotionTier,
    fiscalCalendar: row.fiscal_calendar && typeof row.fiscal_calendar === 'object' && Object.keys(row.fiscal_calendar).length > 0
      ? row.fiscal_calendar
      : categorySettings.__fiscalCalendar,
    numberingSeries: Array.isArray(row.numbering_series) && row.numbering_series.length > 0
      ? row.numbering_series
      : Array.isArray(categorySettings.__numberingSeries)
      ? categorySettings.__numberingSeries
      : undefined,
    defaultTemplateIds: row.default_template_ids && typeof row.default_template_ids === 'object' && Object.keys(row.default_template_ids).length > 0
      ? row.default_template_ids
      : categorySettings.__defaultTemplateIds,
    currencyLocked: Boolean(row.currency_locked ?? categorySettings.__currencyLocked ?? false),
    tradePresetId:
      row.trade_preset_id ||
      categorySettings.__tradePresetId ||
      onboardingContext.selectedTradeId ||
      undefined,
    enabledModules: Array.isArray(row.enabled_modules)
      ? row.enabled_modules
      : Array.isArray(categorySettings.__enabledModules)
      ? categorySettings.__enabledModules
      : undefined,
    disabledModules: Array.isArray(row.disabled_modules)
      ? row.disabled_modules
      : Array.isArray(categorySettings.__disabledModules)
      ? categorySettings.__disabledModules
      : undefined,
    terminologyOverrides:
      (row.terminology_overrides && typeof row.terminology_overrides === 'object'
        ? row.terminology_overrides
        : categorySettings.__terminologyOverrides) || undefined,
    activeFieldSets:
      (row.active_field_sets && typeof row.active_field_sets === 'object'
        ? row.active_field_sets
        : categorySettings.__activeFieldSets) || undefined,
    defaultDocumentTemplate:
      (row.default_document_template && typeof row.default_document_template === 'object'
        ? row.default_document_template
        : categorySettings.__defaultDocumentTemplate) || undefined,
    invoiceFooter: row.invoice_footer || categorySettings.__invoiceFooter || undefined,
    rewardsPolicy:
      (row.rewards_policy && typeof row.rewards_policy === 'object' && Object.keys(row.rewards_policy).length > 0
        ? row.rewards_policy
        : categorySettings.__rewardsPolicy) || undefined,
    setupState: (row.setup_state && typeof row.setup_state === 'object' ? row.setup_state : { dismissed: false }) as BusinessCategoryConfig['setupState'],
    negativeVariancePinThresholdCentimes:
      row.neg_variance_pin_threshold_centimes != null
        ? Number(row.neg_variance_pin_threshold_centimes)
        : 50000,
    version: row.version != null ? Number(row.version) : undefined,
    updatedAt: row.updated_at || undefined,
  };
};

export const mapCategoryFormuleFromDb = (row: any): CategoryFormule => ({
  id: row.id,
  accountId: row.account_id || undefined,
  businessId: row.business_id,
  branchId: row.branch_id || undefined,
  category: (row.category || 'membership_session') as BusinessCategory,
  formuleType: (row.formule_type || 'pos_combo') as CategoryFormuleType,
  code: row.code || undefined,
  name: row.name,
  description: row.description || undefined,
  priceAmount: Number(row.price_amount ?? 0),
  ratePercent: Number(row.rate_percent ?? 0),
  durationValue: Number(row.duration_value ?? 0),
  durationUnit: (row.duration_unit || 'days') as FormuleDurationUnit,
  currency: (row.currency || 'DZD') as CurrencyCode,
  taxRate: Number(row.tax_rate ?? 19),
  metadata: (row.metadata && typeof row.metadata === 'object' ? row.metadata : {}) as Record<string, any>,
  isActive: row.is_active ?? true,
  sortOrder: Number(row.sort_order ?? 0),
  version: row.version != null ? Number(row.version) : undefined,
  createdAt: row.created_at || undefined,
  updatedAt: row.updated_at || undefined,
});

export const mapCategoryPromotionFromDb = (row: any): CategoryPromotion => ({
  id: row.id,
  accountId: row.account_id || undefined,
  businessId: row.business_id,
  branchId: row.branch_id || null,
  category: (row.category || 'pos_inventory') as BusinessCategory,
  code: row.code || undefined,
  name: row.name,
  description: row.description || undefined,
  discountType: (row.discount_type || 'percent') as PromotionDiscountType,
  discountValue: Number(row.discount_value ?? 0),
  maxDiscountCapDzd: row.max_discount_cap_dzd != null ? Number(row.max_discount_cap_dzd) : null,
  minOrderAmountDzd: Number(row.min_order_amount_dzd ?? 0),
  appliesTo: (row.applies_to || 'all') as PromotionAppliesTo,
  targetIds: Array.isArray(row.target_ids) ? row.target_ids : [],
  validFrom: row.valid_from || null,
  validTo: row.valid_to || null,
  activeDaysOfWeek: Array.isArray(row.active_days_of_week) ? row.active_days_of_week.map(Number) : [],
  happyHourStart: row.happy_hour_start || null,
  happyHourEnd: row.happy_hour_end || null,
  usageLimitTotal: row.usage_limit_total != null ? Number(row.usage_limit_total) : null,
  usageLimitPerCustomer: row.usage_limit_per_customer != null ? Number(row.usage_limit_per_customer) : null,
  usedCount: Number(row.used_count ?? 0),
  autoApply: row.auto_apply ?? true,
  stackable: row.stackable ?? false,
  taxDiscountMode: 'pre_tax_discount',
  currency: (row.currency || 'DZD') as CurrencyCode,
  isActive: row.is_active ?? true,
  version: row.version != null ? Number(row.version) : undefined,
  createdAt: row.created_at || undefined,
  updatedAt: row.updated_at || undefined,
});

export const mapPromotionRedemptionFromDb = (row: any): PromotionRedemption => ({
  id: row.id,
  accountId: row.account_id || undefined,
  businessId: row.business_id,
  branchId: row.branch_id || null,
  promotionId: row.promotion_id,
  promotionCode: row.promotion_code || undefined,
  promotionName: row.promotion_name || undefined,
  partyId: row.party_id || null,
  customerName: row.customer_name || undefined,
  sourceType: (row.source_type || 'pos_sale') as PromotionSourceType,
  sourceId: String(row.source_id || ''),
  orderSubtotalHtDzd: Number(row.order_subtotal_ht_dzd ?? 0),
  discountAppliedDzd: Number(row.discount_applied_dzd ?? 0),
  tvaRate: Number(row.tva_rate ?? 19),
  tvaSavedDzd: Number(row.tva_saved_dzd ?? 0),
  netPayableTtcDzd: Number(row.net_payable_ttc_dzd ?? 0),
  staffId: row.staff_id || undefined,
  redeemedAt: row.redeemed_at || row.created_at || new Date().toISOString(),
});


