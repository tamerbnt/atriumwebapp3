// Atrium ERP & CRM — Core Type Definitions

export type BusinessCategory =
  | 'membership_session'       // Gym & Fitness (FacilityType: 1)
  | 'appointment_service'      // Salon & Beauty (FacilityType: 5)
  | 'pos_inventory'            // Restaurant & Retail (FacilityType: 6)
  | 'project_milestone'        // Projects & Agency (FacilityType: 13)
  | 'rental_booking'           // Universal Rentals (Hotels, Venues, Cars, Gear) (FacilityType: 14)
  | 'education_cohort'         // Education & Training (FacilityType: 15)
  | 'freelance_solo'           // Freelancers & Solo Work (FacilityType: 16)
  | 'trading_commercial'       // B2B Trading & Wholesale (FacilityType: 17)
  | 'medical_clinic'           // Universal Healthcare & Clinical Practice (FacilityType: 18)
  | 'auto_garage'              // Automotive Repair, Garages & Fleet (FacilityType: 19)
  | 'real_estate'              // Real Estate Brokerage & Property Leases (FacilityType: 20)
  | 'manufacturing_production' // Light Manufacturing & Workshop BOM (FacilityType: 21)
  | 'legal_accounting'         // Law Firms, Notaries & Accounting Cabinets (FacilityType: 22)
  | 'logistics_delivery'       // Couriers, Parcel Dispatch & COD Logistics (FacilityType: 23)
  | 'construction_contractor'  // BTP, General Contracting & Progress Billings (FacilityType: 24)
  | 'agriculture_farming';     // Agro-Business, Crop Parcels & Livestock (FacilityType: 25);

export type SupportedLanguage = 'en' | 'fr' | 'ar';
export type BusinessSize = 'solo' | 'small' | 'mid' | 'large';
export type AppTheme = 'light' | 'dark';
export type AppThemeMode = 'auto' | 'light' | 'dark';
export type MeshThemeId =
  | 'spectrum'
  | 'aurora'
  | 'sunrise'
  | 'cotton'
  | 'mist'
  | 'peach';
export type AppPalette =
  | 'default'
  | 'calm'
  | 'color'
  | 'pro'
  | 'dune'
  | 'orchid'
  | 'cobalt'
  | 'mocha'
  | 'emerald'
  | 'signal'
  | 'glacier'
  | 'ruby'
  | MeshThemeId;
export type AppDensity = 'compact' | 'default' | 'comfortable';
export type AppMotionTier = 'full' | 'lite' | 'off';

export type MemberStatus =
  | 'Active'
  | 'Expired'
  | 'Frozen'
  | 'Suspended'
  | 'Pending'
  | 'Banned'
  | 'Lead'
  | 'Unknown';

export type Gender = 'Male' | 'Female' | 'Other';

export interface Money {
  amount: number;
  currency: string;
}

export interface Account {
  id: string;
  fullName: string;
  email: string;
  phone?: string;
  avatarId?: string;
  isActive: boolean;
  createdAt: string;
}

export interface Business {
  id: string;
  accountId: string;
  category: BusinessCategory;
  name: string;
  displayName: string;
  address?: string;
  phone?: string;
  email?: string;
  logoUrl?: string;
  isActive: boolean;
  defaultBranchId?: string;
  archivedAt?: string;
  archivedBy?: string;
  version?: number;
  createdAt: string;
}

export type BranchOperationalStatus = 'active' | 'ramping' | 'paused' | 'archived';

export interface Branch {
  id: string;
  accountId: string;
  businessId: string;
  name: string;
  code: string;
  address?: string;
  city?: string;
  phone?: string;
  isMainBranch: boolean;
  isActive: boolean;
  operationalStatus?: BranchOperationalStatus;
  rampUpUntil?: string;
  capacityUnit?: string;
  capacityCount?: number;
  archivedAt?: string;
  archivedBy?: string;
  version?: number;
  createdAt: string;
}

export interface Device {
  id: string;
  accountId: string;
  branchId: string;
  hardwareId: string;
  label: string;
  isActive: boolean;
  lastSeenAt: string;
  registeredAt: string;
  version?: number;
}

export type SubscriptionBillingCycle = 'monthly' | 'yearly' | 'lifetime' | 'trial';

export type CanonicalSubscriptionStatus =
  | 'trialing'
  | 'active'
  | 'grace_period'
  | 'expired'
  | 'suspended'
  | 'cancelled';

export type SubscriptionStatus = CanonicalSubscriptionStatus | 'trial' | 'grace';

export interface SubscriptionPlanLimits {
  businesses?: number;
  branches?: number;
  devices?: number;
  staff?: number;
  websites?: number;
  [key: string]: number | undefined;
}

export interface SubscriptionPlanFeatures {
  cross_branch_reports?: boolean;
  shared_members?: boolean;
  branch_website?: boolean;
  custom_website?: boolean;
  [key: string]: boolean | undefined;
}

export interface SubscriptionPlanCategoryOverride {
  limits?: Partial<SubscriptionPlanLimits>;
  features?: Partial<SubscriptionPlanFeatures>;
}

export interface SubscriptionUsageSnapshot {
  businesses?: number;
  branches?: number;
  devices?: number;
  staff?: number;
  websites?: number;
  [key: string]: number | undefined;
}

export interface SubscriptionPlan {
  id: string;
  code?: string;
  name:
    | 'Free Web'
    | 'Free Trial'
    | 'Essential'
    | 'Growth'
    | 'Business'
    | 'Scale'
    | 'Starter'
    | 'Pro'
    | 'Enterprise'
    | (string & {});
  tierRank: 0 | 1 | 2 | 3 | 4;
  sortOrder?: number;
  catalogVersion?: number;
  isActive?: boolean;
  isPublic?: boolean;
  maxBusinesses: number;
  maxBranches: number;
  maxDevices: number;
  maxStaff: number;
  maxWebsites?: number;
  crossBranchReports: boolean;
  sharedMembers: boolean;
  branchWebsiteIncluded?: boolean;
  customWebsiteIncluded?: boolean;
  isFreeTier: boolean;
  trialDays: number;
  gracePeriodDays?: number;
  lifetimeAllowed?: boolean;
  monthlyPriceDzd?: number;
  yearlyPriceDzd?: number;
  lifetimePriceDzd?: number | null;
  currency?: string;
  priceLabel: string;
  limits?: SubscriptionPlanLimits;
  features?: SubscriptionPlanFeatures;
  categoryOverrides?: Record<string, SubscriptionPlanCategoryOverride>;
  displayMeta?: Record<string, unknown>;
  updatedAt?: string;
}

export interface AccountSubscription {
  id: string;
  accountId: string;
  planId: string;
  status: SubscriptionStatus;
  rawStatus?: CanonicalSubscriptionStatus;
  isLifetime: boolean;
  billingCycle?: SubscriptionBillingCycle;
  trialStartedAt?: string;
  trialEndsAt?: string;
  currentPeriodStart?: string;
  currentPeriodEnd?: string;
  periodAnchorDay?: number;
  graceStartedAt?: string;
  graceEndsAt?: string;
  cancelledAt?: string;
  cancelAtPeriodEnd?: boolean;
  lastVerifiedAt?: string;
  pendingPlanId?: string;
  pendingBillingCycle?: SubscriptionBillingCycle;
  pendingEffectiveAt?: string;
  serverNowOffsetMs?: number;
  offlineLeaseExpiresAt?: string;
  writeAllowed?: boolean;
  effectiveLimits?: SubscriptionPlanLimits;
  effectiveFeatures?: SubscriptionPlanFeatures;
  usage?: SubscriptionUsageSnapshot;
  activatedByVoucher?: string;
  plan: SubscriptionPlan;
}

export interface LicenseVoucher {
  id: string;
  code: string; // ATR-{TIER}-{MO|YR|LIFE}-{XXXX}-{XXXX}
  planTier: 1 | 2 | 3 | 4;
  planName:
    | 'Essential'
    | 'Growth'
    | 'Business'
    | 'Scale'
    | 'Starter'
    | 'Pro'
    | 'Enterprise';
  billingCycle?: 'monthly' | 'yearly' | 'lifetime';
  durationMonths: number; // 0 = perpetual lifetime
  isRedeemed: boolean;
  redeemedByAccountId?: string;
  redeemedAt?: string;
}

export interface Member {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  tenantId: string;
  facilityId: string;
  fullName: string;
  email: string;
  phoneNumber: string;
  profileImageUrl?: string;
  cardId?: string; // NFC / Barcode
  status: MemberStatus;
  startDate: string;
  expirationDate: string;
  membershipPlanId?: string;
  membershipPlanName?: string;
  remainingSessions: number;
  dateOfBirth?: string;
  gender: Gender;
  source?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  notes?: string;
  balance?: number;
  balanceLabel?: string;
  segmentData?: Record<string, any>;
  lastVisitDate?: string;
  autoRenew?: boolean;
  billingCycleDays?: number;
  familyGroupId?: string;
  familyRole?: 'primary' | 'dependent';
  frozenAt?: string;
  freezeUntil?: string;
  freezeDaysUsed?: number;
  freezeFeeCentimes?: number;
  freezeReason?: string;
  qrToken?: string;
  cardNumber?: string;
  nfcUid?: string;
  subscriptionStatus?: string;
  crmPartyId?: string;
  clientType?: 'regular' | 'vip' | 'walkin';
  version?: number;
  deletedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface MembershipPlan {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  tenantId: string;
  facilityId: string;
  name: string;
  description: string;
  durationDays: number | null;
  totalSessions?: number | null;
  price: Money;
  isActive: boolean;
  sessionsPerWeek: number; // 0 = unlimited
  isWalkIn: boolean;
  isPersonalTraining: boolean;
  genderRule: 0 | 1 | 2; // 0=Both, 1=Male, 2=Female
  version?: number;
}

export interface RegistrationLead {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  tenantId: string;
  facilityId: string;
  fullName: string;
  email: string;
  phoneNumber: string;
  source: string;
  siteSubmissionId?: string;
  status: 'Pending' | 'Approved' | 'Declined';
  notes?: string;
  preferredPlanId?: string;
  preferredPlanName?: string;
  preferredStartDate?: string;
  interestPayload?: Record<string, any>;
  version?: number;
  createdAt: string;
  updatedAt: string;
}

export type StaffLifecycleStatus = 'active' | 'frozen' | 'vacation' | 'on_leave' | 'terminated';

export type RecruitmentLegalType = 'cdi' | 'cdd' | 'stage' | 'vacataire' | 'prestataire';

export type StaffPaymentMethod = 'cash' | 'ccp' | 'bank_transfer';

export interface StaffPerformanceMetric {
  kpiLabel: string;
  kpiValue: string | number;
  kpiUnit: string;
  targetValue?: number;
  scorePercentage: number;
  history30Days?: number[];
}

export interface StaffCategoryProperties {
  // Medical Polyclinic
  orderRegistrationNumber?: string;
  medicalSpecialty?: string;
  canPrescribe?: boolean;
  // BTP / Construction
  cacobatphCardNumber?: string;
  assignedChantierId?: string;
  safetyCertifications?: string[];
  // Logistics & Delivery
  drivingLicenseCategory?: string;
  assignedVehiclePlate?: string;
  deliveryZoneWilayas?: number[];
  // Light Manufacturing
  assignedWorkstationId?: string;
  machineSafetyClearance?: boolean;
  qualityInspectorClearance?: boolean;
  // Agriculture & Livestock
  assignedParcelId?: string;
  milkingParlorStation?: string;
  phytosanitaryLicense?: boolean;
  // Auto Garage
  assignedBayId?: string;
  technicalSpecialty?: string;
  // Real Estate
  carteProfessionnelleNumber?: string;
  canSignMandates?: boolean;
  // Legal & Notary
  barAssociationNumber?: string;
  swornClerkClearance?: boolean;
  // POS & Retail / Wholesale Trading
  assignedRegisterId?: string;
  maxCashFloatLimit?: number;
  // Salon & Gym / Fitness
  assignedChairOrStudio?: string;
  serviceCommissionRate?: number;
}

export type StaffRole =
  | 'Owner'
  | 'Manager'
  | 'Cashier'
  | 'Technician'
  | 'Stylist'
  | 'Waiter'
  | 'Staff'
  | 'AgencyDirector'
  | 'ProjectManager'
  | 'Creative'
  | 'FieldSupervisor'
  | 'HrCasting'
  | 'Accountant'
  | string;

export interface StaffMember {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  tenantId: string;
  facilityId: string;
  fullName: string;
  email: string;
  phoneNumber: string;
  age?: number;
  address?: string;
  gender?: 'male' | 'female';
  avatarUrl?: string;
  avatarId?: string;
  authUserId?: string;
  role: StaffRole;
  customJobTitle?: string;
  roleRank: number; // 8=Owner, 6=BranchDirector, 4=Manager/Doctor/Director, 2=Supervisor/Cashier, 1=Staff/Operator
  accessScope?: 'global' | 'branch' | 'self';
  isActive: boolean;
  status?: StaffLifecycleStatus;
  hireDate: string;
  terminationDate?: string;
  deletedAt?: string;
  vacationUntil?: string;
  salary: number;
  paymentDay: number; // 1-31
  paymentMethod?: StaffPaymentMethod;
  ccpNumber?: string;
  ccpKey?: string;
  bankRib?: string;
  nss?: string;
  matricule?: string;
  recruitmentType?: RecruitmentLegalType;
  contractType?: string;
  pinCode?: string;
  cardId?: string;
  badgeToken?: string;
  canLoginEmail?: boolean;
  canLoginPhone?: boolean;
  canLoginPin?: boolean;
  /** True when the staff member should change their temporary password on first sign-in. */
  mustChangePassword?: boolean;
  /** Preserves the exact vertical-specific role key when DB chk_role stores a broad enum. */
  roleKey?: string;
  /**
   * Salted PBKDF2-SHA256 hash used strictly in offline/local preview mode.
   * Never sent to Supabase PostgREST; cloud passwords live strictly in auth.users.
   */
  localPasswordHash?: string;
  isClockedInToday?: boolean;
  lastClockInTime?: string;
  lastClockOutTime?: string;
  attendanceLogs?: Array<{ id: string; timestamp: string; type: 'in' | 'out'; method: 'nfc' | 'qr' | 'pin' | 'manual' }>;
  allowedModules: string[];
  // Medical Emergency
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  bloodGroup?: 'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'O+' | 'O-';
  medicalNotes?: string;
  notes?: string;
  // Domain Specific & Performance
  categoryProperties?: StaffCategoryProperties;
  performance?: StaffPerformanceMetric;
  // Category-specific convenience top-level fields (synced with categoryProperties)
  assignedParcelId?: string;
  milkingParlorStation?: string;
  phytosanitaryLicense?: boolean;
  chairOrStudio?: string;
  assignedChairOrStudio?: string;
  serviceCommissionRate?: number;
  retailCommissionRate?: number;
  assignedRegisterId?: string;
  maxCashFloatLimit?: number;
  assignedBayId?: string;
  technicalSpecialty?: string;
  orderRegistrationNumber?: string;
  medicalSpecialty?: string;
  canPrescribe?: boolean;
  cacobatphCardNumber?: string;
  assignedChantierId?: string;
  safetyCertifications?: string[];
  drivingLicenseCategory?: string;
  assignedVehiclePlate?: string;
  deliveryZoneWilayas?: number[];
  assignedWorkstationId?: string;
  machineSafetyClearance?: boolean;
  qualityInspectorClearance?: boolean;
  carteProfessionnelleNumber?: string;
  canSignMandates?: boolean;
  barAssociationNumber?: string;
  swornClerkClearance?: boolean;
  assignedCohortId?: string;
  canSignAttendance?: boolean;
  assignedStageOrHall?: string;
  eventAccessBadge?: string;
  dailyRate?: number;
  portfolioUrl?: string;
  version?: number;
}

export interface Product {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  tenantId: string;
  facilityId: string;
  name: string;
  description: string;
  price: Money;
  cost: Money;
  costPrice?: number;
  stockQuantity: number;
  sku: string;
  barcode?: string;
  unit?: 'pcs' | 'kg' | 'g' | 'l' | 'ml' | 'pack' | 'box' | string;
  taxRate?: number; // e.g. 0, 9, 19 (%)
  category:
    | 'Supplement'
    | 'Equipment'
    | 'Beverage'
    | 'Clothing'
    | 'Service'
    | 'Food'
    | 'Hair Care'
    | 'Skin Care'
    | 'Beauty Products'
    | 'Nails & Spa'
    | 'Accessories'
    | 'Bakery'
    | 'Grocery'
    | 'General'
    | 'Other'
    | (string & {});
  imageUrl?: string;
  reorderLevel: number;
  isActive: boolean;
  isPinned: boolean;
  supplier?: string;
  variants?: ProductVariant[];
  modifierGroups?: ProductModifierGroup[];
  recipeBom?: ProductRecipeIngredient[];
  isWeighted?: boolean;
  pluCode?: string;
  expiryDate?: string;
  depotStockMap?: Record<string, number>;
  version?: number;
}

export interface SaleItem {
  lineId?: string;
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  costPrice?: number;
  barcode?: string;
  unit?: string;
  discount?: number;
  notes?: string;
  variantId?: string;
  variantLabel?: string;
  modifiers?: PosSelectedModifier[];
  modifiersUnitDeltaDzd?: number;
  weightKg?: number;
  pluCode?: string;
}

export interface PaymentDetail {
  method: 'Cash' | 'Card' | 'MemberBalance' | 'BankTransfer' | 'Credit' | 'Mobile';
  amount: number;
  reference?: string;
}

export interface Sale {
  id: string;
  receiptNumber?: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  tenantId: string;
  facilityId: string;
  memberId?: string;
  memberName?: string;
  customerPhone?: string;
  totalAmount: number;
  subtotal?: number;
  discount?: number;
  discountAmount?: number;
  taxAmount?: number;
  tipAmount?: number;
  orderChannel?: PosOrderChannel;
  tableId?: string;
  tableLabel?: string;
  deliveryAddress?: string;
  deliveryCourier?: string;
  deliveryFee?: number;
  paymentMethod: 'Cash' | 'Card' | 'MemberBalance' | 'BankTransfer' | 'Split' | 'Credit';
  payments?: PaymentDetail[];
  amountTendered?: number;
  changeGiven?: number;
  cashierName?: string;
  items: SaleItem[];
  notes?: string;
  status?: 'Completed' | 'Refunded' | 'Voided';
  refundReason?: string;
  refundedAt?: string;
  refundedItems?: Array<{ productId: string; productName: string; quantity: number }>;
  voidedByStaffId?: string;
  voidReason?: string;
  voidPinVerified?: boolean;
  voidedAt?: string;
  source?: string;
  siteSubmissionId?: string;
  stylistId?: string;
  stylistName?: string;
  appointmentId?: string;
  hammamSessionId?: string;
  version?: number;
  createdAt: string;
}

export interface ParkedOrder {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  tenantId: string;
  facilityId: string;
  referenceName: string;
  customerId?: string;
  customerName?: string;
  customerPhone?: string;
  items: SaleItem[];
  discount: number;
  notes?: string;
  createdAt: string;
  subtotal: number;
  totalAmount: number;
  version?: number;
}

export interface StockMovement {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  tenantId: string;
  facilityId: string;
  productId: string;
  productName: string;
  type: 'Sale' | 'Restock' | 'Damage' | 'Return' | 'Adjustment' | 'Initial';
  quantity: number; // positive or negative change
  previousStock: number;
  newStock: number;
  reason?: string;
  createdAt: string;
  createdBy?: string;
  version?: number;
}

export interface ReceiptConfig {
  headerTitle: string;
  subHeader?: string;
  address?: string;
  phone?: string;
  taxId?: string;
  footerMessage?: string;
  showTaxBreakdown: boolean;
  showCashier: boolean;
  showBarcode: boolean;
  version?: number;
}

export interface ScheduleEvent {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  tenantId: string;
  facilityId: string;
  title: string;
  trainerOrStaff: string;
  roomOrArea: string;
  startTime: string;
  endTime: string;
  dayOfWeek: number; // 0=Sunday, 1=Monday...
  capacity: number;
  enrolledCount: number;
  category: string;
  coachConfirmed?: boolean;
  coachConfirmedAt?: string;
  coachConfirmedBy?: string;
  version?: number;
}

export interface GymClassEnrollment {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  eventId: string;
  memberId: string;
  memberName: string;
  status: 'enrolled' | 'waitlisted' | 'cancelled';
  enrolledAt: string;
  cancelledAt?: string;
  notes?: string;
  version?: number;
}

export interface CategoryTerminology {
  members: Record<SupportedLanguage, string>;
  memberSingle: Record<SupportedLanguage, string>;
  registration: Record<SupportedLanguage, string>;
  plan: Record<SupportedLanguage, string>;
  shop: Record<SupportedLanguage, string>;
  scheduler: Record<SupportedLanguage, string>;
  facility: Record<SupportedLanguage, string>;
}

export interface CurrentUser {
  id: string;
  fullName: string;
  email: string;
  phoneNumber?: string;
  role: StaffRole;
  roleRank: number;
  avatar?: string;
  avatarId?: string;
  branchId?: string;
  pinCode?: string;
}

export interface OnboardingParams {
  fullName: string;
  email: string;
  password?: string;
  phone?: string;
  businessName: string;
  category: BusinessCategory;
  branchName: string;
  branchAddress?: string;
  branchPhone?: string;
  wilayaCode?: string;
  voucherCode?: string;
  planTier?:
    | 'free'
    | 'essential'
    | 'growth'
    | 'business'
    | 'scale'
    | 'starter'
    | 'pro'
    | 'enterprise';
  billingCycle?: 'monthly' | 'yearly' | 'lifetime';
  isTrial?: boolean;
  onboardingContext?: OnboardingContext;
  preferences?: {
    language?: SupportedLanguage;
    languageMode?: 'auto' | 'manual';
    themeMode?: AppThemeMode;
    palette?: AppPalette;
    density?: AppDensity;
    motionTier?: AppMotionTier | null;
    soundMuted?: boolean | null;
    soundVolume?: number | null;
  };
}

export type AppointmentStatus = 'Confirmed' | 'InChair' | 'Completed' | 'Cancelled' | 'NoShow' | 'Booked';

export interface ServiceConsumableItem {
  productId: string;
  productName: string;
  quantity: number;
  unit?: string;
}

export interface ServiceItem {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  tenantId?: string;
  facilityId: string;
  name: string;
  category: 'Hair' | 'Nails' | 'Facial' | 'Massage' | 'Bridal' | 'Barber' | 'Tattoo' | 'Laser' | 'Hammam';
  durationMinutes: number;
  price: number;
  colorCode?: string;
  color?: string;
  description?: string;
  costPrice?: number;
  commissionRate?: number;
  bufferMinutes?: number;
  consumables?: ServiceConsumableItem[];
  allergyKeywords?: string[];
  requiresConsent?: boolean;
  isActive?: boolean;
  version?: number;
}

export type AppointmentBookingChannel = 'desk' | 'online' | 'whatsapp' | 'walkin';
export type AppointmentDepositStatus = 'none' | 'held' | 'applied' | 'refunded' | 'forfeited';

export interface Appointment {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  tenantId: string;
  facilityId: string;
  clientId: string;
  clientName: string;
  clientPhone: string;
  staffId: string;
  staffName: string;
  serviceId: string;
  serviceName: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  durationMinutes: number;
  price: number;
  status: AppointmentStatus;
  notes?: string;
  createdAt: string;
  chairId?: string;
  chairName?: string;
  colorFormula?: string;
  hairDiagnostic?: string;
  paymentMethod?: 'Cash' | 'Dahabia_CIB' | 'BaridiMob' | 'Card' | 'MemberBalance' | 'Package' | 'GiftCard';
  isPaid?: boolean;
  stylistCommission?: number;
  retailProductsTotal?: number;
  tipAmount?: number;
  depositCentimes?: number;
  depositStatus?: AppointmentDepositStatus;
  cancellationCutoffHours?: number;
  refundedDepositCentimes?: number;
  allergyOverrideConfirmed?: boolean;
  bookingChannel?: AppointmentBookingChannel;
  consumablesDeducted?: boolean;
  packageId?: string;
  giftCardCode?: string;
  loyaltyPointsUsed?: number;
  loyaltyPointsEarned?: number;
  source?: string;
  siteSubmissionId?: string;
  saleId?: string;
  version?: number;
}

export interface StylistDayHours {
  enabled: boolean;
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  breakStart?: string; // HH:mm
  breakEnd?: string; // HH:mm
}

export interface StylistTimeOffRange {
  id: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  reason?: string;
}

export interface StylistScheduleConfig {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId: string;
  staffName: string;
  salonClosingTime: string; // HH:mm e.g. '20:00'
  weeklyHours: Record<number, StylistDayHours>; // 0=Sun..6=Sat
  timeOffRanges: StylistTimeOffRange[];
  version?: number;
  updatedAt?: string;
}

export interface SalonPrepaidPackage {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  clientId: string;
  clientName: string;
  packageName: string;
  serviceIds: string[];
  categoryFilter?: string;
  totalSessions: number;
  remainingSessions: number;
  priceCentimes: number;
  expiresAt?: string;
  paymentMethod?: string;
  saleId?: string;
  status: 'active' | 'exhausted' | 'expired' | 'refunded';
  createdAt: string;
  version?: number;
}

export interface SalonGiftCard {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  code: string;
  recipientName: string;
  recipientPhone?: string;
  purchaserName?: string;
  initialCentimes: number;
  remainingCentimes: number;
  expiresAt?: string;
  paymentMethod?: string;
  saleId?: string;
  status: 'active' | 'redeemed' | 'expired' | 'void';
  createdAt: string;
  version?: number;
}

export interface SalonLoyaltyEntry {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  clientId: string;
  clientName?: string;
  appointmentId?: string;
  pointsDelta: number;
  balanceAfter: number;
  reason: string;
  recordedAt: string;
  version?: number;
}

export type SalonConsentProtocolType = 'tattoo' | 'laser' | 'chemical' | 'aesthetic' | 'other';

export interface SalonConsentForm {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  clientId: string;
  clientName: string;
  appointmentId?: string;
  serviceId?: string;
  serviceName: string;
  protocolType: SalonConsentProtocolType;
  medicalChecklist: Record<string, boolean>;
  allergiesAcknowledged: boolean;
  signatureDataUrl: string;
  beforePhotoPath?: string;
  afterPhotoPath?: string;
  signedAt: string;
  version?: number;
}

export type HammamGenderBlock = 'women' | 'men' | 'private';
export type HammamSessionStatus = 'Booked' | 'InSession' | 'Completed' | 'Cancelled';

export interface SalonHammamSession {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  cabinName: string;
  genderBlock: HammamGenderBlock;
  clientId?: string;
  clientName: string;
  clientPhone?: string;
  attendantId?: string;
  attendantName?: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  capacity: number;
  bookedCount: number;
  addons: string[]; // e.g. ['Savon Noir', 'Gommage Kessa', 'Argile Ghassoul']
  priceCentimes: number;
  status: HammamSessionStatus;
  isPaid?: boolean;
  paymentMethod?: string;
  saleId?: string;
  notes?: string;
  createdAt: string;
  version?: number;
}

export interface StylistPayout {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId: string;
  staffName: string;
  periodStart: string;
  periodEnd: string;
  totalServicesCount: number;
  totalServiceRevenue: number;
  commissionRate: number; // e.g. 40%
  commissionAmount: number;
  retailSalesCount: number;
  retailSalesRevenue: number;
  retailCommissionAmount: number;
  retailCommissionRate?: number;
  manualAdjustmentDzd?: number;
  totalPayout: number;
  status: 'Pending' | 'Approved' | 'Paid' | 'Voided';
  paidAt?: string;
  paymentMethod?: string;
  notes?: string;
  paymentId?: string;
  payrollRunId?: string;
  version?: number;
}

export interface SalonWorkstation {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  name: string;
  type: 'StylingChair' | 'WashBasin' | 'SpaCabin' | 'NailStation';
  assignedStaffId?: string;
  assignedStaffName?: string;
  isAvailable: boolean;
  version?: number;
}


// ==========================================
// Freelancer & Solo Practitioner (Category 16)
// ==========================================

export type CurrencyCode = 'DZD' | 'EUR' | 'USD';

export type FreelanceClientStatus =
  | 'ActiveRetainer'
  | 'ProjectBased'
  | 'Prospect'
  | 'Archived';

export interface FreelanceClient {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  tenantId: string;
  facilityId: string;
  name: string;
  company?: string;
  email: string;
  phone?: string;
  country?: string;
  currency: CurrencyCode;
  hourlyRate: number;
  status: FreelanceClientStatus;
  avatarUrl?: string;
  monthlyRetainerHours?: number;
  monthlyRetainerAmount?: number;
  notes?: string;
  lifetimeBilled: number;
  crmPartyId?: string;
  version?: number;
  createdAt: string;
}

export type PricingModel = 'Fixed' | 'Hourly' | 'Retainer';

export type DeliverableStage =
  | 'Briefing'
  | 'InProgress'
  | 'ClientReview'
  | 'Approved'
  | 'Billed';

export interface FreelanceDeliverable {
  id: string;
  projectId: string;
  title: string;
  description?: string;
  stage: DeliverableStage;
  estimatedHours: number;
  loggedHours: number;
  dueDate: string;
  isCompleted: boolean;
  version?: number;
}

export interface FreelanceProject {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  tenantId: string;
  facilityId: string;
  clientId: string;
  clientName: string;
  title: string;
  description: string;
  pricingModel: PricingModel;
  currency: CurrencyCode;
  budget: number;
  hourlyRate?: number;
  estimatedHours: number;
  loggedHours: number;
  stage: DeliverableStage;
  startDate: string;
  deadline: string;
  deliverables: FreelanceDeliverable[];
  version?: number;
  createdAt: string;
}

export interface TimeLogEntry {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  tenantId: string;
  facilityId: string;
  clientId: string;
  clientName: string;
  projectId: string;
  projectTitle: string;
  deliverableId?: string;
  deliverableTitle?: string;
  taskDescription: string;
  durationSeconds: number; // in seconds
  isBillable: boolean;
  isInvoiced: boolean;
  rateAtMoment: number;
  currency: CurrencyCode;
  date: string; // YYYY-MM-DD
  startedAt?: string;
  endedAt?: string;
  splitGroupId?: string;
  version?: number;
  createdAt: string;
}

export type InvoiceStatus = 'Draft' | 'Sent' | 'Paid' | 'Overdue';
export type FreelanceRecurrenceInterval = 'weekly' | 'monthly' | 'quarterly' | 'yearly';

export interface FreelanceInvoiceItem {
  id: string;
  description: string;
  quantity: number; // e.g. hours or 1 for fixed milestone
  unitRate: number;
  total: number;
}

export interface FreelanceInvoice {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  tenantId: string;
  facilityId: string;
  clientId: string;
  clientName: string;
  clientCompany?: string;
  clientEmail: string;
  invoiceNumber: string; // e.g. INV-2026-001
  currency: CurrencyCode;
  fxRateToDzd?: number;
  totalAmountDzdCentimes?: number;
  unifiedDocumentId?: string;
  issueDate: string;
  dueDate: string;
  status: InvoiceStatus;
  items: FreelanceInvoiceItem[];
  subtotal: number;
  taxPercent: number; // e.g. 0% for international or 19%
  taxAmount: number;
  totalAmount: number;
  isRecurring?: boolean;
  recurrenceInterval?: FreelanceRecurrenceInterval;
  nextRecurrenceDate?: string;
  lastRemindedAt?: string;
  shareToken?: string;
  notes?: string;
  paymentDetails?: {
    bankName: string;
    accountHolder: string;
    ribOrIban: string;
    swift?: string;
  };
  paidAt?: string;
  version?: number;
  createdAt: string;
}

export type ProposalStatus = 'Pending' | 'Accepted' | 'Declined';

export interface FreelanceProposal {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  tenantId: string;
  facilityId: string;
  clientName: string;
  clientEmail: string;
  clientCompany?: string;
  title: string;
  overview: string;
  scopeItems: string[];
  pricingModel: PricingModel;
  proposedBudget: number;
  currency: CurrencyCode;
  estimatedTimelineWeeks: number;
  validUntil: string;
  status: ProposalStatus;
  version?: number;
  createdAt: string;
}

export type ExpenseCategory =
  | 'Software'
  | 'Hardware'
  | 'Office'
  | 'Subcontractor'
  | 'Travel'
  | 'Other';

export interface FreelanceExpense {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  tenantId: string;
  facilityId: string;
  vendor: string;
  description: string;
  category: ExpenseCategory;
  amount: number;
  currency: CurrencyCode;
  date: string;
  isTaxDeductible: boolean;
  receiptUrl?: string;
  receiptStoragePath?: string;
  receiptFileName?: string;
  receiptMimeType?: string;
  receiptSizeBytes?: number;
  version?: number;
  createdAt: string;
}

export interface ActiveTimerState {
  id?: string;
  isRunning: boolean;
  isPaused: boolean;
  clientId: string;
  clientName: string;
  projectId: string;
  projectTitle: string;
  deliverableId?: string;
  deliverableTitle?: string;
  taskDescription: string;
  elapsedSeconds: number;
  accumulatedSeconds?: number;
  isBillable: boolean;
  isPomodoro: boolean;
  pomodoroRemainingSeconds: number; // 25 mins = 1500
  pomodoroMode: 'work' | 'break';
  startedAt: string | null;
  lastHeartbeatAt?: string | null;
  sourceDeviceId?: string | null;
  version?: number;
}

export interface FreelanceAutoEntrepreneurConfig {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  effectiveFrom: string;
  annualTurnoverCeilingDzd: number;
  contributionRatePct: number;
  taxRatePct: number;
  tradeSpecialty?: string;
  verificationStatus: 'unverified' | 'verified';
  verifiedBy?: string;
  verifiedAt?: string;
  notes?: string;
  version?: number;
  createdAt: string;
}

export type FreelanceContractCategory =
  | 'service_agreement'
  | 'nda'
  | 'retainer_sow'
  | 'translation_terms'
  | 'photography_release';

export interface FreelanceContractTemplate {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  templateKey: string;
  category: FreelanceContractCategory;
  title: string;
  bodyTemplate: string;
  variablesSchema: string[];
  isSystemPreset?: boolean;
  version?: number;
  createdAt: string;
}

export type FreelanceContractStatus = 'draft' | 'sent' | 'signed' | 'cancelled';

export interface FreelanceClientContract {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  clientId: string;
  clientName: string;
  templateId?: string;
  contractNumber: string;
  category: FreelanceContractCategory;
  title: string;
  renderedBody: string;
  currency: CurrencyCode;
  contractValue: number;
  effectiveDate: string;
  expiryDate?: string;
  status: FreelanceContractStatus;
  signedAt?: string;
  signerName?: string;
  signatureHash?: string;
  version?: number;
  createdAt: string;
}

export type TranslationPricingUnit = 'word' | 'page' | 'fixed';
export type TranslationCertificationKind = 'sworn_official' | 'certified_copy' | 'apostille_prep' | 'standard';
export type TranslationRegisterStatus = 'logged' | 'certified' | 'billed' | 'delivered';

export interface FreelanceTranslationEntry {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  registerNumber: string;
  clientId: string;
  clientName: string;
  sourceLanguage: string;
  targetLanguage: string;
  documentTitle: string;
  certificationKind: TranslationCertificationKind;
  pricingUnit: TranslationPricingUnit;
  unitCount: number;
  unitRate: number;
  totalAmount: number;
  currency: CurrencyCode;
  issuedDate: string;
  swornSealRef?: string;
  invoiceId?: string;
  status: TranslationRegisterStatus;
  version?: number;
  createdAt: string;
}

export type PhotoGalleryStatus =
  | 'scheduled'
  | 'shot'
  | 'editing'
  | 'proofing'
  | 'watermarked_preview'
  | 'final_delivered'
  | 'cancelled';

export interface FreelancePhotoShoot {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  clientId: string;
  clientName: string;
  shootTitle: string;
  location?: string;
  shootDate: string;
  startTime: string;
  endTime: string;
  packageName?: string;
  packageFee: number;
  currency: CurrencyCode;
  galleryUrl?: string;
  galleryStatus: PhotoGalleryStatus;
  deliverablesCount: number;
  selectedCount: number;
  watermarkEnabled: boolean;
  invoiceId?: string;
  version?: number;
  createdAt: string;
}

// ==========================================
// Rentals & Venue Management Types
// ==========================================

export type RentalMode = 'venue' | 'vehicle' | 'gear' | 'coworking_desk';
export type RentableUnitType =
  | 'Hall'
  | 'Room'
  | 'Court'
  | 'Studio'
  | 'Desk'
  | 'Equipment'
  | 'Vehicle'
  | 'Gear';
export type RentableUnitStatus = 'Available' | 'Occupied' | 'Maintenance';

export interface RentableUnit {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  tenantId: string;
  facilityId: string;
  name: string;
  code: string;
  type: RentableUnitType;
  rentalMode?: RentalMode;
  capacity: number;
  surfaceAreaSqm?: number;
  hourlyRate: number;
  dailyRate: number;
  currency: 'DZD' | 'EUR' | 'USD' | string;
  amenities: string[];
  status: RentableUnitStatus;
  description: string;
  colorHex?: string;
  serialNumber?: string;
  plateNumber?: string;
  vin?: string;
  makeModel?: string;
  odometerKm?: number;
  fuelLevelPct?: number;
  insuranceExpiry?: string;
  techControlExpiry?: string;
  lastMaintenanceAt?: string;
  maintenanceIntervalKm?: number;
  weekendMultiplier?: number;
  graceMinutes?: number;
  lateHourlyRate?: number;
  version?: number;
  createdAt: string;
  updatedAt?: string;
}

export interface RentalPricingRule {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  name: string;
  unitType?: RentableUnitType | 'All';
  rentalMode?: RentalMode | 'all';
  unitId?: string;
  weekendMultiplier: number;
  weekendDays: number[]; // 0=Sun..6=Sat (Algeria Fri=5, Sat=6)
  seasonStartDate?: string; // YYYY-MM-DD
  seasonEndDate?: string;   // YYYY-MM-DD
  seasonalMultiplier: number;
  flatDailyOverride?: number;
  isActive: boolean;
  version?: number;
  createdAt: string;
  updatedAt: string;
}

export interface RentalPricingBreakdown {
  durationHours: number;
  totalDaysBilled: number;
  weekendHours: number;
  appliedRuleId?: string;
  appliedRuleName?: string;
  weekendMultiplier: number;
  seasonalMultiplier: number;
  baseBeforeRulesDzd: number;
  adjustedBaseDzd: number;
  addonsTotalDzd: number;
  totalDzd: number;
}

export interface RentalStagedPayment {
  id: string;
  label: string;
  percentage: number;
  amountDzd: number;
  dueDate: string; // YYYY-MM-DD
  status: 'pending' | 'partial' | 'paid';
  paidDzd: number;
  paidAt?: string;
  unifiedPaymentId?: string;
}

export interface RentalContractTemplate {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  name: string;
  rentalMode: RentalMode | 'all';
  bodyTemplate: string;
  requireSignature: boolean;
  isDefault?: boolean;
  version?: number;
  createdAt: string;
  updatedAt: string;
}

export interface RentalAssetCheckLog {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  unitId: string;
  unitName: string;
  bookingId?: string;
  logType: 'checkout' | 'checkin' | 'maintenance';
  mileageKm?: number;
  fuelLevelPct?: number;
  serialNumber?: string;
  conditionNotes?: string;
  damageDetected?: boolean;
  damageAmountDzd?: number;
  performedBy?: string;
  loggedAt: string;
  version?: number;
  createdAt: string;
  updatedAt: string;
}

export interface RentalCoworkingSubscription {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  renterId: string;
  renterName: string;
  unitId?: string;
  unitName?: string;
  planName: string;
  planKind: 'monthly_pass' | 'hour_pack';
  includedHours: number;
  usedHours: number;
  monthlyFeeDzd: number;
  startDate: string;
  endDate: string;
  status: 'active' | 'expired' | 'paused';
  autoRenew?: boolean;
  version?: number;
  createdAt: string;
  updatedAt: string;
}

export type BookingStatus = 'Tentative' | 'Confirmed' | 'CheckedIn' | 'Completed' | 'Cancelled';
export type DepositStatus = 'Pending' | 'Held' | 'Refunded' | 'Retained';

export interface BookingAddon {
  id: string;
  name: string;
  unitPrice: number;
  quantity: number;
  totalPrice: number;
}

export interface RentalBooking {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  tenantId: string;
  facilityId: string;
  renterId: string;
  renterName: string;
  renterPhone: string;
  renterEmail?: string;
  renterCompany?: string;
  unitId: string;
  unitName: string;
  unitType: RentableUnitType;
  rentalMode?: RentalMode;
  purpose: string;
  startDateTime: string; // ISO 8601
  endDateTime: string;   // ISO 8601
  durationHours: number;
  attendeeCount: number;
  status: BookingStatus;
  baseAmount: number;
  addonsAmount: number;
  totalAmount: number;
  currency: 'DZD' | 'EUR' | 'USD' | string;
  depositAmount: number; // Caution / security deposit
  depositStatus: DepositStatus;
  paidAmount: number;
  balanceDue: number;
  addons: BookingAddon[];
  contractSigned: boolean;
  contractTemplateId?: string;
  contractSignedAt?: string;
  contractSignerName?: string;
  contractSignatureData?: string;
  pricingBreakdown?: RentalPricingBreakdown;
  seasonalRuleId?: string;
  lateFeeDzd?: number;
  actualReturnAt?: string;
  stagedPaymentSchedule?: RentalStagedPayment[];
  icalUid?: string;
  unifiedDocumentId?: string;
  driverLicenseNumber?: string;
  driverLicenseExpiry?: string;
  mileageOut?: number;
  mileageIn?: number;
  fuelOutPct?: number;
  fuelInPct?: number;
  inspectionNotes?: string;
  notes?: string;
  version?: number;
  createdAt: string;
  updatedAt: string;
}

export interface RentalRenter {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  tenantId: string;
  facilityId: string;
  fullName: string;
  companyName?: string;
  email: string;
  phone: string;
  idDocNumber?: string;
  driverLicenseNumber?: string;
  driverLicenseExpiry?: string;
  crmPartyId?: string;
  totalBookings: number;
  totalSpent: number;
  currency: 'DZD' | 'EUR' | 'USD' | string;
  notes?: string;
  version?: number;
  createdAt: string;
}

export interface SecurityDepositRecord {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  tenantId: string;
  facilityId: string;
  bookingId: string;
  renterName: string;
  unitName: string;
  amount: number;
  originalAmount?: number;
  deductedAmount?: number;
  currency: 'DZD' | 'EUR' | 'USD' | string;
  paymentMethod: 'Cash' | 'Card' | 'Check';
  status: 'Held' | 'Released' | 'Deducted';
  deductionReason?: string;
  depositReceiptNumber?: string;
  printedCount?: number;
  collectedAt: string;
  releasedAt?: string;
  version?: number;
}

export type ToastType = 'success' | 'error' | 'info' | 'warning';
export type ToastSyncStatus = 'saving' | 'synced' | 'local' | 'error' | 'conflict';

export interface ToastNotification {
  id: string;
  opId?: string;
  type: ToastType;
  title: string;
  message: string;
  entityLabel?: string;
  duration?: number;
  syncStatus?: ToastSyncStatus;
  table?: string;
  category?: BusinessCategory;
  hasUndo?: boolean;
  undoLabel?: string;
  onUndo?: () => Promise<void> | void;
  isExiting?: boolean;
  isPaused?: boolean;
  facilityAccent?: string;
  action?: {
    label: string;
    onClick: () => Promise<void> | void;
  };
  createdAt: number;
}

export type UndoOperationType = 'create' | 'edit' | 'status' | 'delete' | 'bulk';
export type UndoVerticalKey = BusinessCategory | 'staff' | 'settings';
export type UndoEntryStatus = 'available' | 'undone' | 'error';

export interface UndoHistoryEntry {
  id: string;
  vertical: UndoVerticalKey;
  businessId: string;
  branchId: string;
  operationType: UndoOperationType;
  summary: string;
  entityLabel?: string;
  affectedCount?: number;
  status: UndoEntryStatus;
  createdAt: number;
  undoneAt?: number;
  canRedo: boolean;
  replayable?: boolean;
  opId?: string;
  lastError?: string;
  undo: () => Promise<void> | void;
  redo?: () => Promise<void> | void;
}

export type NotificationCategory = 'alert' | 'activity' | 'system';

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  type: ToastType;
  category: NotificationCategory;
  read: boolean;
  createdAt: number;
  targetScreen?: string;
  action?: {
    label: string;
    onClick?: () => void;
    targetScreen?: string;
  };
}

// ==========================================
// Education, Academy & Training Types (Category 15)
// ==========================================

export type EduGradeScale = 20 | 100;
export type EduTradeMode = 'academy' | 'k12' | 'driving_school' | 'tutoring';
export type EduDiscountType = 'none' | 'sibling' | 'scholarship' | 'merit' | 'custom';

export interface EduCourse {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  tenantId: string;
  facilityId: string;
  title: string;
  code: string;
  category: 'Language' | 'Technology' | 'Academic' | 'Vocational' | 'Arts' | 'Driving' | 'Sports' | string;
  description: string;
  durationWeeks: number;
  totalHours: number;
  defaultPrice: number;
  currency: string;
  gradeScale?: EduGradeScale;
  tradeMode?: EduTradeMode;
  version?: number;
  createdAt: string;
}

export interface EduClassroom {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  tenantId: string;
  facilityId: string;
  name: string;
  capacity: number;
  hasProjector: boolean;
  hasComputers: boolean;
  colorHex: string;
  version?: number;
  createdAt: string;
}

export type CohortStatus = 'Upcoming' | 'Enrolling' | 'InProgress' | 'Completed' | 'Archived';

export interface EduCohort {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  tenantId: string;
  facilityId: string;
  courseId: string;
  courseTitle: string;
  instructorId: string;
  instructorName: string;
  classroomId?: string;
  classroomName?: string;
  name: string; // e.g. "IELTS Advanced - Batch 04"
  cohortCode?: string;
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
  maxStudents: number;
  enrolledCount: number;
  tuitionFee: number;
  currency: string;
  scheduleSummary: string; // e.g. "Mon & Wed 18:00 - 20:00"
  status: CohortStatus;
  gradeScale?: EduGradeScale;
  tradeMode?: EduTradeMode;
  waitlistEnabled?: boolean;
  syllabusMilestones?: { title: string; completed: boolean }[];
  version?: number;
  createdAt: string;
}

export type StudentStatus = 'Active' | 'Suspended' | 'Graduated' | 'Alumni' | 'Applicant';

export interface EduStudent {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  tenantId: string;
  facilityId: string;
  fullName: string;
  email?: string;
  phone: string;
  guardianName?: string;
  guardianPhone?: string;
  guardianRelation?: 'Father' | 'Mother' | 'Sponsor' | 'Self' | string;
  birthDate?: string;
  nfcBadgeCode?: string;
  studentCardNumber?: string;
  studentCardQr?: string;
  familyGroupId?: string;
  crmPartyId?: string;
  portalAccessEnabled?: boolean;
  portalToken?: string;
  drivingCategory?: string;
  k12TransportRoute?: string;
  k12CanteenPlan?: string;
  schoolGrade?: string; // e.g. "Terminal (BAC)", "Adult Learner", "High School"
  status: StudentStatus;
  attendanceRatePercent?: number;
  notes?: string;
  version?: number;
  createdAt: string;
}

export type EnrollmentPaymentStatus = 'Paid' | 'Partial' | 'Pending' | 'Overdue';

export interface EduTransferHistoryEntry {
  fromCohortId: string;
  fromCohortName?: string;
  toCohortId: string;
  toCohortName?: string;
  transferDate: string;
  carriedCreditCentimes: number;
  reason?: string;
}

export interface EduEnrollment {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  tenantId: string;
  facilityId: string;
  studentId: string;
  studentName: string;
  cohortId: string;
  cohortName: string;
  enrolledAt: string;
  agreedTuition: number;
  discountAmount: number;
  discountReason?: string;
  discountType?: EduDiscountType;
  scholarshipAmount?: number;
  siblingDiscountAmount?: number;
  refundedAmount?: number;
  refundedAmountCentimes?: number;
  paidAmount: number;
  balanceDue: number;
  currency: string;
  paymentStatus: EnrollmentPaymentStatus;
  status: 'Active' | 'Dropped' | 'Completed' | 'Transferred' | 'Waitlisted';
  contractNumber?: string;
  contractSignedAt?: string;
  contractSignerName?: string;
  unifiedDocumentId?: string;
  creditNoteDocumentId?: string;
  transferredFromCohortId?: string;
  transferHistory?: EduTransferHistoryEntry[];
  dunningLevel?: number;
  lastDunningAt?: string;
  installments?: {
    dueDate: string;
    amount: number;
    isPaid: boolean;
    paidAt?: string;
  }[];
  version?: number;
}

export interface EduSession {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  tenantId: string;
  facilityId: string;
  cohortId: string;
  cohortName: string;
  classroomId?: string;
  classroomName?: string;
  instructorId: string;
  instructorName: string;
  date: string; // YYYY-MM-DD
  startTime: string; // "09:00"
  endTime: string;   // "11:00"
  topic?: string;
  homeworkNotes?: string;
  status: 'Scheduled' | 'InProgress' | 'Completed' | 'Cancelled';
  isVacataire?: boolean;
  hourlyRateDzd?: number;
  durationHours?: number;
  payrollPosted?: boolean;
  payrollRunId?: string;
  vehicleId?: string;
  vehicleLabel?: string;
  sessionKind?: 'lecture' | 'driving_lesson' | 'code_exam' | 'practical_exam' | 'lab';
  version?: number;
  createdAt: string;
}

export type AttendanceStatus = 'Present' | 'Absent' | 'Late' | 'Excused';

export interface EduAttendance {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  tenantId: string;
  facilityId: string;
  sessionId: string;
  cohortId: string;
  studentId: string;
  studentName: string;
  status: AttendanceStatus;
  minutesLate?: number;
  excuseNote?: string;
  recordedAt: string;
  markedBy?: string;
  markedAt?: string;
  isLocked?: boolean;
  changeHistory?: Array<{
    previousStatus: AttendanceStatus;
    newStatus: AttendanceStatus;
    changedBy: string;
    changedAt: string;
    reason?: string;
  }>;
  version?: number;
}

export interface EduGrade {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  tenantId: string;
  facilityId: string;
  cohortId: string;
  studentId: string;
  studentName: string;
  assessmentTitle: string; // e.g. "Midterm Exam", "Final Project"
  score: number;
  maxScore: number;
  weightPercent: number;
  teacherRemarks?: string;
  gradedAt: string;
  version?: number;
}

export interface EduCertificate {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  tenantId: string;
  facilityId: string;
  certificateNumber: string;
  studentId: string;
  studentName: string;
  cohortId: string;
  courseTitle: string;
  issueDate: string;
  averageGradeScore?: number;
  honors?: string;
  signatoryName: string;
  signatoryTitle: string;
  verificationHash: string;
  status?: 'active' | 'revoked';
  revokedAt?: string;
  revokedReason?: string;
  reissuedFromId?: string;
  reissueCount?: number;
  version?: number;
  createdAt: string;
}

export type AdmissionStage = 'Inquiry' | 'PlacementTest' | 'TrialClass' | 'Admitted' | 'Enrolled' | 'Declined';

export interface EduAdmissionLead {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  tenantId: string;
  facilityId: string;
  studentName: string;
  email?: string;
  phone: string;
  desiredCourseId: string;
  desiredCourseTitle: string;
  stage: AdmissionStage;
  guardianName?: string;
  placementScore?: string;
  source?: string;
  notes?: string;
  version?: number;
  createdAt: string;
}

export interface EduParentCommunication {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  tenantId: string;
  facilityId: string;
  studentId: string;
  studentName: string;
  guardianName?: string;
  guardianPhone?: string;
  crmPartyId?: string;
  direction: 'outbound' | 'portal_announcement' | 'reply';
  channel: 'portal' | 'whatsapp' | 'email' | 'in_app';
  category: 'general' | 'attendance' | 'grades' | 'dunning' | 'announcement';
  subject: string;
  body: string;
  portalToken?: string;
  readAt?: string;
  sentAt: string;
  version?: number;
  createdAt: string;
  updatedAt?: string;
  deletedAt?: string;
}

export interface EduVacataireLog {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  tenantId: string;
  facilityId: string;
  instructorId: string;
  instructorName: string;
  sessionId?: string;
  cohortId?: string;
  cohortName?: string;
  workDate: string;
  hoursWorked: number;
  hourlyRateCentimes: number;
  grossAmountCentimes: number;
  status: 'pending' | 'posted_to_payroll' | 'cancelled';
  payrollRunId?: string;
  notes?: string;
  version?: number;
  createdAt: string;
  updatedAt?: string;
  deletedAt?: string;
}

export type EduDrivingLogKind =
  | 'driving_hours'
  | 'code_session'
  | 'code_exam'
  | 'circuit_exam'
  | 'road_exam';

export interface EduDrivingLog {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  tenantId: string;
  facilityId: string;
  studentId: string;
  studentName: string;
  instructorId: string;
  instructorName: string;
  vehicleId?: string;
  vehicleLabel?: string;
  vehiclePlate?: string;
  logKind: EduDrivingLogKind;
  scheduledDate: string;
  startTime: string;
  endTime: string;
  hoursLogged: number;
  examResult: 'pending' | 'passed' | 'failed' | 'absent';
  dossierRef?: string;
  notes?: string;
  version?: number;
  createdAt: string;
  updatedAt?: string;
  deletedAt?: string;
}

export interface EduK12Service {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  tenantId: string;
  facilityId: string;
  studentId: string;
  studentName: string;
  serviceType: 'canteen' | 'transport';
  planName: string;
  routeOrDiet?: string;
  pickupStop?: string;
  monthlyFeeCentimes: number;
  status: 'active' | 'paused' | 'cancelled';
  startDate: string;
  endDate?: string;
  checkInToday?: boolean;
  lastCheckInAt?: string;
  notes?: string;
  version?: number;
  createdAt: string;
  updatedAt?: string;
  deletedAt?: string;
}

export interface EduTermReportCard {
  studentId: string;
  studentName: string;
  cohortId: string;
  cohortName: string;
  gradeScale: EduGradeScale;
  weightedAverageOnScale: number;
  normalizedPercent: number;
  classAverageOnScale: number;
  attendanceRatePercent: number;
  presentCount: number;
  lateCount: number;
  absentCount: number;
  decisionLabel: string;
  lines: Array<{
    assessmentTitle: string;
    rawScore: number;
    rawMaxScore: number;
    scaledScore: number;
    weightPercent: number;
    teacherRemarks?: string;
    gradedAt: string;
  }>;
}

// ============================================================================
// Project & Milestone (ProjectMilestone) — NCH Market Activator Types
// ============================================================================

export type PMRole =
  | 'direction'    // General Management & Executive Leadership
  | 'chef_projet'  // Project Manager
  | 'crea'         // Creative & Graphic Design Studio
  | 'superviseur'  // Field Operations Supervisor
  | 'rh'           // HR & Talent Pool Management
  | 'compta'       // Accounting, Payroll & Stock
  | 'account_director'
  | 'cfo_auditor';

// ============================================================================
// Automotive Garage & Fleet Maintenance — Dedicated Role Types
// ============================================================================

export type GarageRole =
  | 'gerant'      // General Manager & Workshop Owner (Executive KPIs, Margins, Overrides)
  | 'reception'   // Service Advisor (Intake Walkaround, 360 Damage, WhatsApp Quotes, Gate Pass)
  | 'reception_caisse'
  | 'chef_atelier'
  | 'mecanicien'  // Workshop Technicians (Bay Kanban, Lift Timers, OBD DTC Codes, Requisitions)
  | 'magasinier'  // Spare Parts Depot (Parts Queue, Bin Locations, Low-Stock POs, Delivery BL)
  | 'caisse'      // Cashier & Fleet Billing (DGI Invoices 19%+Stamp, Bons, Fleet Statements, Z)
  | 'branch_manager'
  | 'fleet_account_manager'
  | 'auditeur_atelier';

// ============================================================================
// Real Estate & Property Brokerage — Dedicated Operational Roles
// ============================================================================

export type RealEstateRole =
  | 'direction'            // Direction & Gérant (All agency screens, KPIs, Settings)
  | 'negociateur'          // Négociateur Commercial (Mandats 09-18, Biens & Titres, Bons de Visite GPS)
  | 'gestionnaire_locatif' // Gestionnaire Locatif (Tableau Baux, Biens Locatifs, Quittances Art. 317, États des Lieux)
  | 'notaire_compta'       // Notaire & Comptabilité Caisse (Notaire Décret 08-243, Quittances & Règlements Propriétaires)
  | 'syndic_manager'
  | 'commercial_director'
  | 'branch_director'
  | 'compliance_notary_auditor';

// ============================================================================
// Light Manufacturing & Workshop Production — Dedicated Operational Roles
// ============================================================================

export type ManufacturingRole =
  | 'gerant'        // Direction & Gérant (Tableau de Bord Usine, Marges, Facturation DGI, Settings)
  | 'chef_atelier'  // Chef d'Atelier & Méthodes (Ordres de Fabrication OF, Nomenclatures BOM, Bons de Sortie)
  | 'operateur'     // Opérateur Machine Kiosk Tablette (Mes Tâches, Chrono Poste, Déclaration Pièces & Rebuts)
  | 'magasinier'    // Magasinier & Gestion des Stocks (Matières Premières, Bons de Réception BR, Bons de Sortie BSM Décret 05-468)
  | 'qualite'       // Contrôle Qualité & Métrologie (Fiches Contrôle Qualité, Lots Quarantaine, Rebuts, ONML)
  | 'commercial_devis'
  | 'plant_director'
  | 'cost_controller'
  | 'supply_chain_lead';

// ============================================================================
// Legal Cabinet, Notary Study & Accounting Firm — Dedicated Operational Roles
// ============================================================================

export type LegalRole =
  | 'avocat_associe'     // Avocat Associé / Plaideur (Contentieux, Audiences, Délais CPCA, Conventions Honoraires)
  | 'notaire_titulaire'  // Notaire Titulaire de l'Étude (Répertoire des Actes, Séquestre, Cadastre, Décret 08-243)
  | 'expert_comptable'   // Expert-Comptable & Commissaire aux Comptes (Grand Livre SCF, Bilan/TCR, G50 DGI, Audit)
  | 'secretaire_caisse'  // Secrétaire Générale & Caisse (Accueil, Formalités, Caisse Art. 317, PV de clôture)
  | 'avocat_collaborateur'
  | 'clerc_notaire'
  | 'auditeur_comptable'
  | 'premier_clerc'
  | 'managing_partner';

// ============================================================================
// Logistics, Couriers & Parcel Dispatch — Dedicated Operational Roles
// ============================================================================

export type LogisticsRole =
  | 'gerant'          // Gérant / Direction (Tarifs, KPIs Wilayas, Bilan COD, Règlements CCP)
  | 'dispatcher_desk'
  | 'livreur'
  | 'dispatcher'      // Régulateur / Dispatcher (Tournées Chauffeurs, Manifestes LVR, Arbitrage Échecs)
  | 'hub_sorter'      // Agent de Tri Hub (Scanner Haute Cadence, Sacs-Navette & Scellés de Sécurité)
  | 'stop_desk_agent' // Agent Guichetier Stop-Desk (Rayonnage, Retrait OTP, CNI & Caisse Journalière)
  | 'comptable_cod'
  | 'wilaya_hub_manager'
  | 'fleet_manager'
  | 'hq_cod_treasurer';





export interface PMClient {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  tenantId: string;
  facilityId: string;
  name: string;
  logoUrl?: string;
  contactPerson: string;
  email: string;
  phone: string;
  wilaya: string;
  address?: string;
  nif?: string;
  rcNumber?: string;
  nis?: string;
  aiNumber?: string;
  retainerMonthlyDzd?: number;
  isActive: boolean;
  version?: number;
  createdAt: string;
}

export type PMProjectStatus =
  | 'framing'           // En cadrage / Cahier des charges
  | 'crea_active'       // Créa en cours
  | 'print_ready'       // Prêt pour impression
  | 'field_active'      // En exécution terrain
  | 'closed'            // Clôturé
  | 'creative_kv'       // KV Créa
  | 'client_validated'  // Validé Client
  | 'production'        // En Production
  | 'field_execution'   // Terrain Live
  | 'completed'         // Clôturé
  | 'archived';         // Archivé

export interface PMProject {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  tenantId: string;
  facilityId: string;
  clientId: string;
  clientName: string;
  title: string;
  scopeOfWork: string; // Cahier des charges
  budgetCapDzd: number;
  maxFieldExpensesDzd: number;
  targetGrossMarginPercent: number;
  startDate: string;
  endDate: string;
  kvDeadline: string;
  printDeadline: string;
  executionStartDate: string;
  projectManagerId: string;
  projectManagerName: string;
  leadCreativeId: string;
  leadCreativeName: string;
  status: PMProjectStatus;
  currency?: UnifiedCurrency;
  fxRateToDzd?: number;
  budgetAlertThresholdPct?: number;
  isNonPrintPreset?: boolean;
  maxRevisionLoops?: number;
  notes?: string;
  version?: number;
  createdAt: string;
  updatedAt: string;
}

export interface PMMilestone {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  projectId: string;
  title: string;
  phase: 'brief' | 'concept_kv' | 'client_signoff' | 'print_order' | 'bat_production' | 'field_rollcall' | 'ccp_payroll';
  startDate?: string;
  targetDate: string;
  completedAt?: string;
  isCompleted: boolean;
  assignedRole: PMRole;
  amountDzd?: number;
  billingPct?: number;
  approvalStatus?: 'pending' | 'partial_approved' | 'approved';
  approvedPct?: number;
  invoicedAmountDzd?: number;
  invoicedDocumentId?: string;
  dependsOnMilestoneId?: string;
  version?: number;
}

export interface PMCollateralItem {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  sku: string;
  title: string;
  category: 'banner' | 'flyer' | 'pos_display' | 'apparel' | 'stand' | 'podium';
  dimensions: string;
  material: string;
  unitCostDzd: number;
  imageUrl?: string;
  isCustomizable: boolean;
}

export interface PMPrintOrder {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  tenantId: string;
  facilityId: string;
  projectId: string;
  projectTitle: string;
  orderNumber: string;
  items: Array<{
    collateralItemId: string;
    itemTitle: string;
    quantity: number;
    unitPriceDzd: number;
    finishOption?: string;
    notes?: string;
  }>;
  totalCostDzd: number;
  status: 'sent_to_crea' | 'bat_in_progress' | 'bat_approved' | 'in_print' | 'delivered';
  version?: number;
  createdAt: string;
}

export interface PMBatDeliverable {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  tenantId: string;
  facilityId: string;
  projectId: string;
  projectTitle: string;
  printOrderId?: string;
  title: string;
  fileFormat: 'pdf' | 'ai' | 'psd' | 'tiff' | 'png' | 'mp4';
  colorSpace: 'CMJN' | 'RVB';
  resolutionDpi: number; // e.g. 300
  bleedMm: number; // e.g. 3
  hasBleedIncluded: boolean;
  metadataStatus?: 'verified' | 'manual / unverified';
  version: number;
  versionCode: string; // e.g. "v1", "v2"
  previewUrl: string;
  masterSourceUrl?: string;
  fileSizeBytes: number;
  uploadedByCreativeId: string;
  uploadedByCreativeName: string;
  approvalStatus: 'pending_review' | 'approved' | 'revision_requested';
  revisionComments?: string;
  revisionCount?: number;
  maxRevisionLoops?: number;
  clientPortalToken?: string;
  clientApprovedAt?: string;
  clientApprovedByName?: string;
  clientFeedback?: string;
  deliverableKind?: 'print_bat' | 'digital_asset' | 'software_build' | 'strategy_deck';
  rowVersion?: number;
  createdAt: string;
}

export interface PMTalent {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  tenantId: string;
  facilityId: string;
  fullName: string;
  gender: 'Male' | 'Female';
  birthDate: string;
  age: number;
  phone: string;
  email?: string;
  wilayaCode: string;
  wilayaName: string;
  commune: string;
  hasDriverLicense: boolean;
  isVehicleOwner: boolean;
  desiredRoles: string[]; // ['Animator', 'Hostess', 'Supervisor', 'MysteryShopper']
  languages: string[]; // ['Arabic', 'French', 'English', 'Berber']
  portraitPhotoUrl?: string;
  fullBodyPhotoUrl?: string;
  cvDocumentUrl?: string;
  cniDocumentUrl?: string;
  ccpNumber: string; // 10 digits
  ccpKey: string;    // 2 digits
  initialHrScore: number; // 1 - 5
  averageMissionRating: number; // 1 - 5
  consolidatedScore: number; // (Initial + Avg) / 2
  completedMissionsCount: number;
  absencesCount: number;
  isHrVerified: boolean;
  status: 'active' | 'in_review' | 'paused' | 'blacklisted';
  hrNotes?: string;
  version?: number;
  createdAt: string;
}

export interface PMMission {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  tenantId: string;
  facilityId: string;
  projectId: string;
  projectTitle: string;
  clientName: string;
  code: string; // e.g. "MIS-104"
  title: string;
  activationType: 'GMS_InStore' | 'Roadshow' | 'Street_Marketing' | 'Sampling' | 'Mall_Expo' | 'Custom';
  venueName: string;
  address: string;
  wilayaCode: string;
  wilayaName: string;
  startDate: string;
  endDate: string;
  dailyStartHour: string; // "09:00"
  dailyEndHour: string;   // "18:00"
  supervisorId: string;
  supervisorName: string;
  requiredStaffCount: number;
  status: 'upcoming' | 'live_today' | 'completed' | 'cancelled';
  version?: number;
  createdAt: string;
}

export interface PMMissionStaff {
  id: string;
  missionId: string;
  talentId: string;
  talentName: string;
  talentPhoto?: string;
  phone: string;
  dayRateDzd: number;
  assignedRoleTitle: string;
  invitationStatus: 'confirmed' | 'standby' | 'declined';
  version?: number;
}

export type AttendanceRollStatus = 'present' | 'late' | 'absent' | 'replacement';

export interface PMAttendance {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  tenantId: string;
  facilityId: string;
  missionId: string;
  talentId: string;
  talentName: string;
  talentPhoto?: string;
  date: string;
  checkInTime?: string;
  status: AttendanceRollStatus;
  minutesLate?: number;
  replacementForTalentId?: string;
  replacementTalentName?: string;
  shiftRating: number; // 1 to 5 stars
  dayRateDzd: number;
  grossPayableDzd: number;
  isLocked: boolean;
  lockedAt?: string;
  supervisorNotes?: string;
  version?: number;
}

export interface PMExpense {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  tenantId: string;
  facilityId: string;
  projectId: string;
  projectTitle: string;
  missionId?: string;
  missionCode?: string;
  title: string;
  category: 'transport' | 'catering' | 'materials' | 'venue_rental' | 'emergency_supplies' | 'equipment';
  amountDzd: number;
  declaredByUserId: string;
  declaredByUserName: string;
  declaredByRole: PMRole;
  receiptPhotoUrl?: string;
  hasFiscalInvoice: boolean;
  fiscalNif?: string;
  status: 'pending_direction_approval' | 'approved_by_direction' | 'rejected' | 'audited_and_paid';
  directionApprovedAt?: string;
  directionNotes?: string;
  missingReceiptFlagged?: boolean;
  missingReceiptOverrideReason?: string;
  isEquipmentAutoCreated?: boolean;
  version?: number;
  createdAt: string;
}

export interface PMTimesheet {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  tenantId: string;
  facilityId: string;
  projectId: string;
  projectTitle: string;
  milestoneId?: string;
  staffMemberId?: string;
  staffName: string;
  workDate: string;
  hoursWorked: number;
  capacityHours: number;
  billable: boolean;
  hourlyCostDzd: number;
  hourlyBillDzd: number;
  taskSummary: string;
  approvalStatus: 'draft' | 'submitted' | 'approved';
  version?: number;
  createdAt: string;
  updatedAt?: string;
}

export interface PMClientPortalReview {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  tenantId: string;
  facilityId: string;
  projectId: string;
  deliverableId: string;
  reviewerName: string;
  decision: 'approved' | 'revision_requested' | 'override_granted';
  comments?: string;
  revisionRound: number;
  version?: number;
  createdAt: string;
}

export interface PMPayrollBatch {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  tenantId: string;
  facilityId: string;
  projectId: string;
  projectTitle: string;
  missionId: string;
  missionCode: string;
  batchNumber: string;
  totalBeneficiaries: number;
  totalAmountDzd: number;
  status: 'pending_direction_approval' | 'approved_by_direction' | 'ccp_generated' | 'disbursed';
  directionApprovedAt?: string;
  directionApprovedBy?: string;
  ccpGeneratedAt?: string;
  disbursedAt?: string;
  version?: number;
  createdAt: string;
}

export interface PMCcpSlip {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  tenantId: string;
  facilityId: string;
  batchId: string;
  talentId: string;
  beneficiaryName: string;
  ccpNumber: string;
  ccpKey: string;
  wilayaName: string;
  amountDzd: number;
  amountInWordsFr: string;
  amountInWordsAr: string;
  transactionReference: string;
  isPrinted: boolean;
  printedAt?: string;
  version?: number;
  createdAt: string;
}

export interface PMEquipmentStock {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  tenantId: string;
  facilityId: string;
  assetCode: string; // e.g. "NCH-EQ-00214"
  title: string;
  category: 'rollup_base' | 'umbrella_stand' | 'counter_desk' | 'sound_system' | 'uniform' | 'display_stand';
  acquisitionCostDzd: number;
  currentStatus: 'in_stock' | 'deployed_on_mission' | 'in_maintenance' | 'decommissioned';
  currentCustodianId?: string;
  currentCustodianName?: string;
  assignedMissionId?: string;
  conditionReport: 'good' | 'minor_wear' | 'damaged';
  qrLabelCode: string;
  history?: Array<{
    date: string;
    stage: 'Acheté & codé' | 'Affecté' | 'Retour stock' | 'En stock';
    detail: string;
  }>;
  version?: number;
  createdAt: string;
}

// ============================================================
// Category 8: B2B Commercial Trading & Wholesale Types
// ============================================================

export type CommercialDocType = 'devis' | 'commande' | 'bl' | 'facture' | 'avoir' | 'retour';
export type PurchaseDocType = 'po' | 'br' | 'facture_fournisseur' | 'avoir_fournisseur' | 'retour_fournisseur';
export type StockVoucherType = 'entree' | 'sortie' | 'transfert';
export type TradingPriceTier = 'standard' | 'wholesale' | 'vip' | 'distributor' | (string & {});

export interface B2bClient {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  tenantId: string;
  facilityId: string;
  companyName: string;
  sector?: string;
  email: string;
  phone: string;
  fax?: string;
  address: string;
  city: string;
  postalCode?: string;
  country: string;
  rc: string; // Registre de Commerce
  nif: string; // 15-digit tax ID
  nis: string; // Statistical ID
  ai: string; // Article d'Imposition (NART)
  ribCcp?: string;
  tags?: string[];
  // Primary Contact
  contactName: string;
  contactEmail?: string;
  contactPhone?: string;
  contactRole?: string;
  // Financial & Tier terms
  priceTier?: TradingPriceTier;
  crmPartyId?: string;
  creditLimit: number;
  outstandingBalance: number;
  paymentTermsDays: number;
  defaultPaymentMethod?: string;
  version?: number;
  createdAt: string;
  updatedAt: string;
}

export interface B2bSupplier {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  tenantId: string;
  facilityId: string;
  supplierName: string;
  sector?: string;
  email: string;
  phone: string;
  fax?: string;
  address: string;
  city: string;
  postalCode?: string;
  country: string;
  rc?: string;
  nif?: string;
  nis?: string;
  ai?: string;
  ribCcp?: string;
  contactName?: string;
  contactEmail?: string;
  contactPhone?: string;
  paymentTermsDays: number;
  outstandingPayable: number;
  tags?: string[];
  version?: number;
  createdAt: string;
  updatedAt: string;
}

export interface WarehouseDepot {
  id: string;
  accountId?: string;
  businessId: string;
  branchId: string;
  staffId?: string;
  tenantId: string;
  facilityId: string;
  code: string; // e.g. "DEP-01"
  name: string;
  address: string;
  city: string;
  managerName?: string;
  isMain: boolean;
  totalSkusCount: number;
  totalValuationDzd: number;
  version?: number;
  createdAt: string;
}

export interface CommercialDocItem {
  id: string;
  productId?: string;
  description: string;
  isService: boolean;
  quantity: number;
  unit: string; // e.g. 'u', 'm', 'kg', 'm²', 'carton', 'forfait'
  unitPriceHt: number;
  tvaPercent: number; // 0, 9, 19
  discountPercent?: number;
  totalHt: number;
  totalTtc: number;
  convertedQty?: number;
  deliveredQty?: number;
  invoicedQty?: number;
}

export interface CommercialDocument {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  tenantId: string;
  facilityId: string;
  type: CommercialDocType;
  docNumber: string; // e.g. "DEV-2026-0042", "BL-2026-0118", "FAC-2026-0095"
  clientId: string;
  clientName: string;
  clientNif?: string;
  clientRc?: string;
  clientAi?: string;
  depotId: string;
  depotName?: string;
  date: string;
  validityDays?: number;
  dueDate?: string;
  paymentMethod: string;
  paymentTerms: string;
  status: 'Draft' | 'Validated' | 'Partial' | 'Delivered' | 'Paid' | 'Canceled';
  items: CommercialDocItem[];
  // Calculations
  totalHtRaw: number;
  generalDiscountPercent: number;
  totalHtFinal: number;
  totalTva: number;
  timbreFiscal: number;
  totalTtc: number;
  guaranteeRetentionPercent: number; // Retenue de garantie (e.g. 5% or 10%)
  guaranteeRetentionAmount: number;
  guaranteeRetentionStatus?: 'none' | 'held' | 'partial_released' | 'released';
  guaranteeReleasedAmount?: number;
  guaranteeReleasedAt?: string;
  guaranteeReleasePaymentMethod?: string;
  guaranteeReleaseRef?: string;
  netToPay: number;
  currency: string; // 'DZD', 'EUR', 'USD'
  notesTop?: string;
  notesBottom?: string;
  includeStampSignature: boolean;
  linkedDocId?: string; // e.g. Devis that spawned this BL, or BL that spawned this Facture
  linkedDocNumber?: string;
  creditOverrideByStaffId?: string;
  creditOverrideByName?: string;
  creditOverrideReason?: string;
  creditOverrideAt?: string;
  repStaffId?: string;
  repName?: string;
  version?: number;
  createdAt: string;
  updatedAt: string;
}

export interface PurchaseDocItem {
  id: string;
  productId?: string;
  description: string;
  orderedQty: number;
  receivedQty: number;
  unit: string;
  unitCostHt: number;
  tvaPercent: number;
  totalHt: number;
}

export interface PurchaseDocument {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  tenantId: string;
  facilityId: string;
  type: PurchaseDocType;
  docNumber: string; // e.g. "PO-2026-0031", "BR-2026-0028", "FF-2026-0019"
  supplierId: string;
  supplierName: string;
  depotId: string;
  depotName?: string;
  orderDate: string;
  deliveryExpectedDate?: string;
  actualDeliveryDate?: string;
  status: 'Draft' | 'Ordered' | 'PartiallyReceived' | 'Received' | 'Paid' | 'Canceled';
  items: PurchaseDocItem[];
  totalHt: number;
  totalTva: number;
  totalTtc: number;
  currency: string;
  linkedPoId?: string;
  linkedPoNumber?: string;
  notes?: string;
  version?: number;
  createdAt: string;
  updatedAt: string;
}

export interface StockMovementVoucher {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  tenantId: string;
  facilityId: string;
  voucherNumber: string; // e.g. "BE-2026-0081", "BS-2026-0044", "BT-2026-0012"
  type: StockVoucherType;
  date: string;
  depotSourceId: string;
  depotSourceName: string;
  depotTargetId?: string; // For transfers
  depotTargetName?: string;
  reason: 'reception_achat' | 'ajustement_inventaire' | 'sortie_client' | 'consommation_interne' | 'rebut_casse' | 'transfert';
  operatorName: string;
  items: Array<{
    productId: string;
    productName: string;
    quantity: number;
    unitCostDzd: number;
    unit: string;
  }>;
  totalValuationDzd: number;
  linkedDocRef?: string;
  notes?: string;
  version?: number;
  createdAt: string;
}

export interface TradingPriceListItem {
  id: string;
  productId: string;
  productName?: string;
  sku?: string;
  unitPriceHt: number;
  minQty?: number;
  discountPercent?: number;
}

export interface TradingPriceList {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  tenantId: string;
  facilityId: string;
  name: string;
  tier: TradingPriceTier;
  effectiveFrom: string;
  effectiveTo?: string;
  isActive: boolean;
  items: TradingPriceListItem[];
  notes?: string;
  version?: number;
  createdAt: string;
  updatedAt: string;
}

export interface TradingDeliveryStop {
  id: string;
  clientId: string;
  clientName: string;
  docId?: string;
  docNumber?: string;
  address?: string;
  wilaya?: string;
  expectedAmountDzd: number;
  collectedAmountDzd: number;
  status: 'pending' | 'delivered' | 'partial' | 'failed';
  notes?: string;
}

export interface TradingDeliveryRound {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  tenantId: string;
  facilityId: string;
  roundNumber: string;
  roundDate: string;
  repStaffId?: string;
  repName: string;
  vehicleLabel?: string;
  depotId?: string;
  wilaya?: string;
  status: 'planned' | 'in_progress' | 'completed' | 'cancelled';
  stops: TradingDeliveryStop[];
  totalExpectedDzd: number;
  totalCollectedDzd: number;
  notes?: string;
  version?: number;
  createdAt: string;
  updatedAt: string;
}

export interface TradingRepCommission {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  tenantId: string;
  facilityId: string;
  repStaffId?: string;
  repName: string;
  commercialDocId?: string;
  docNumber?: string;
  docDate: string;
  deliveryRoundId?: string;
  basisAmountDzd: number;
  rateBps: number; // 100 = 1%
  commissionAmountDzd: number;
  status: 'pending' | 'approved' | 'posted_to_payroll';
  payrollRunId?: string;
  notes?: string;
  deletedAt?: string;
  version?: number;
  createdAt: string;
  updatedAt: string;
}

// ==========================================
// CATEGORY 9: MEDICAL & HEALTHCARE CLINIC
// ==========================================
export interface MedicalPractitioner {
  id: string;
  fullName: string;
  name?: string; // Alias for fullName
  specialty: string;
  department: string;
  licenseNumber: string; // Ordre des Médecins
  roomNumber: string; // Cabinet 1, 2, Salle de Soins
  cabinetRoom?: string; // Alias for roomNumber
  phone: string;
  email?: string;
  commissionRatePercent: number; // e.g. 70%
  commissionPercent?: number; // Alias
  color: string;
  isAvailable: boolean;
  avatarUrl?: string;
  version?: number;
}

export interface DoctorOrdonnanceConfig {
  doctorId: string;
  doctorName: string;
  specialtyTitle: string;
  academicCredentials: string;
  licenseNumber: string;
  cabinetPhone: string;
  emergencyPhone: string;
  clinicAddress: string;
  paperFormat: 'A5' | 'A4';
  printMode: 'full_digital' | 'preprinted_paper';
  themeAccent: 'emerald' | 'navy' | 'burgundy' | 'obsidian' | 'terracotta';
  showWatermark: boolean;
  footerConsultationHours: string;
  footerLegalNotice: string;
  digitalStampText?: string;
  isStampEnabled: boolean;
  // Aliases for studio compatibility
  paperSize?: 'A5' | 'A4';
  usePreprintedStationery?: boolean;
  accentColor?: string;
  qualifications?: string;
  councilOrderNumber?: string;
  digitalStampUrl?: string;
  version?: number;
}

export interface BiometricVitalsPoint {
  date: string;
  systolic: number;
  diastolic: number;
  pulseBpm: number;
  tempCelsius: number;
  weightKg: number;
  bloodSugarMgDl?: number;
  spO2Percent?: number;
  // Aliases for flexible charting
  systolicBp?: number;
  diastolicBp?: number;
  heartRateBpm?: number;
  heightCm?: number;
  spO2?: number;
  temperatureCelsius?: number;
  recordedByDoctor?: string;
}

export interface MedicalPatient {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  fullName: string;
  nationalId?: string;
  phone: string;
  gender: Gender;
  dateOfBirth?: string;
  bloodGroup?: 'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'O+' | 'O-';
  allergies?: string[];
  chronicConditions?: string[];
  chifaCardNumber?: string;
  socialSecurityNumber?: string;
  hasChifa100PercentAld?: boolean; // 100% ALD exoneration
  emergencyContact?: string;
  emergencyPhone?: string;
  crmPartyId?: string;
  notes?: string;
  vitalsHistory?: BiometricVitalsPoint[];
  version?: number;
  createdAt: string;
}

export interface MedicalConsultation {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string; // Attending Doctor ID
  doctorName?: string;
  doctorSpecialty?: string;
  cabinetRoom?: string;
  patientId: string;
  patientName: string;
  patientAge?: number;
  consultationDate: string;
  chiefComplaint: string;
  vitals?: {
    bloodPressure?: string;
    temperatureCelsius?: number;
    heartRateBpm?: number;
    weightKg?: number;
    heightCm?: number;
    bmi?: number;
    bloodSugarMgDl?: number;
    spO2Percent?: number;
  };
  clinicalExam?: string;
  diagnosis: string;
  icdCode?: string;
  treatmentPlan?: string;
  status: 'InWaitingQueue' | 'TriageNurse' | 'InConsultation' | 'Completed' | 'Cancelled';
  urgencyLevel?: 'Normal' | 'Prioritaire' | 'Urgence';
  ticketNumber?: string; // e.g. T-104
  ngapCode?: 'C' | 'CS' | 'K' | 'KE' | 'AMI' | 'ECG';
  consultationFeeDzd: number;
  copayAmountDzd: number;
  insuranceShareDzd: number;
  isPaid: boolean;
  paymentMethod?: 'Cash' | 'BaridiMob' | 'Card' | 'ChifaDirect';
  unifiedDocumentId?: string;
  journalEntryId?: string;
  notes?: string;
  version?: number;
  createdAt: string;
}

export interface MedicalAppointmentSlot {
  id: string;
  doctorId: string;
  doctorName: string;
  patientId?: string;
  patientName: string;
  patientPhone?: string;
  date: string;
  startTime: string; // HH:mm
  durationMinutes: number; // 15, 30, 45
  reason: string;
  status: 'Booked' | 'Arrived' | 'InRoom' | 'Completed' | 'Cancelled' | 'NoShow';
  urgency?: 'Normal' | 'Prioritaire';
  isEmergencyBypass?: boolean;
  emergencyBypassReason?: string;
  notes?: string;
  version?: number;
}

export interface MedicalPrescriptionItem {
  drugName: string;
  form?: string; // Comprimé, Sirop, Injectable, Pommade, Gélule
  dosage: string; // e.g. 1000mg
  frequency: string; // e.g. 1 sachet matin et soir au milieu des repas
  durationDays: number;
  instructions?: string;
}

export interface MedicalPrescription {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  doctorName?: string;
  doctorSpecialty?: string;
  prescribingDoctorId?: string;
  prescribingDoctorName?: string;
  consultationId?: string;
  patientId: string;
  patientName: string;
  patientAge?: number;
  prescriptionDate: string;
  items: MedicalPrescriptionItem[];
  qrCodeHash: string;
  isSigned?: boolean;
  allergyOverrideConfirmed?: boolean;
  allergyOverrideReason?: string;
  doctorConfig?: Partial<DoctorOrdonnanceConfig>;
  notes?: string;
  version?: number;
  createdAt?: string;
}

export interface MedicalLabParameter {
  name: string;
  value: string;
  unit: string;
  min: number;
  max: number;
  isAbnormal: boolean;
  status: 'normal' | 'high' | 'low';
}

export interface MedicalLabRecord {
  id: string;
  patientId: string;
  patientName: string;
  doctorId?: string;
  doctorName?: string;
  orderingDoctor?: string; // alias
  panelName?: string; // alias for testCategory
  testCategory: 'Hématologie (NFS)' | 'Biochimie Sanguine' | 'Bilan Lipidique' | 'Inflammatoire & Cardiaque' | 'Imagerie & Échographie' | string;
  date?: string;
  testDate?: string; // alias
  status?: 'Demande' | 'En Analyse' | 'Validé' | string;
  parameters: MedicalLabParameter[];
  clinicalConclusion?: string;
  imagingReport?: string;
  imagingModality?: 'Échographie Doppler' | 'Radiographie Thoracique' | 'Scanner TDM' | 'Électrocardiogramme (ECG)' | string;
  version?: number;
}

export interface MedicalCertificateRecord {
  id: string;
  certificateType: 'ArretDeTravail' | 'AptitudePhysique' | 'CertificatDescriptifITT' | 'LettreOrientation';
  patientId: string;
  patientName: string;
  patientDob?: string;
  patientAddress?: string;
  patientEmployer?: string;
  doctorId: string;
  doctorName: string;
  doctorSpecialty: string;
  issueDate: string;
  startDate?: string;
  endDate?: string;
  durationDays?: number;
  resumptionDate?: string; // Date de reprise
  ittDays?: number; // Incapacité Totale de Travail
  purpose?: string; // e.g. Licence sportive Football, Embauche
  clinicalFindings: string;
  qrHash: string;
  isSigned: boolean;
  version?: number;
}

export interface ChifaClaimRecord {
  id: string;
  claimNumber?: string;
  bordereauNumber?: string;
  monthPeriod?: string;
  consultationId: string;
  patientId?: string;
  patientName: string;
  chifaNumber: string;
  socialSecurityNumber?: string;
  ngapCode: 'C' | 'CS' | 'K' | 'KE' | 'ECG' | string;
  totalAmountDzd: number;
  chifaCoveragePercent?: number; // 80 or 100
  coverageRate?: number; // alias
  chifaShareDzd?: number;
  cnasShareDzd?: number; // alias
  copayPaidDzd?: number;
  ticketModerateurDzd?: number; // alias
  claimDate?: string;
  submissionDate?: string;
  isTransmitted?: boolean;
  status?: 'Pending' | 'Submitted' | 'Reimbursed' | 'Rejected' | string;
  batchNumber?: string;
  branchId?: string;
  facilityId?: string;
  version?: number;
}

export interface MedicalConsumableLot {
  lotNumber: string;
  expiryDate?: string;
  quantity: number;
  receivedAt?: string;
  unitCostDzd?: number;
}

export interface ClinicConsumableItem {
  id: string;
  itemCode?: string;
  name: string;
  category: 'Injection' | 'Pansement & Suture' | 'Hygiène & Protection' | 'Diagnostics Rapides';
  currentStock: number;
  currentStockUnits?: number;
  minStockAlert: number;
  reorderThresholdUnits?: number;
  unit: string;
  unitCostDzd: number;
  lots?: MedicalConsumableLot[];
  lotNumber?: string;
  expiryDate?: string;
  version?: number;
}

export interface MedicalDoctorPayout {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  practitionerId: string;
  practitionerRef?: string;
  practitionerName: string;
  periodMonth: string;
  consultationsCount: number;
  grossTurnoverCentimes: number;
  commissionRateBps: number;
  doctorPayoutCentimes: number;
  polyclinicShareCentimes: number;
  status: 'pending' | 'draft' | 'issued' | 'paid' | 'posted_to_payroll' | string;
  payrollRunId?: string;
  journalEntryId?: string;
  issuedAt?: string;
  notes?: string;
  version?: number;
}

export interface MedicalChifaBordereau {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  bordereauNumber: string;
  periodMonth: string;
  cnasCenterCode: string;
  status: 'Draft' | 'Transmitted' | 'Reimbursed' | 'Settled' | 'Rejected' | string;
  claimsCount: number;
  totalFeeCentimes: number;
  totalCnasCentimes: number;
  totalCopayCentimes: number;
  claimIds: string[];
  transmittedAt?: string;
  reimbursedAt?: string;
  settlementReference?: string;
  unifiedPaymentId?: string;
  journalEntryId?: string;
  notes?: string;
  version?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface DailyCashClosure {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  date?: string;
  closureDate?: string;
  closedByStaffName?: string;
  closedBySecretary?: string;
  totalConsultationsCount?: number;
  openingCashFloatDzd?: number;
  openingFloatDzd?: number;
  expectedCashDzd?: number;
  countedCashDzd?: number;
  totalCashCollectedDzd?: number;
  totalCashReceivedDzd?: number;
  totalCashDisbursedDzd?: number;
  theoreticalCashDzd?: number;
  actualPhysicalCashCountedDzd?: number;
  actualCashInDrawerDzd?: number;
  totalBaridiMobDzd?: number;
  totalCardDzd?: number;
  totalChifaVouchersDzd?: number;
  totalTimbreAccruedDzd?: number;
  discrepancyDzd: number;
  status?: 'balanced' | 'variance_flagged' | string;
  notes?: string;
  isClosed?: boolean;
  verifiedAt?: string;
  isReconciled?: boolean;
  signedOffByOwner?: boolean;
  cashDrawerLimitDzd?: number;
  journalEntryId?: string;
  source?: 'normalized' | 'legacy';
  version?: number;
}

// ==========================================
// CATEGORY 10: AUTO GARAGE & FLEET REPAIR
// ==========================================
export interface GarageVehicle {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  licensePlate: string;
  vin: string;
  brand: string;
  model: string;
  year: number;
  engineType: string;
  color?: string;
  ownerName: string;
  ownerPhone: string;
  currentOdometer: number;
  version?: number;
  createdAt: string;
}

export interface GarageWorkOrder {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  orderNumber: string;
  vehicleId: string;
  vehiclePlate: string;
  vehicleModel: string;
  clientName: string;
  clientPhone: string;
  intakeOdometer: number;
  fuelLevelFraction: string;
  intakeNotes: string;
  damagesMap?: Array<{ x: number; y: number; label: string; severity: 'scratch' | 'dent' | 'crack' }>;
  status: 'Intake' | 'Diagnosing' | 'DevisAwaitingApproval' | 'InRepair' | 'Testing' | 'Ready' | 'Delivered' | 'Cancelled';
  assignedTechnicianName?: string;
  partsTotalDzd: number;
  laborTotalDzd: number;
  totalAmountDzd: number;
  isPaid: boolean;
  startDate: string;
  completedDate?: string;
  version?: number;
  createdAt: string;
}

export interface AutoPart {
  id: string;
  sku: string;
  name: string;
  category: 'Filtration' | 'Freinage' | 'Suspension' | 'Moteur' | 'Électrique' | 'Huiles & Fluides' | string;
  stockQuantity: number;
  minThreshold: number;
  buyingPriceDzd: number;
  sellingPriceDzd: number;
  locationBin: string;
  compatibility?: string[];
  compatibilities?: string[];
  supplier?: string;
  oemReference?: string;
  version?: number;
}

// ==========================================
// CATEGORY 11: REAL ESTATE & PROPERTY LEASES
// ==========================================
export type PropertyLegalTitleType =
  | 'Acte_Individuel_Livret'
  | 'Bien_Dans_Indivision'
  | 'Cession_OPGI_EPLF'
  | 'Papier_Timbre_Coutume';

export interface RealEstatePortalSync {
  ouedkniss?: boolean;
  lkeria?: boolean;
  mubawab?: boolean;
  atriumPortal?: boolean;
  lastSyncedAt?: string;
}

export interface RealEstateProperty {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  title: string;
  propertyType: 'Apartment' | 'Villa' | 'Commercial' | 'Office' | 'Land' | 'Warehouse';
  listingType: 'Rental' | 'Sale';
  surfaceM2: number;
  roomsCount: number;
  address: string;
  cityWilaya: string;
  priceDzd: number;
  ownerName: string;
  ownerPhone: string;
  ownerNationalId?: string;
  crmPartyId?: string;
  status: 'Available' | 'Rented' | 'Sold' | 'UnderMaintenance';
  amenities?: string[];

  // Cadastral Title Passport (Algerian Legal Standard)
  legalTitleType?: PropertyLegalTitleType;
  hasLivretFoncier?: boolean;
  livretFoncierNumber?: string;
  volumeNumber?: string;
  caseNumber?: string;
  cadastralSection?: string;
  cadastralIlot?: string;
  cadastralLot?: string;
  hasNegativeCertificate?: boolean;
  hasCertificatConformite?: boolean;
  isEligibleBankMortgage?: boolean;
  isIndivision?: boolean;
  fridhaNumber?: string;

  // Mandate Binding
  mandateId?: string;
  mandateNumber?: string;

  // Media & Portal Syndication Readiness
  photoUrls?: string[];
  featuredPhotoUrl?: string;
  portalSync?: RealEstatePortalSync;
  version?: number;
  createdAt: string;
}

export type MandateType =
  | 'Vente_Exclusif'
  | 'Vente_Simple'
  | 'Location_Habitation'
  | 'Location_Commercial'
  | 'Gestion_Locative';

export type MandateStatus = 'Draft' | 'Active' | 'Expiring' | 'Expired' | 'Renewed' | 'Executed' | 'Revoked';

export interface RealEstateMandate {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  negotiatorName?: string;
  secondaryStaffId?: string;
  secondaryNegotiatorName?: string;
  primarySplitBps?: number; // Default 10000 when sole agent
  secondarySplitBps?: number; // primarySplitBps + secondarySplitBps = 10000

  mandateNumber: string; // Sequential Décret 09-18 (MND-YYYY-NNNNN)
  mandateType: MandateType;
  status: MandateStatus;

  propertyId: string;
  propertyTitle: string;
  propertyAddress: string;
  propertyType: string;
  listingType: 'Sale' | 'Rental';

  ownerFullName: string;
  ownerPhone: string;
  ownerNationalId: string;
  ownerIdIssueDate?: string;
  ownerIdIssueDaira?: string;

  askingPriceDzd: number;
  minimumAcceptablePriceDzd: number;
  commissionCalculationMode: 'DecreeTranches' | 'FlatPercent' | 'FixedAmount';
  commissionRatePercent?: number;
  commissionFixedAmountDzd?: number;
  commissionEstimatedHtDzd: number;
  commissionEstimatedTtcDzd: number;
  commissionPayer: 'Seller' | 'Buyer' | 'Split50_50';

  startDate: string;
  endDate: string;
  renewalCount: number;
  isExclusive: boolean;
  scannedDocumentUrl?: string;
  notes?: string;
  version?: number;
  createdAt: string;
  updatedAt: string;
}

export interface LeaseIndexationHistoryEntry {
  appliedAt: string;
  previousRentDzd: number;
  newRentDzd: number;
  ratePercent: number;
  note?: string;
}

export interface RealEstateLease {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  leaseNumber?: string;
  propertyId: string;
  propertyTitle: string;
  tenantName: string;
  tenantPhone: string;
  tenantNationalId?: string;
  crmPartyId?: string;
  ownerName?: string;
  ownerPhone?: string;
  startDate: string;
  endDate: string;
  monthlyRentDzd: number;
  securityDepositDzd: number;
  agencyFeeDzd?: number;
  agencyCommissionDzd?: number;
  agencyManagementRatePercent?: number; // e.g. 7% for rental management
  paymentCycle?: 'Monthly' | 'Quarterly' | 'Yearly';
  paymentFrequency?: 'Monthly' | 'Quarterly' | 'Biannual' | 'Yearly' | 'Annual' | string;
  lastPaymentDate?: string;
  arrearsDzd?: number;
  renewalCount?: number;
  indexationRatePercent?: number;
  indexationFrequency?: 'Annual' | 'Biennial' | 'None';
  nextIndexationDate?: string;
  indexationHistory?: LeaseIndexationHistoryEntry[];
  status: 'Active' | 'Expired' | 'Terminated';
  version?: number;
  createdAt?: string;
}

export interface RentalQuittanceRecord {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;

  quittanceNumber: string; // e.g. "QTC-2026-00389"
  leaseId: string;
  propertyId?: string;
  propertyTitle: string;
  tenantName: string;
  ownerName: string;

  periodMonth: number;
  periodYear: number;

  rentAmountDzd: number;
  chargesDzd: number;
  amountDueDzd?: number;
  paidAmountDzd?: number;
  remainingDueDzd?: number;
  isPartial?: boolean;
  partialPaymentSeq?: number;
  paymentStatus?: 'Due' | 'Partial' | 'Paid' | 'Overdue';
  paymentMethod: 'Cash' | 'Cheque' | 'Virement' | 'BaridiMob';

  timbreFiscalDzd: number; // Article 317 Code du Timbre (calculated on cash portion paid)
  totalCollectedDzd: number;

  agencyCommissionFeeDzd: number;
  agencyCommissionTvaDzd: number;
  netDisbursedToOwnerDzd: number;
  isDisbursedToOwner: boolean;
  disbursementDate?: string;
  unifiedDocumentId?: string;
  unifiedPaymentId?: string;
  journalEntryId?: string;

  paymentDate: string;
  cashierStaffName: string;
  notes?: string;
  version?: number;
  createdAt: string;
}

export type VisitGpsStatus = 'captured' | 'denied' | 'unavailable' | 'timeout';

export interface BonDeVisiteRecord {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  negotiatorName: string;

  propertyId: string;
  propertyTitle: string;
  propertyAddress: string;

  clientFullName: string;
  clientPhone: string;
  clientNationalId: string;

  visitTimestamp: string;
  gpsStatus?: VisitGpsStatus;
  gpsLatitude?: number;
  gpsLongitude?: number;
  gpsAccuracyMeters?: number;

  signatureSvgData: string;
  signedOffline: boolean;

  clientImpression?: 'Interested' | 'NeedsNegotiation' | 'PriceTooHigh' | 'Unfavorable' | 'OfferSubmitted';
  clientFeedbackNotes?: string;
  counterOfferDzd?: number;

  whatsappConfirmationSent: boolean;
  version?: number;
  createdAt: string;
}

export interface RealEstateInspection {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  leaseId: string;
  propertyTitle: string;
  tenantName?: string;
  type?: 'CheckIn' | 'CheckOut' | 'Entry' | 'Exit' | 'Periodic' | 'Périodique';
  inspectionType?: 'CheckIn' | 'CheckOut' | 'Entry' | 'Exit' | 'Periodic' | 'Périodique' | string;
  inspectionDate: string;
  inspectorName?: string;
  meterReadings?: {
    electricKwh?: number;
    gasM3?: number;
    waterM3?: number;
    electricity?: number | string;
    gas?: number | string;
    water?: number | string;
  };
  meterElectricityKwh?: number;
  meterGasM3?: number;
  meterWaterM3?: number;
  keysCount?: number;
  keysDeliveredCount?: number;
  generalCondition: 'Excellent' | 'Good' | 'Fair' | 'Poor';
  observations?: string;
  notes?: string;
  isSigned?: boolean;
  signatureSvgData?: string;
  validatedBy?: string;
  validatedAt?: string;
  isLocked?: boolean;
  checklist?: unknown[];
  version?: number;
  createdAt?: string;
}

export interface BuyerDemandProfile {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  clientFullName: string;
  clientPhone: string;
  clientEmail?: string;
  crmPartyId?: string;
  targetWilaya: string;
  targetCommune?: string;
  propertyType: 'Apartment' | 'Villa' | 'Commercial' | 'Office' | 'Land';
  maxBudgetDzd: number;
  minRooms?: number;
  minSurfaceM2?: number;
  financingType: 'Cash' | 'BankMortgage' | 'Mixed';
  searchUrgency: 'Immediate' | 'Within3Months' | 'Flexible';
  activeStatus: 'Active' | 'UnderOffer' | 'Archived';
  notes?: string;
  version?: number;
  createdAt: string;
}

export type RealEstateSaleStage = 'Offer' | 'Promesse' | 'Notaire' | 'Enregistrement' | 'Acte' | 'Finalisé';

export interface RealEstateSaleClosingChecklist {
  livretFoncierVerified: boolean;
  certificatNegatifValid: boolean;
  quitusFiscalCleared: boolean;
  mainleveeBankCleared: boolean;
  notaryActSigned: boolean;
}

export interface RealEstateSaleDeal {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  dealNumber: string;
  propertyId: string;
  propertyTitle: string;
  buyerName: string;
  buyerPhone?: string;
  sellerName: string;
  sellerPhone?: string;
  mandateId?: string;
  mandateNumber?: string;
  primaryAgentStaffId?: string;
  primaryAgentName?: string;
  secondaryAgentStaffId?: string;
  secondaryAgentName?: string;
  primarySplitBps: number;
  secondarySplitBps: number;
  salePriceDzd: number;
  commissionHtDzd: number;
  commissionTvaDzd: number;
  commissionTtcDzd: number;
  depositPaidDzd: number;
  notaryName?: string;
  notaryStudyWilaya?: string;
  stage: RealEstateSaleStage;
  closingChecklist: RealEstateSaleClosingChecklist;
  closingDate?: string;
  unifiedDocumentId?: string;
  unifiedPaymentId?: string;
  journalEntryId?: string;
  notes?: string;
  version?: number;
  createdAt: string;
  updatedAt: string;
}

export interface RealEstateOwnerLedgerEntry {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  leaseId?: string;
  propertyId?: string;
  ownerName: string;
  propertyTitle?: string;
  entryType: 'RentCredit' | 'AgencyFee' | 'MaintenanceDebit' | 'Payout';
  amountDzd: number;
  entryDate: string;
  reference: string;
  unifiedPaymentId?: string;
  journalEntryId?: string;
  notes?: string;
  version?: number;
  createdAt: string;
}

export interface RealEstateMaintenanceTicket {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  ticketNumber: string;
  propertyId: string;
  propertyTitle: string;
  leaseId?: string;
  ownerName: string;
  tenantName?: string;
  category: 'Plumbing' | 'Electrical' | 'Hvac' | 'Elevator' | 'Structural' | 'General';
  priority: 'Low' | 'Medium' | 'High' | 'Urgent';
  title: string;
  description?: string;
  vendorName?: string;
  vendorPhone?: string;
  estimatedCostDzd: number;
  actualCostDzd: number;
  chargeTarget: 'Owner' | 'Tenant' | 'Agency';
  ownerLedgerEntryId?: string;
  status: 'Open' | 'Assigned' | 'InProgress' | 'Resolved' | 'Closed';
  reportedAt: string;
  resolvedAt?: string;
  version?: number;
  createdAt: string;
  updatedAt: string;
}

export interface RealEstateAgentCommission {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  agentStaffId: string;
  agentName: string;
  roleType: 'primary' | 'secondary' | 'listing' | 'selling';
  sourceType: 'SaleDeal' | 'Lease' | 'Manual';
  sourceId?: string;
  referenceNumber: string;
  periodMonth: string;
  grossCommissionCentimes: number;
  splitBps: number;
  agentShareCentimes: number;
  agentShareDzd: number;
  status: 'pending' | 'posted_to_payroll' | 'cancelled';
  payrollRunId?: string;
  version?: number;
  createdAt: string;
  updatedAt: string;
}

export interface SyndicBuilding {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  buildingCode: string;
  name: string;
  address: string;
  wilaya: string;
  totalLots: number;
  totalTantiemes: number;
  reserveFundDzd: number;
  managerName?: string;
  notes?: string;
  version?: number;
  createdAt: string;
  updatedAt: string;
}

export interface SyndicFundCallAllocation {
  lotNumber: string;
  ownerName: string;
  tantiemes: number;
  amountCentimes: number;
  amountDzd: number;
  paidDzd: number;
  status: 'Due' | 'Partial' | 'Paid';
}

export interface SyndicFundCall {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  buildingId: string;
  buildingName: string;
  callNumber: string;
  quarterLabel: string;
  dueDate: string;
  totalBudgetDzd: number;
  totalTantiemes: number;
  allocations: SyndicFundCallAllocation[];
  collectedDzd: number;
  status: 'Draft' | 'Issued' | 'Partial' | 'Closed';
  version?: number;
  createdAt: string;
  updatedAt: string;
}

export interface SyndicAssembly {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  buildingId: string;
  buildingName: string;
  title: string;
  assemblyType: 'AGO' | 'AGE';
  meetingDate: string;
  presentTantiemes: number;
  representedTantiemes: number;
  totalTantiemes: number;
  quorumPercent: number;
  quorumReached: boolean;
  resolutionsSummary?: string;
  status: 'Scheduled' | 'Held' | 'Adjourned';
  version?: number;
  createdAt: string;
  updatedAt: string;
}

export interface DevProgram {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  programCode: string;
  name: string;
  wilaya: string;
  commune?: string;
  promoterName: string;
  fgciGuaranteeRef?: string;
  deliveryQuarter: string;
  totalUnits: number;
  status: 'Planning' | 'Foundation' | 'Structure' | 'Finishing' | 'Delivered';
  version?: number;
  createdAt: string;
  updatedAt: string;
}

export interface DevVefaMilestone {
  code: 'RESERVATION' | 'FONDATIONS' | 'GROS_OEUVRE' | 'CLOS_COUVERT' | 'LIVRAISON' | string;
  label: string;
  percentBps: number; // out of 10000 total
  amountDzd: number;
  dueDate?: string;
  status: 'Pending' | 'Called' | 'Paid';
  paidAt?: string;
}

export interface DevLot {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  programId: string;
  programName: string;
  lotCode: string;
  typology: 'F2' | 'F3' | 'F4' | 'F5' | 'Duplex' | 'Local';
  floorNumber: number;
  surfaceM2: number;
  priceDzd: number;
  buyerName?: string;
  buyerPhone?: string;
  milestones: DevVefaMilestone[];
  paidTotalDzd: number;
  status: 'Available' | 'Reserved' | 'VefaSigned' | 'Delivered';
  version?: number;
  createdAt: string;
  updatedAt: string;
}

export interface StudentHousingBed {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  residenceName: string;
  roomCode: string;
  bedCode: string;
  semesterLabel: string;
  monthlyRateDzd: number;
  semesterDepositDzd: number;
  depositPaid: boolean;
  studentName?: string;
  studentPhone?: string;
  universityName?: string;
  checkInDate?: string;
  checkOutDate?: string;
  status: 'Vacant' | 'Occupied' | 'Reserved' | 'Maintenance';
  version?: number;
  createdAt: string;
  updatedAt: string;
}

export interface VacationRentalStay {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  stayCode: string;
  propertyId: string;
  propertyTitle: string;
  guestName: string;
  guestPhone: string;
  checkInDate: string; // YYYY-MM-DD (half-open start)
  checkOutDate: string; // YYYY-MM-DD (half-open end)
  nightsCount: number;
  nightlyRateDzd: number;
  cleaningFeeDzd: number;
  totalAmountDzd: number;
  depositDzd: number;
  cleaningStatus: 'Pending' | 'InProgress' | 'CleanReady';
  status: 'Confirmed' | 'CheckedIn' | 'CheckedOut' | 'Cancelled';
  notes?: string;
  version?: number;
  createdAt: string;
  updatedAt: string;
}

// ==========================================
// CATEGORY 12: MANUFACTURING & WORKSHOP PRODUCTION
// ==========================================

export interface ManufacturingBomComponent {
  id?: string;
  rawProductId: string;
  rawProductName: string;
  rawProductSku?: string;
  quantity: number;
  unit: string;
  scrapAllowancePercent?: number; // e.g. 5 for 5%
  unitCostDzd: number;
  subTotalCostDzd?: number;
  isSubAssembly?: boolean;
  subBomId?: string;
}

export interface ManufacturingRoutingStep {
  id: string;
  stepNumber: number;
  workCenterId: string;
  workCenterName: string;
  operationName: string;
  setupTimeMinutes: number;
  runTimePerUnitMinutes: number;
  operatorRateDzdPerHour: number;
  machineRateDzdPerHour: number;
  requiredSkillLevel?: string;
  safetyPpeNotes?: string;
}

export interface ManufacturingBom {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  finishedProductId: string;
  finishedProductName: string;
  finishedProductSku?: string;
  bomCode: string;
  bomFamilyId?: string;
  parentBomId?: string;
  version?: number;
  archetype?: 'Discrete' | 'CustomJob' | 'BatchProcess' | 'TextileApparel';
  batchYield: number;
  unit: string;
  standardLaborHours: number;
  components: ManufacturingBomComponent[];
  routingSteps?: ManufacturingRoutingStep[];
  totalMaterialCostDzd?: number;
  totalLaborCostDzd?: number;
  totalLaborMachineCostDzd?: number;
  estimatedCostDzd: number;
  suggestedSalePriceDzd?: number;
  targetMarginPercent?: number;
  isActive: boolean;
  status?: 'Draft' | 'UnderReview' | 'Active' | 'Archived';
  notes?: string;
  rowVersion?: number;
  createdAt: string;
  updatedAt?: string;
}

export interface ManufacturingBomSnapshot {
  bomId: string;
  bomCode: string;
  version: number;
  capturedAt: string;
  batchYield: number;
  standardCostCentimes: number;
  components: ManufacturingBomComponent[];
  routingSteps: ManufacturingRoutingStep[];
}

export interface ManufacturingOrder {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  orderNumber: string;
  bomId: string;
  bomCode?: string;
  pinnedBomVersion?: number;
  bomSnapshot?: ManufacturingBomSnapshot;
  productName: string;
  targetQuantity: number;
  quantityOrdered?: number;
  actualQuantityProduced?: number;
  quantityProduced?: number;
  quantityScrapped?: number;
  scrapQuantity?: number;
  scrapReasonCode?: string;
  assignedStation?: string;
  assignedWorkCenterIds?: string[];
  targetDueDate?: string;
  batchLotNumber: string;
  startDate: string;
  dueDate: string;
  completedDate?: string;
  status: 'Draft' | 'Planned' | 'Scheduled' | 'MaterialsIssued' | 'InProduction' | 'QC' | 'QC_Pending' | 'Completed' | 'Cancelled';
  totalMaterialCostDzd: number;
  totalLaborCostDzd: number;
  totalCostDzd: number;
  unitPieceRateCentimes?: number;
  actualMaterialCostCentimes?: number;
  actualLaborCostCentimes?: number;
  cmupRecalcDeltaCentimes?: number;
  linkedUnifiedDocId?: string;
  clientOrderId?: string;
  clientName?: string;
  crmPartyId?: string;
  notes?: string;
  version?: number;
  createdAt: string;
  updatedAt?: string;
}

export interface MfgPpeChecklist {
  glasses: boolean;
  gloves: boolean;
  shoes: boolean;
  helmet: boolean;
}

export interface WorkstationSessionLog {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  operatorStaffId?: string;
  operatorName: string;
  pinVerified?: boolean;
  pinVerifiedAt?: string;
  ppeChecklist?: MfgPpeChecklist;
  ppeVerified?: boolean;
  ppeVerifiedAt?: string;
  workCenterId: string;
  workCenterName: string;
  orderId: string;
  orderNumber: string;
  stepNumber: number;
  operationName: string;
  startTime: string;
  endTime?: string;
  durationSeconds: number;
  pauseDurationSeconds: number;
  pauseReason?: 'ToolingChange' | 'Breakdown' | 'ShiftChange' | 'MaterialWait';
  downtimeReason?: string;
  goodQuantity: number;
  scrapQuantity: number;
  scrapReason?: 'SetupPiece' | 'DimensionError' | 'BurntMaterial' | 'Cracked' | string;
  pieceRateCentimes?: number;
  status: 'Active' | 'Paused' | 'Submitted';
  version?: number;
  createdAt: string;
}

export interface RawMaterialStockItem {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  sku: string;
  name: string;
  category: 'Metals' | 'Plastics' | 'Chemicals' | 'Wood' | 'Textiles' | 'Hardware' | 'Packaging';
  currentStock: number;
  allocatedStock: number;
  availableStock: number;
  reorderThreshold: number;
  unit: string;
  unitCostPmpDzd: number;
  totalValuationDzd: number;
  warehouseLocation: string;
  supplierLotNumber?: string;
  onmlCertificateRef?: string;
  version?: number;
  createdAt: string;
}

export interface MaterialTransferVoucher {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  voucherNumber: string; // e.g. "BSM-2026-00421"
  voucherType: 'BonDeSortie' | 'BonDeReception' | 'BonDeTransfert';
  orderId?: string;
  orderNumber?: string;
  recipientStaffName: string;
  transferDate: string;
  items: Array<{
    materialId: string;
    materialName: string;
    quantity: number;
    unit: string;
    unitCostDzd: number;
    lotNumber?: string;
  }>;
  totalValueDzd: number;
  notes?: string;
  version?: number;
}

export interface QualityInspectionRecord {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  inspectionNumber: string; // e.g. "QC-2026-00084"
  orderId: string;
  orderNumber: string;
  batchLotNumber: string;
  productName: string;
  sampleSize: number;
  inspectedQuantity: number;
  acceptedQuantity: number;
  rejectedQuantity: number;
  verdict: 'Accepted' | 'AcceptedWithDerogation' | 'Quarantined' | 'Scrapped';
  checkpoints: Array<{
    parameter: string;
    nominalValue: string;
    tolerance: string;
    measuredValue: string;
    passed: boolean;
  }>;
  inspectorName: string;
  inspectionDate: string;
  certificateOfConformityGenerated: boolean;
  notes?: string;
  version?: number;
}

export interface MfgNcrRecord {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  ncrNumber: string;
  orderId?: string;
  qcInspectionId?: string;
  ofNumber: string;
  lotNumber?: string;
  productName: string;
  scrappedQuantity: number;
  reason: string;
  disposition: 'Scrapped' | 'Quarantined' | 'Rework';
  status: 'Open' | 'Reviewed' | 'Closed';
  cmupAdjustmentHeld: boolean;
  notes?: string;
  version?: number;
  createdAt: string;
}

export interface MfgAlertRecord {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  alertNumber: string;
  alertType: 'AndonStop' | 'MaterialShortage' | 'ExcessScrap' | 'MaintenanceDue' | 'QualityHold';
  severity: 'info' | 'warning' | 'critical';
  workstationId?: string;
  workstationName?: string;
  orderId?: string;
  orderNumber?: string;
  raisedByStaffId?: string;
  raisedByName: string;
  notifiedRoles: string[];
  message: string;
  status: 'Open' | 'Acknowledged' | 'Resolved';
  acknowledgedBy?: string;
  acknowledgedAt?: string;
  resolvedBy?: string;
  resolvedAt?: string;
  resolutionNotes?: string;
  version?: number;
  createdAt: string;
  updatedAt?: string;
}

export interface MfgFinishedGoodsLot {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  lotNumber: string;
  sku: string;
  productName: string;
  orderId?: string;
  orderNumber?: string;
  qcInspectionId?: string;
  qtyProduced: number;
  qtyReserved: number;
  qtyDelivered: number;
  unit: string;
  unitCmupCentimes: number;
  warehouseLocation: string;
  releaseStatus: 'Quarantine' | 'Released' | 'Shipped' | 'Hold';
  linkedUnifiedDocId?: string;
  producedAt: string;
  releasedAt?: string;
  releasedBy?: string;
  notes?: string;
  version?: number;
  createdAt: string;
  updatedAt?: string;
}

export interface MfgMachineAsset {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  code: string;
  name: string;
  department: string;
  machineType: string;
  hourlyCostDzd: number;
  status: 'Idle' | 'Running' | 'Setup' | 'Maintenance';
  currentOrderCode?: string;
  runningHours: number;
  cycleCount: number;
  maintenanceIntervalHours: number;
  maintenanceIntervalDays: number;
  lastMaintenanceDate?: string;
  nextMaintenanceDueDate?: string;
  version?: number;
  createdAt: string;
  updatedAt?: string;
}

export interface MfgMachineMaintenanceLog {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  ticketNumber: string;
  machineId: string;
  machineName: string;
  maintenanceType: 'Preventive' | 'Corrective' | 'Calibration';
  triggerReason: string;
  runtimeHoursAtService: number;
  cycleCountAtService: number;
  scheduledDate: string;
  completedDate?: string;
  technicianName?: string;
  costCentimes: number;
  status: 'Scheduled' | 'InProgress' | 'Completed' | 'Overdue';
  checklistNotes?: string;
  version?: number;
  createdAt: string;
  updatedAt?: string;
}

export interface MfgPieceRateEntry {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  operatorStaffId?: string;
  operatorName: string;
  workstationLogId?: string;
  orderId?: string;
  orderNumber: string;
  periodMonth: string;
  goodUnits: number;
  scrapUnits: number;
  ratePerPieceCentimes: number;
  grossAmountCentimes: number;
  status: 'accrued' | 'posted_to_payroll' | 'paid';
  payrollRunId?: string;
  notes?: string;
  version?: number;
  createdAt: string;
  updatedAt?: string;
}

export interface MfgCuttingPartInput {
  id: string;
  label: string;
  lengthMm: number;
  widthMm?: number;
  quantity: number;
  allowRotation?: boolean;
}

export interface MfgCuttingStockBarOrSheet {
  stockIndex: number;
  usedMmOrArea: number;
  totalMmOrArea: number;
  wasteMmOrArea: number;
  offcutsMm: Array<{ lengthMm: number; widthMm?: number; reusable: boolean }>;
  cuts: Array<{ label: string; xMm: number; yMm?: number; lengthMm: number; widthMm?: number }>;
}

export interface MfgCuttingLayoutResult {
  mode: '1d_linear' | '2d_sheet';
  stockUnitsRequired: number;
  totalDemandedAreaOrLength: number;
  totalStockAreaOrLength: number;
  wastePercent: number;
  reusableOffcutsCount: number;
  reusableOffcutsSummary: Array<{ lengthMm: number; widthMm?: number; count: number }>;
  layouts: MfgCuttingStockBarOrSheet[];
}

export interface MfgCuttingPlan {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  planNumber: string;
  title: string;
  tradeCategory: 'Textile' | 'Wood' | 'Aluminum' | 'Marble';
  cuttingMode: '1d_linear' | '2d_sheet';
  stockLengthMm: number;
  stockWidthMm: number;
  kerfMm: number;
  parts: MfgCuttingPartInput[];
  layoutResult: MfgCuttingLayoutResult;
  stockUnitsRequired: number;
  wastePercent: number;
  reusableOffcuts: Array<{ lengthMm: number; widthMm?: number; count: number }>;
  linkedQuoteId?: string;
  unitPriceCentimes: number;
  version?: number;
  createdAt: string;
  updatedAt?: string;
}

// ==========================================
// CATEGORY 13: LEGAL & ACCOUNTING CABINETS
// ==========================================
export type LegalConfidentialityLevel =
  | 'PublicClient'
  | 'Internal'
  | 'Restricted'
  | 'SecretDefense'
  | 'NotarialMinute';

export interface LegalMatter {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  matterNumber: string;
  title: string;
  titleAr?: string;
  category: 'Commercial' | 'Civil' | 'Penal' | 'Labor' | 'TaxAdvisory' | 'NotaryAct' | 'Administrative' | 'RealEstate';
  clientName: string;
  clientNameAr?: string;
  clientPhone: string;
  crmPartyId?: string;
  clientNinOrNif?: string;
  adversePartyName?: string;
  adversePartyNameAr?: string;
  courtJurisdiction?: string;
  chamber?: string;
  assignedLawyer: string;
  retainerAmountDzd: number;
  trustEscrowBalanceDzd: number;
  status: 'Active' | 'PendingHearing' | 'UnderDeliberation' | 'Closed' | 'Archived';
  nextHearingDate?: string;
  cpcaDeadlineId?: string;
  notes?: string;
  confidentialityLevel?: LegalConfidentialityLevel;
  allowedRoles?: string[];
  conflictStatus?: 'clear' | 'warning' | 'conflict' | 'overridden';
  conflictCheckedAt?: string;
  conflictOverrideReason?: string;
  clientPortalToken?: string;
  portalEnabled?: boolean;
  isArbitration?: boolean;
  version?: number;
  createdAt: string;
}

export interface LegalHearing {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  matterId: string;
  matterNumber?: string;
  matterTitle?: string;
  matterTitleAr?: string;
  hearingDate: string;
  hearingTime?: string;
  courtName?: string;
  courtRoom?: string;
  chamber?: string;
  benchJudge?: string;
  presidingJudge?: string;
  purpose?: string;
  purposeAr?: string;
  objective?: string;
  resultSummary?: string;
  outcomeNotes?: string;
  postponementCode?: string; // e.g. "RPP" (Pièces), "RPO" (Observations), "Delibere"
  isCompleted?: boolean;
  nextDate?: string;
  status?: 'Scheduled' | 'Attended' | 'Postponed' | 'Ruled' | string;
  originalRequestedDate?: string;
  autoShiftedReason?: string;
  reminderSentAt?: string;
  reminderChannel?: string;
  version?: number;
  createdAt?: string;
}

export interface CPCADeadline {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  matterId: string;
  caseNumber: string;
  courtJurisdiction: string;
  chamber: string;
  recourseType: 'appel_civil' | 'appel_commercial' | 'appel_social' | 'opposition' | 'pourvoi_cassation' | 'appel_refere';
  notificationDate: string;
  bailiffName: string;
  domicileCategory: 'local' | 'grand_sud' | 'abroad';
  statutoryBaseDays: number;
  distanceExtensionDays: number;
  terminalExpiryDate: string;
  isRolledOver: boolean;
  rolloverReason?: string;
  status: 'running' | 'approaching' | 'critical' | 'filed' | 'forfeited';
  appealFilingReceipt?: {
    filingDate: string;
    greffeRegistrationNumber: string;
    greffierName: string;
  };
  notes?: string;
  version?: number;
  createdAt: string;
}

export interface NotaryDeed {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  repertoireNumber: string;
  repertoireIndex: number;
  actType: 'vente_immobiliere' | 'donation' | 'bail_commercial' | 'fredha' | 'statuts_societe' | 'procuration';
  title: string;
  titleAr: string;
  transactionValueDzd: number;
  parties: {
    vendorName: string;
    vendorNin: string;
    purchaserName: string;
    purchaserNin: string;
  };
  cadastralReference?: {
    wilaya: string;
    commune: string;
    section: string;
    ilot: string;
    lotNumber: string;
    livretFoncierNumber?: string;
  };
  financials: {
    honorairesHtDzd: number;
    tvaAmountDzd: number;
    droitsEnregistrementDzd: number;
    droitsPubliciteDzd: number;
    totalProvisionClientDzd: number;
  };
  status: 'draft' | 'minute_signed' | 'enregistre_impots' | 'publie_conservation' | 'annule_au_repertoire';
  signedAt?: string;
  conservationVolume?: string;
  conservationNumber?: string;
  version?: number;
  createdAt: string;
}

export interface EscrowAccount {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  matterId: string;
  matterReference: string;
  clientId?: string;
  clientName: string;
  beneficiaryName: string;
  bankAccountRef?: string;
  bankStatementBalanceDzd?: number;
  totalDepositedDzd: number;
  totalDisbursedDzd: number;
  currentBalanceDzd: number;
  isLocked: boolean;
  releasePinHash?: string;
  reconciledAt?: string;
  cadastralClearanceProof?: {
    volume: string;
    number: string;
    recordedAt: string;
  };
  transactions: EscrowTransaction[];
  version?: number;
}

export interface EscrowTransaction {
  id: string;
  escrowAccountId: string;
  date: string;
  type: 'deposit_received' | 'tax_disbursement' | 'seller_final_payout' | 'reimbursement';
  amountDzd: number;
  paymentMode: 'virement_bancaire' | 'cheque_de_banque' | 'tresor_public';
  bankReference: string;
  authorizedByStaff: string;
  notes?: string;
}

export interface SCFJournalEntry {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  entryNumber: string;
  journalCode: 'VE' | 'AC' | 'BQ' | 'CA' | 'OD';
  date: string;
  pieceJustificativeRef: string;
  libelle: string;
  lines: Array<{
    id: string;
    accountNumber: string;
    accountLabel: string;
    debitDzd: number;
    creditDzd: number;
  }>;
  totalDebitDzd: number;
  totalCreditDzd: number;
  isBalanced: boolean;
  status: 'validated' | 'draft' | 'closed_period';
  version?: number;
}

export interface CashReceipt {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  receiptNumber: string;
  clientName: string;
  matterTitle: string;
  totalHtDzd: number;
  tvaDzd: number;
  paymentMethod: 'especes' | 'cheque' | 'virement' | 'baridimob';
  timbreFiscalDzd: number;
  netCollectedDzd: number;
  cashierName: string;
  invoiceId?: string;
  clientId?: string;
  matterId?: string;
  unifiedDocumentId?: string;
  unifiedPaymentId?: string;
  journalEntryId?: string;
  version?: number;
  createdAt: string;
}


export interface LegalClientEntity {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  clientType: 'personne_physique' | 'personne_morale';
  nameFr: string;
  nameAr: string;
  ninOrNif: string;
  commercialRegistryNumber?: string;
  phone: string;
  email?: string;
  addressFr: string;
  addressAr: string;
  wilaya: string;
  courtJurisdiction: string;
  activeMattersCount: number;
  outstandingBalanceDzd: number;
  version?: number;
  createdAt: string;
}

export interface LegalTimeEntry {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  matterId?: string;
  matterNumber?: string;
  clientName?: string;
  counselName: string;
  activityType: 'consultation' | 'audience' | 'redaction' | 'recherche' | 'negociation' | 'audit';
  description: string;
  durationMinutes: number;
  hourlyRateDzd: number;
  tvaRate: 0 | 9 | 19;
  amountHtCentimes: number;
  isBillable: boolean;
  isBilled: boolean;
  invoiceId?: string;
  billedAt?: string;
  entryDate: string;
  version?: number;
  createdAt: string;
}

export interface LegalFeeInvoice {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  invoiceNumber: string;
  matterId?: string;
  matterNumber?: string;
  clientId?: string;
  crmPartyId?: string;
  clientName: string;
  feesHtDzd: number;
  disbursementsDzd: number;
  tvaRate: 0 | 9 | 19;
  tvaDzd: number;
  timbreDzd: number;
  totalTtcDzd: number;
  totalTtcCentimes: number;
  paidAmountDzd: number;
  status: 'Draft' | 'Sent' | 'Partial' | 'Paid';
  issueDate: string;
  dueDate?: string;
  timeEntryIds: string[];
  lineItems: Array<{
    entryId: string;
    description: string;
    durationMinutes: number;
    hourlyRateDzd: number;
    amountHtDzd: number;
  }>;
  unifiedDocumentId?: string;
  journalEntryId?: string;
  notes?: string;
  version?: number;
  createdAt: string;
}

export interface LegalHolidayEntry {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  holidayDate: string;
  label: string;
  labelAr?: string;
  holidayKind: 'fixed' | 'islamic' | 'judicial' | 'custom';
  isActive: boolean;
  version?: number;
  createdAt: string;
}

export interface LegalDocTemplate {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  code: string;
  title: string;
  titleAr?: string;
  templateType: 'mise_en_demeure' | 'requete' | 'conclusions' | 'procuration' | 'bail' | 'quittance' | 'custom';
  bodyTemplate: string;
  variables: string[];
  isSystem?: boolean;
  version?: number;
  createdAt: string;
}

export interface LegalSignedDocument {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId?: string;
  matterId?: string;
  matterReference?: string;
  vaultCode?: string;
  title: string;
  docCategory: string;
  roleScope: 'avocat' | 'notaire' | 'comptable' | 'secretaire';
  vaultStatus: 'OriginalScanned' | 'Confidential' | 'MinuteOfficielle' | 'DossierAudit' | 'PieceClient';
  confidentialityLevel: LegalConfidentialityLevel;
  fileUrl?: string;
  storageBucket?: string;
  storagePath?: string;
  sha256Hash?: string;
  fileSizeBytes?: number;
  mimeType?: string;
  officialSealNumber?: string;
  cadastralVolume?: string;
  cadastralNumber?: string;
  templateId?: string;
  renderedBody?: string;
  signatureSvg?: string;
  signedByName?: string;
  signedAt?: string;
  isPortalShared?: boolean;
  depositDate?: string;
  version?: number;
  createdAt: string;
}

export interface LegalBailiffAct {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  actNumber: string;
  matterId?: string;
  matterNumber?: string;
  actKind: 'signification' | 'constat' | 'commandement' | 'saisie_execution' | 'expulsion';
  bailiffName: string;
  recipientName: string;
  serviceMode: 'a_personne' | 'a_domicile' | 'mairie' | 'parquet' | 'refus';
  serviceDate: string;
  linkedCpcaDeadlineId?: string;
  pvSummary?: string;
  status: 'draft' | 'served' | 'pv_logged' | 'returned_unserved';
  feeCentimes: number;
  version?: number;
  createdAt: string;
}

export interface LegalArbitrationMilestone {
  id: string;
  label: string;
  targetDate: string;
  completedDate?: string;
  status: 'pending' | 'in_progress' | 'done';
}

export interface LegalArbitrationTimeline {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  caseCode: string;
  matterId?: string;
  matterNumber?: string;
  arbitrationSeat: string;
  rulesFramework: string;
  tribunalChair?: string;
  claimantName: string;
  respondentName: string;
  amountInDisputeCentimes: number;
  phase: string;
  milestones: LegalArbitrationMilestone[];
  awardDueDate?: string;
  status: 'active' | 'suspended' | 'award_rendered' | 'exequatur' | 'closed';
  version?: number;
  createdAt: string;
}

export interface LegalClientLedgerBook {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  dossierCode: string;
  clientId?: string;
  clientName: string;
  clientNif?: string;
  fiscalRegime: 'Reel' | 'IFU' | 'Liberal';
  fiscalPeriod: string;
  tvaCollecteeCentimes: number;
  tvaDeductibleCentimes: number;
  creditTvaAnterieurCentimes: number;
  tvaNetDueCentimes: number;
  tapBaseCentimes: number;
  irgSalairesCentimes: number;
  ibsAcompteCentimes: number;
  timbreFiscalCentimes: number;
  totalG50DueCentimes: number;
  trialBalanceJson: Array<{ accountNumber: string; label: string; debitDzd: number; creditDzd: number }>;
  g50Status: 'draft' | 'validated' | 'filed_dgi' | 'paid';
  liasseReady: boolean;
  filedAt?: string;
  version?: number;
  createdAt: string;
}



// ==========================================
// CATEGORY 14: LOGISTICS & COURIER DISPATCH
// ==========================================
export interface LogisticsShipment {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  trackingCode: string;
  merchantName: string;
  crmPartyId?: string;
  recipientName: string;
  recipientPhone: string;
  destinationWilaya: string;
  destinationAddress: string;
  codAmountDzd: number;
  shippingFeeDzd: number;
  weightKg: number;
  status: 'Created' | 'HubIntake' | 'ReceivedAtHub' | 'Sorted' | 'OutForDelivery' | 'Delivered' | 'Postponed' | 'Returned' | 'Cancelled';
  deliveryMode?: 'HomeDelivery' | 'StopDesk';
  dimensionsCm?: { length: number; width: number; height: number };
  bagId?: string;
  stopDeskShelfCode?: string;
  pickupOtpCode?: string;
  recipientIdNumber?: string;
  returnReasonCode?: string;
  attemptCount?: number;
  stampDutyDzd?: number;
  assignedDriverName?: string;
  podSignatureUrl?: string;
  podPhotoPath?: string;
  podGpsLat?: number;
  podGpsLng?: number;
  podSignedAt?: string;
  podSignedBy?: string;
  otpAttempts?: number;
  otpLockedUntil?: string;
  publicShareCode?: string;
  volumetricWeightKg?: number;
  isFragile?: boolean;
  isSettled?: boolean;
  settledAt?: string;
  notes?: string;
  version?: number;
  createdAt: string;
}

export interface TransportBag {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  bagCode: string; // e.g. "BAG-16-ORN-0042"
  originHubWilaya: number;
  destinationHubWilaya: number;
  securitySealNumber: string; // e.g. "SL-994821"
  shipmentIds: string[];
  totalItemCount: number;
  totalWeightKg: number;
  status: 'Open' | 'Sealed' | 'InTransit' | 'Received' | 'Discrepancy';
  sealedAt?: string;
  receivedAt?: string;
  version?: number;
}

export interface LogisticsManifest {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  manifestNumber: string;
  driverName: string;
  driverPhone: string;
  driverNin?: string; // Numéro d'Identification Nationale (NIN)
  vehiclePlate: string;
  transportCardNumber?: string;
  dispatchDate: string;
  zoneWilaya: string;
  originHub?: string;
  destinationHub?: string;
  bagIds?: string[];
  sealNumbers?: string[];
  shipmentIds: string[];
  totalShipmentsCount: number;
  totalCodExpectedDzd: number;
  totalCodCollectedDzd: number;
  totalGrossWeightKg?: number;
  status: 'Draft' | 'Dispatched' | 'Completed' | 'Reconciled';
  version?: number;
  createdAt: string;
}

export interface CourierCashDischarge {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  cashierStaffId: string;
  courierStaffId: string;
  manifestId: string;
  dischargeNumber: string; // "DECH-2026-0891"
  deliveredCount: number;
  returnedCount: number;
  expectedParcelCount?: number;
  expectedCodDzd: number;
  actualCashTurnedInDzd: number;
  discrepancyDzd: number;
  counterfeitAmountDzd?: number;
  damagedAmountDzd?: number;
  requiresSupervisorReview?: boolean;
  banknotesCount: {
    note2000: number;
    note1000: number;
    note500: number;
    note200: number;
    coins: number;
  };
  courierSignatureConfirmed: boolean;
  status: 'Clean' | 'Shortage' | 'Surplus';
  timestamp: string;
  version?: number;
}

export interface StopDeskInventoryItem {
  id: string;
  shipmentId: string;
  trackingCode: string;
  recipientName: string;
  recipientPhone: string;
  shelfCode: string; // e.g. "RACK-B-04"
  arrivedAt: string;
  otpCode: string;
  status: 'InRack' | 'Delivered' | 'ReturnScheduled';
  recipientIdType?: 'CNI_Biometrique' | 'Permis' | 'Passeport';
  recipientIdNumber?: string;
  deliveredTimestamp?: string;
}

export interface MerchantRemittanceBatch {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  batchNumber: string;
  merchantName: string;
  crmPartyId?: string;
  ccpAccount: string;
  ccpKey: number;
  grossCodDzd: number;
  shippingFeesDzd: number;
  returnFeesDzd: number;
  netPayoutDzd: number;
  paymentChannel: 'AlgeriePoste_SFP01' | 'BaridiMob' | 'Virement_Bancaire' | 'Especes';
  ccpValidated?: boolean;
  status: 'Draft' | 'Approved' | 'Executed';
  executedAt?: string;
  version?: number;
}

export interface LogisticsParcelEvent {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  parcelId: string;
  trackingCode: string;
  status: string;
  location: string;
  notes?: string;
  notificationChannel?: 'whatsapp' | 'email' | 'system';
  notificationRecipient?: string;
  notificationStatus?: 'Queued' | 'Sent' | 'Failed';
  occurredAt: string;
}

export interface LogisticsDeliveryPod {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  parcelId: string;
  trackingCode: string;
  driverName: string;
  outcome: 'Delivered' | 'Postponed' | 'Returned';
  reasonCode?: string;
  signatureSvg?: string;
  photoStoragePath?: string;
  gpsLat?: number;
  gpsLng?: number;
  recipientSignedName?: string;
  notes?: string;
  capturedAt: string;
}

export interface LogisticsDriverPayout {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  payoutNumber: string;
  driverName: string;
  employmentType: 'salaried' | 'freelance_commission';
  periodLabel: string;
  deliveredCount: number;
  returnedCount: number;
  shortageDeductionDzd: number;
  grossCompensationDzd: number;
  taxWithheldDzd: number;
  netPayableDzd: number;
  status: 'Draft' | 'Approved' | 'Paid';
  paidAt?: string;
  createdAt: string;
}

export interface LogisticsVehicleLog {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  vehiclePlate: string;
  logKind: 'Fuel' | 'Maintenance' | 'Insurance' | 'Toll';
  odometerKm: number;
  liters: number;
  costDzd: number;
  providerName?: string;
  notes?: string;
  loggedAt: string;
}

export interface LogisticsMerchantFeeInvoice {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  invoiceNumber: string;
  merchantName: string;
  crmPartyId?: string;
  periodLabel: string;
  deliveredCount: number;
  returnedCount: number;
  grossCodDzd: number;
  totalFeesTtcDzd: number;
  netMerchantPayableDzd: number;
  scfLines: Array<{ accountCode: string; label: string; debitDzd: number; creditDzd: number }>;
  status: 'Draft' | 'Issued' | 'Settled';
  issuedAt: string;
}

export interface LogisticsCarrierIntegration {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  storeName: string;
  platform: 'Shopify' | 'WooCommerce' | 'YouCan' | 'CustomAPI';
  webhookUrl: string;
  signingSecretHint?: string;
  isActive: boolean;
  lastSyncedAt?: string;
  ordersImportedCount: number;
}

export interface LogisticsFreightWaybill {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  waybillNumber: string;
  shipperName: string;
  consigneeName: string;
  originWilaya: string;
  destinationWilaya: string;
  cargoDescription: string;
  weightTons: number;
  distanceKm: number;
  ratePerKmDzd: number;
  fuelSurchargePercent: number;
  loadingFeeDzd: number;
  totalTtcDzd: number;
  vehiclePlate?: string;
  status: 'Scheduled' | 'Loading' | 'InTransit' | 'Delivered';
  createdAt: string;
}

export interface LogisticsMovingQuote {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  quoteNumber: string;
  clientName: string;
  originAddress: string;
  destinationAddress: string;
  volumeM3: number;
  distanceKm: number;
  originFloor: number;
  destinationFloor: number;
  hasElevatorOrigin: boolean;
  hasElevatorDest: boolean;
  packingIncluded: boolean;
  crewSize: number;
  totalTtcDzd: number;
  moveDate?: string;
  status: 'Quoted' | 'Confirmed' | 'Completed';
  createdAt: string;
}

export interface LogisticsColdChainLog {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  vehiclePlate: string;
  cargoType: string;
  recordedTempC: number;
  minAllowedTempC: number;
  maxAllowedTempC: number;
  excursionMinutes: number;
  complianceStatus: 'Compliant' | 'Warning' | 'Breach';
  requiresQuarantine: boolean;
  recordedAt: string;
}

export interface LogisticsCustomsDossier {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  dossierNumber: string;
  importerName: string;
  blAwbReference: string;
  portName: string;
  hsCode: string;
  fobValueDzd: number;
  freightDzd: number;
  insuranceDzd: number;
  customsDutyRatePercent: number;
  totalPayableDzd: number;
  status: 'Lodged' | 'Inspecting' | 'Cleared' | 'Released';
  createdAt: string;
}

export interface LogisticsTowingDispatch {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  dispatchNumber: string;
  callerName: string;
  callerPhone: string;
  vehicleClass: 'VL' | 'Utilitaire' | 'PoidsLourd';
  pickupLocation: string;
  dropoffLocation: string;
  distanceKm: number;
  isNightOrWeekend: boolean;
  needsWinchExtraction: boolean;
  totalDzd: number;
  status: 'Dispatched' | 'OnScene' | 'Completed';
  createdAt: string;
}

// ==========================================
// CATEGORY 15: CONSTRUCTION & BTP CONTRACTING
export type ContractorRole =
  | 'gerant'
  | 'conducteur'
  | 'chef_chantier'
  | 'metreur'
  | 'comptable'
  | 'conducteur_travaux'
  | 'daf_metreur'
  | 'directeur_travaux'
  | 'hse_qualite'
  | 'magasinier_chantier';

export interface ContractorProject {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  projectCode: string;
  projectName: string;
  clientName: string;
  crmPartyId?: string;
  siteLocation: string;
  wilayaNumber?: number;
  tradePresetMode?: 'standard_btp' | 'electrical_plumbing';
  contractAmountDzd: number;
  approvedAvenantsDzd?: number;
  retentionGuaranteePercent: number;
  retentionAmountDzd: number;
  retentionReleasedDzd?: number;
  handoverStage?: 'None' | 'Provisional' | 'Definitive' | 'BankCaution';
  hasBankCautionReplacement?: boolean;
  bankCautionReference?: string;
  startDate: string;
  targetEndDate: string;
  revisedEndDate?: string;
  supervisorName: string;
  progressPercent: number;
  siteNotes?: string;
  status: 'Tendering' | 'SitePreparation' | 'InProgress' | 'ProvisionalHandover' | 'DefinitiveHandover' | 'Archived';
  version?: number;
  createdAt: string;
}

export interface ContractorBoqItem {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  projectId: string;
  lotCode?: string; // e.g. "LOT_01_GROS_OEUVRE"
  lotTitle?: string; // e.g. "Gros Œuvre & Fondations"
  itemCode: string;
  designation: string;
  unit: 'm2' | 'm3' | 'ml' | 'kg' | 'ton' | 'forfait' | 'unit';
  plannedQty: number;
  executedQty: number;
  billedQty?: number;
  unitPriceDzd: number;
  priceStudyMarginPct?: number;
  totalPlannedDzd: number;
  totalExecutedDzd: number;
  isAdditionalWork?: boolean;
  avenantReference?: string;
  boqNotes?: string;
  version?: number;
  createdAt: string;
}

export interface ContractorDailyLog {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  projectId: string;
  date: string;
  logDate?: string;
  weather: 'Ensoleillé' | 'Pluvieux' | 'Venteux / Sirocco' | 'Canicule' | string;
  weatherCondition?: string;
  temperatureMinC?: number;
  temperatureMaxC?: number;
  hasWorkStoppage?: boolean;
  stoppageReason?: 'IntemperiesRain' | 'IntemperiesHeat' | 'Administrative' | 'LackOfMaterial' | string;
  stoppageHours?: number;
  cacobatphNoticeFiled?: boolean;
  onmBulletinReference?: string;
  headcountWorkers: number;
  workforceCount?: number;
  workersPresent?: {
    engineers: number;
    specializedCrafts: number;
    laborers: number;
  };
  equipmentOnSite: string[];
  tasksAccomplished: string;
  worksSummary?: string;
  incidentsSafety: string;
  incidentsOrDelays?: string;
  ctcVisit?: boolean;
  ctcObservationNotes?: string;
  isSignedByBet?: boolean;
  supervisorSignature: string;
  version?: number;
  createdAt: string;
}

export interface ContractorDgp {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  projectId: string;
  dgpNumber: string; // e.g. DGP-04-CHANT-08
  periodLabel: string; // e.g. Situation Mensuelle Mai 2026
  crmPartyId?: string;
  grossCompletedDzd: number;
  previousCumulDzd: number;
  periodGrossDzd: number;
  retentionGuaranteePercent: number; // usually 5%
  retentionGuaranteeDzd: number;
  hasBankCautionReplacement?: boolean;
  advanceAmortizationDzd: number;
  penaltiesDeductedDzd?: number;
  tvaPercent: number; // 9% or 19%
  tvaAmountDzd: number;
  netPayableDzd: number;
  avenantRef?: string;
  verifiedBy?: string;
  signedAt?: string;
  status: 'Draft' | 'SubmittedClient' | 'ApprovedBE' | 'Paid';
  tresorMandatReference?: string;
  issuedDate: string;
  version?: number;
  createdAt: string;
}

export interface ContractorServiceOrder {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  projectId: string;
  osNumber: string; // e.g. "OS N° 03/2026"
  osType: 'Commencement' | 'Suspension' | 'Resumption' | 'Modification';
  effectiveDate: string;
  notificationDate: string;
  reason: 'GeneralStart' | 'IntemperiesWeather' | 'ObstacleSonelgaz' | 'PaymentDelay' | 'DesignRevision';
  durationDaysGranted: number;
  issuerName: string;
  hasReservationLetter?: boolean;
  status: 'Notified' | 'AcceptedWithReservations' | 'Executed';
  version?: number;
  createdAt: string;
}

export interface ConcretePourRecord {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  projectId: string;
  pourDate: string;
  elementPoured: string; // e.g. "Poteaux & Poutres R+2"
  supplierName: string;
  deliverySlipNumber: string;
  volumePouredM3: number;
  concreteGrade: 'B15' | 'B20' | 'B25' | 'B30' | 'B35';
  slumpCm: number;
  testCylindersTaken: number;
  strength7DaysMpa?: number;
  strength28DaysMpa?: number;
  ctcClearanceObtained: boolean;
  signoffStatus?: 'Pending' | 'SignedOff' | 'Blocked';
  signedBy?: string;
  signedAt?: string;
  status: 'CastPending7D' | 'Passed7D' | 'Passed28D' | 'NonConforming';
  version?: number;
  createdAt: string;
}

export interface SubcontractorAgreement {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  projectId: string;
  subcontractorName: string;
  tradeType: string; // e.g. "Étanchéité", "Ferraillage", "Plomberie"
  contactPhone: string;
  contractAmountDzd: number;
  retentionPercent: number; // 5% to 10%
  paidAmountDzd: number;
  retentionHeldDzd: number;
  progressPercent: number;
  quitusSigned: boolean;
  status: 'Active' | 'Completed' | 'Terminated';
  version?: number;
  createdAt: string;
}

export interface EquipmentLogRecord {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  projectId: string;
  equipmentName: string;
  equipmentCategory: 'Excavator' | 'TowerCrane' | 'BackhoeLoader' | 'DumpTruck' | 'Generator';
  matriculeNumber: string;
  operatingHours: number;
  fuelAddedLiters: number;
  theoreticalHourlyBurnRate: number;
  actualHourlyBurnRate: number;
  hasOverconsumptionAlert: boolean;
  hourlyRateDzd?: number;
  date: string;
  operatorName: string;
  version?: number;
  createdAt: string;
}

export interface CaisseExpenseRecord {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  projectId: string;
  expenseDate: string;
  beneficiaryName: string;
  expenseCategory: 'EmergencyHardware' | 'SiteSecurity' | 'SandQuarry' | 'CateringMuster' | 'FuelTransport';
  amountDzd: number;
  timbreFiscalDzd: number;
  netCashDisbursedDzd: number;
  voucherNumber: string;
  approvedBy: string;
  version?: number;
  createdAt: string;
}

export interface ContractorAvenant {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  projectId: string;
  avenantNumber: string;
  title: string;
  reason: 'AdditionalWork' | 'QuantityVariance' | 'TechnicalRevision' | 'TimeExtension';
  amountDeltaDzd: number;
  timeExtensionDays: number;
  status: 'Draft' | 'Submitted' | 'Approved' | 'Rejected';
  approvedBy?: string;
  approvedAt?: string;
  version?: number;
  createdAt: string;
}

export interface ContractorTender {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  tenderNumber: string;
  clientAuthority: string;
  title: string;
  wilayaCode?: string;
  submissionDeadline: string;
  dryCostDzd: number;
  overheadPct: number;
  marginPct: number;
  bidAmountDzd: number;
  bidBondDzd: number;
  status: 'Draft' | 'Submitted' | 'Shortlisted' | 'Awarded' | 'Lost';
  awardedProjectId?: string;
  version?: number;
  createdAt: string;
}

export interface BankGuaranteeRecord {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  projectId: string;
  guaranteeNumber: string;
  guaranteeType: 'soumission' | 'bonne_execution' | 'avance' | 'retenue_substitution';
  bankName: string;
  amountDzd: number;
  issueDate: string;
  expiryDate: string;
  status: 'Active' | 'Released' | 'Called' | 'Expired';
  releasedAt?: string;
  version?: number;
  createdAt: string;
}

export interface SiteMaterialStockRecord {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  projectId: string;
  crmPartyId?: string;
  name: string;
  unit: string;
  stockQuantity: number;
  unitCostDzd: number;
  version?: number;
  createdAt: string;
}

export interface MaterialRequisitionRecord {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  projectId: string;
  materialId?: string;
  reqNumber: string;
  materialName: string;
  unit: string;
  qtyRequested: number;
  qtyDelivered: number;
  unitCostDzd: number;
  supplierName?: string;
  requestedBy: string;
  status: 'Requested' | 'Approved' | 'Delivered' | 'Consumed';
  version?: number;
  createdAt: string;
}

export interface SubcontractorStatementRecord {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  projectId: string;
  subcontractorId: string;
  claimNumber: string;
  grossWorkDzd: number;
  previousCumulDzd: number;
  periodGrossDzd: number;
  retentionPct: number;
  retentionHeldDzd: number;
  retentionReleased: boolean;
  netPayableDzd: number;
  paymentRef?: string;
  status: 'Submitted' | 'Verified' | 'Paid';
  version?: number;
  createdAt: string;
}

export interface DailyWorkerPayrollRecord {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  projectId: string;
  workDate: string;
  workerName: string;
  tradeRole: string;
  daysWorked: number;
  overtimeHours: number;
  dailyRateDzd: number;
  totalGrossDzd: number;
  cacobatphDeclared: boolean;
  paidStatus: 'Pending' | 'Paid';
  version?: number;
  createdAt: string;
}

export interface SitePlanningTask {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  projectId: string;
  lotCode: string;
  taskName: string;
  startDate: string;
  endDate: string;
  progressPercent: number;
  milestoneCritical: boolean;
  photoPath?: string;
  status: 'Planned' | 'InProgress' | 'Delayed' | 'Completed';
  version?: number;
  createdAt: string;
}

export interface SafetyIncidentRecord {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  projectId: string;
  incidentDate: string;
  severity: 'NearMiss' | 'Minor' | 'Major' | 'Critical';
  description: string;
  correctiveAction?: string;
  status: 'Open' | 'Investigating' | 'Resolved' | 'Closed';
  injuryCount: number;
  siteZone?: string;
  photoPath?: string;
  reportedByName?: string;
  version?: number;
  createdAt: string;
}

export interface CacobatphDossierRecord {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  projectId: string;
  periodLabel: string;
  startDate: string;
  endDate: string;
  stoppageHours: number;
  weatherCondition: string;
  onmBulletinRef?: string;
  cacobatphCenter: string;
  workersDeclared: number;
  workerNames: string[];
  totalTaxablePayrollDzd: number;
  contributionDueDzd: number;
  status: 'Draft' | 'Filed' | 'Paid';
  version?: number;
  createdAt: string;
}

export interface ContractorQuickQuote {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  projectId?: string;
  quoteNumber: string;
  tradeDomain: 'electrical' | 'plumbing' | 'hvac';
  clientName: string;
  crmPartyId?: string;
  siteAddress: string;
  interventionSummary: string;
  partsCostDzd: number;
  laborHours: number;
  hourlyRateDzd: number;
  totalHtDzd: number;
  tvaPercent: number;
  totalTtcDzd: number;
  status: 'Quote' | 'Dispatched' | 'Completed' | 'Invoiced';
  technicianName?: string;
  scheduledDate: string;
  version?: number;
  createdAt: string;
}

// ==========================================
// CATEGORY 16/17: AGRI-BUSINESS & DAIRY LIVESTOCK FARMING (ALGERIA)
// ==========================================
export type AgriRole =
  | 'gerant'
  | 'chef_exploitation'
  | 'chef_culture'
  | 'zootechnicien'
  | 'magasinier'
  | 'commercial_gros'
  | 'comptable_agricole'
  | 'regisseur_domaine'
  | 'hq_agro_finance';

export type AgriTenureType = 'concession_loi_10_03' | 'propriete_melk' | 'fermage_location';
export type AgriIrrigationType = 'Drip' | 'Pivot' | 'Sprinkler' | 'Gravity' | 'Rainfed';
export type AgriParcelStatus = 'Fallow' | 'Planted' | 'Growing' | 'Harvesting' | 'Damaged';

export interface AgriParcel {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  name: string;
  code?: string;
  tenureType?: AgriTenureType;
  cadastralSection?: string;
  cadastralDeedRef?: string;
  surfaceHectares: number;
  irrigationType: AgriIrrigationType;
  soilType: string;
  soilPh?: number;
  waterSourceId?: string;
  waterMeterReadingM3?: number;
  anrhAnnualQuotaM3?: number;
  anrhConsumedM3?: number;
  currentCrop?: string;
  plantingDate?: string;
  expectedHarvestDate?: string;
  status: AgriParcelStatus;
  notes?: string;
  version?: number;
  createdAt: string;
}

export type AgriCyclePhase = 'planned' | 'sowing' | 'vegetative' | 'treatment_locked' | 'ready_harvest' | 'closed';

export interface AgriCropCycle {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  parcelId: string;
  cropName: string;
  variety: string;
  campaignYear: number;
  surfaceAllocatedHa: number;
  seedLotNumber?: string;
  seedQuantityKg?: number;
  sowingDate: string;
  projectedHarvestDate: string;
  projectedYieldQtx: number;
  actualYieldQtx?: number;
  currentPhase: AgriCyclePhase;
  activeDarLockoutUntil?: string;
  activePestWarning?: string;
  totalInputCostDzd: number;
  totalLaborCostDzd: number;
  totalMachineryCostDzd: number;
  totalIrrigationCostDzd?: number;
  notes?: string;
  version?: number;
  createdAt: string;
  updatedAt?: string;
}

export interface AgriTreatmentLog {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  parcelId: string;
  cropCycleId?: string;
  treatmentDate: string;
  commercialProductName: string;
  activeIngredient: string;
  targetPestDisease: string;
  dosagePerHa: string;
  totalQuantityUsed?: number;
  darDays: number; // Délai Avant Récolte (Pre-harvest interval)
  harvestAllowedDate: string;
  operatorName: string;
  safetyGearConfirmed?: boolean;
  notes?: string;
  version?: number;
  createdAt: string;
}

export type AgriWorkerType = 'seasonal_piecework' | 'seasonal_daily' | 'permanent_salary';

export interface AgriWorker {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  fullName: string;
  ninOrIdCard?: string;
  phone?: string;
  workerType: AgriWorkerType;
  defaultDailyRateDzd: number;
  defaultPieceRateDzd: number;
  active: boolean;
  version?: number;
  createdAt: string;
}

export interface AgriDailyPointage {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  workerId: string;
  workerName: string;
  parcelId: string;
  parcelName?: string;
  date: string;
  cratesCollected: number;
  calculatedWageDzd: number;
  cashAdvancePaidDzd: number;
  netDueDzd: number;
  isPaid: boolean;
  paidAt?: string;
  supervisorStaffId: string;
  version?: number;
  createdAt: string;
}

export type BovineBreed = 'Holstein' | 'Montbéliarde' | 'Fleckvieh' | 'Brune de l Atlas' | 'Croisée Locale';
export type CowReproStatus = 'Génisse' | 'Lactation' | 'Tarissement' | 'Gestante' | 'Quarantaine' | 'Réformée';

export interface AgriDairyCow {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  earTagNumber: string; // e.g. DZ-16-10482
  nameOrNumber: string;
  breed: BovineBreed | string;
  birthDate: string;
  reproStatus: CowReproStatus;
  lactationNumber: number;
  dailyAvgLiters: number;
  isInWithholdingLockout: boolean;
  withholdingLockoutUntil?: string;
  withholdingReason?: string;
  motherTag?: string;
  sireCode?: string;
  notes?: string;
  species?: 'Bovine' | 'Ovine' | 'Caprine' | 'Other';
  gender?: 'Female' | 'Male';
  healthStatus?: 'Healthy' | 'InTreatment' | 'Quarantine' | 'Sick';
  dailyProductionLiters?: number;
  version?: number;
  createdAt: string;
}

export interface AgriMilkingRecord {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  sessionDate: string;
  sessionPeriod: 'morning' | 'evening';
  totalTankLiters: number;
  rejectedWithholdingLiters: number;
  conformingLiters: number;
  tankTemperatureCelsius: number;
  destinationDairy: string;
  dairyDeliverySlipNo?: string;
  fatContentMg?: number;
  density?: number;
  onilSubsidyRateDzd: number; // 12 DZD/L
  onilTotalSubsidyDzd: number;
  operatorStaffId: string;
  isTankApproved?: boolean;
  isDiscarded?: boolean;
  tankRejectionReason?: string;
  version?: number;
  createdAt: string;
}

export type AgriSalePaymentMethod = 'cash' | 'baridimob' | 'bank_transfer' | 'check' | 'credit_mandataire';

export interface AgriWeighbridgeTicket {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  ticketNumber: string; // e.g. PB-2026-0042
  ticketCode?: string;
  buyerName: string;
  crmPartyId?: string;
  truckPlate: string;
  vehiclePlate?: string;
  driverName?: string;
  parcelId?: string;
  cropDesignation: string;
  grossWeightKg: number;
  truckTareKg: number;
  tareWeightKg?: number;
  crateCount: number;
  cratesCount?: number;
  crateUnitTareKg: number;
  totalCrateTareKg: number;
  netWeightKg: number;
  netWeightQuintaux: number;
  unitPriceDzdPerKg: number;
  subtotalProduceDzd: number;
  totalGrossDzd?: number;
  mandataireFeePercent?: number;
  netFarmPayoutDzd?: number;
  cropVariety?: string;
  qualityGrade?: string;
  paymentMethod: AgriSalePaymentMethod;
  timbreFiscalDzd: number;
  totalAmountDzd: number;
  paidAmountDzd: number;
  remainingDueDzd: number;
  destinationWholesaleMarket: string;
  destinationStorage?: string;
  date: string;
  harvestDate?: string;
  version?: number;
  createdAt: string;
}

// Backwards-compatibility alias
export type AgriHarvestTicket = AgriWeighbridgeTicket;
export type AgriLivestock = AgriDairyCow;

export interface AgriColdStorageChamber {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId?: string;
  chamberCode: string;
  name: string;
  targetTempC: number;
  currentTempC: number;
  humidityPercent: number;
  capacityTons: number;
  occupiedTons: number;
  storedProduct?: string;
  lotCode?: string;
  alertStatus?: 'optimal' | 'warning' | 'critical';
  notes?: string;
  version?: number;
  createdAt: string;
}

export type AgriInputCategory = 'Semences' | 'Engrais' | 'Phytosanitaire' | 'Aliment Bétail' | 'Carburant' | 'Emballage';

export interface AgriStockItem {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId?: string;
  sku?: string;
  name: string;
  category: AgriInputCategory | string;
  unit: string;
  stockQuantity: number;
  minThreshold: number;
  unitCostDzd: number;
  supplierName?: string;
  lotNumber?: string;
  expiryDate?: string;
  notes?: string;
  version?: number;
  createdAt: string;
}

export interface AgriStockMovement {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId?: string;
  stockItemId: string;
  itemName: string;
  movementType: 'in' | 'out' | 'adjustment';
  quantity: number;
  unitCostDzd: number;
  totalCostDzd: number;
  parcelId?: string;
  cropCycleId?: string;
  referenceCode?: string;
  movementDate: string;
  notes?: string;
  version?: number;
  createdAt: string;
}

export interface AgriHerdHealthEvent {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId?: string;
  animalId?: string;
  earTagNumber?: string;
  eventType: 'vaccination' | 'deworming' | 'insemination' | 'vet_check' | 'antibiotic_treatment';
  title: string;
  vaccineOrDrug?: string;
  veterinarianName?: string;
  scheduledDate: string;
  completedDate?: string;
  withholdingDays?: number;
  costDzd?: number;
  status: 'scheduled' | 'completed' | 'overdue';
  notes?: string;
  version?: number;
  createdAt: string;
}

export interface AgriIrrigationSchedule {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId?: string;
  parcelId: string;
  parcelName?: string;
  cropCycleId?: string;
  scheduleCode?: string;
  scheduledDate: string;
  pumpFlowM3h: number;
  durationHours: number;
  volumeM3: number;
  energyCostDzd?: number;
  waterSourceId?: string;
  status: 'planned' | 'completed' | 'blocked_quota';
  notes?: string;
  version?: number;
  createdAt: string;
}

export type AgriTradeGapMode =
  | 'dairy_cattle'
  | 'poultry'
  | 'sheep_goat'
  | 'beekeeping'
  | 'olive_pressing'
  | 'nursery'
  | 'packing_station';

export interface AgriTradeBatch {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId?: string;
  tradeMode: Exclude<AgriTradeGapMode, 'dairy_cattle'>;
  batchCode: string;
  title: string;
  facilityOrZone?: string;
  startDate: string;
  targetEndDate?: string;
  initialCount: number;
  currentCount: number;
  lossCount?: number;
  inputWeightOrFeedKg?: number;
  outputWeightOrUnits?: number;
  secondaryOutputKg?: number;
  qualityMetricNumeric?: number;
  unitPriceDzd?: number;
  durationDays?: number;
  status: 'active' | 'harvesting' | 'closed' | 'alert';
  notes?: string;
  version?: number;
  createdAt: string;
}

// ==========================================
// DUAL-ROLE (OWNER / STAFF) RBAC & WORKSPACE TYPES
// Categories: membership_session, appointment_service, pos_inventory, education_cohort
// ==========================================

export type StandardRole = 'owner' | 'staff';

export type MembershipRole = 'owner' | 'front_desk' | 'coach' | 'club_manager' | 'cashier_shop' | 'branch_manager' | 'hq_auditor' | 'staff';
export type AppointmentRole = 'owner' | 'stylist' | 'reception_caisse' | 'salon_manager' | 'branch_director' | 'stock_buyer' | 'staff';
export type PosRole = 'owner' | 'cashier' | 'waiter' | 'kitchen' | 'shift_supervisor' | 'stock_manager' | 'optician' | 'branch_manager' | 'central_buyer' | 'hq_controller' | 'staff';
export type EducationRole = 'owner' | 'instructor' | 'pedagogical_coordinator' | 'scolarite_caisse' | 'campus_director' | 'hq_registrar_finance' | 'staff';
export type FreelanceRole = 'owner' | 'subcontractor' | 'external_accountant' | 'lead_consultant';
export type TradingRole = 'gerant' | 'commercial' | 'magasinier' | 'directeur_commercial' | 'responsable_depot' | 'comptable_daf' | 'branch_depot_manager' | 'purchasing_import_director' | 'credit_controller';
export type MedicalRole = 'medecin_chef' | 'secretaire_medicale' | 'infirmier' | 'doctor' | 'cadre_sante' | 'caisse_facturation' | 'branch_medical_director';
export type RentalRole = 'owner' | 'booking_agent' | 'booking_manager' | 'logistics_tech' | 'caisse_compta' | 'branch_manager' | 'fleet_auditor';

export interface MemberCheckInLog {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  memberId: string;
  memberName: string;
  planId: string;
  planName: string;
  timestamp: string;
  accessStatus: 'Granted' | 'Warning_Expiring' | 'Denied_Expired' | 'Denied_Frozen';
  remainingSessionsBefore?: number;
  remainingSessionsAfter?: number;
  checkInMethod: 'barcode_scanner' | 'manual_click' | 'nfc_card';
  overrideByStaffId?: string;
  overrideReason?: string;
  version?: number;
}

export interface WalkInTicket {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  ticketNumber: string; // e.g. "WI-2026-0041"
  clientName: string;
  phone?: string;
  amountDzd: number;
  paymentMethod: 'cash' | 'baridimob' | 'cib';
  timbreFiscalDzd: number;
  issuedAt: string;
  status?: 'issued' | 'voided' | 'refunded';
  voidedAt?: string;
  refundedAt?: string;
  refundReason?: string;
  paymentId?: string;
  checkInId?: string;
  version?: number;
}

export type SalonChairStage = 'waiting' | 'in_progress' | 'completed' | 'paid';

export interface SalonChairStation {
  workstationId: string;
  workstationName: string;
  branchId?: string;
  currentStylistId?: string;
  currentStylistName?: string;
  currentAppointmentId?: string;
  currentSaleId?: string;
  partyId?: string;
  clientName?: string;
  clientPhone?: string;
  serviceId?: string;
  serviceName?: string;
  servicePriceDzd?: number;
  servicePriceCentimes?: number;
  stage: SalonChairStage;
  startTime?: string;
  elapsedMinutes?: number;
  version?: number;
}

export interface EduQuickAttendanceRecord {
  sessionId: string;
  cohortId: string;
  studentId: string;
  studentName: string;
  status: 'present' | 'absent' | 'late' | 'excused';
  markedAt: string;
  markedByStaffId: string;
  isLocked: boolean;
}

export interface PosCashSession {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId: string;
  staffId?: string;
  openedByStaffId?: string;
  openedByName: string;
  closedByStaffId?: string;
  closedByName?: string;
  openedAt: string;
  closedAt?: string;
  openingFloatCentimes: number;
  expectedCashCentimes: number;
  actualCashCentimes?: number;
  varianceCentimes: number;
  variancePinVerified?: boolean;
  varianceVerifiedByStaffId?: string;
  status: 'open' | 'closed';
  notes?: string;
  version?: number;
}

export interface PosCashMovement {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId: string;
  staffId?: string;
  sessionId?: string;
  reference: string;
  payee: string;
  category: 'Supplies' | 'Supplier' | 'Maintenance' | 'Transport' | 'StaffMeal' | 'FloatIn' | 'Other';
  paymentMethod: 'Cash' | 'Card' | 'BaridiMob';
  direction: 'in' | 'out';
  amountCentimes: number;
  paidBy: string;
  notes?: string;
  occurredAt: string;
  version?: number;
}

export interface PosZReport {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId: string;
  sessionId?: string;
  zNumber?: string | null;
  localCloseRef: string;
  status: 'finalized' | 'provisional_pending_sync' | 'drift_flagged';
  businessDate: string;
  closedByStaffId?: string;
  closedByName: string;
  openingFloatCentimes: number;
  cashSalesCentimes: number;
  cardSalesCentimes: number;
  baridimobSalesCentimes: number;
  refundsTotalCentimes: number;
  cashInCentimes: number;
  cashOutCentimes: number;
  expectedCashCentimes: number;
  actualCashCentimes: number;
  varianceCentimes: number;
  variancePinVerified: boolean;
  closedAt: string;
  finalizedAt?: string;
  driftDetected?: boolean;
  driftDetails?: string;
  reprintedCount: number;
  notes?: string;
  version?: number;
}

// ─────────────────────────────────────────────────────────────────────────────
// WORKFORCE ERP: ATTENDANCE, SALARY ADVANCES & STATUTORY PAYROLL
// ─────────────────────────────────────────────────────────────────────────────

export type StaffAttendanceDayStatus =
  | 'present'
  | 'late'
  | 'half_day'
  | 'absent_justified'
  | 'absent_unjustified'
  | 'vacation'
  | 'rest';

export interface StaffAttendanceLogRecord {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId: string;
  staffName: string;
  staffRole?: string;
  timestamp: string; // ISO datetime
  date: string; // YYYY-MM-DD
  type: 'in' | 'out';
  method: 'nfc' | 'qr' | 'pin' | 'kiosk' | 'manual';
  source?: 'nfc' | 'qr' | 'pin' | 'kiosk' | 'manual';
  enteredBy?: string;
  enteredByName?: string;
  terminalId?: string;
  notes?: string;
  dayStatus?: StaffAttendanceDayStatus;
  lateMinutes?: number;
  version?: number;
}

export interface StaffWeeklyAttendanceDay {
  date: string; // YYYY-MM-DD
  dayLabel: string; // Sam, Dim, Lun, Mar, Mer, Jeu, Ven
  status: StaffAttendanceDayStatus;
  hoursWorked: number;
  lateMinutes?: number;
  overtimeHours?: number;
}

export interface StaffWeeklyAttendance {
  staffId: string;
  staffName: string;
  role: string;
  weekStartDate: string; // YYYY-MM-DD (Saturday)
  days: Record<string, StaffWeeklyAttendanceDay>; // key is YYYY-MM-DD
  totalHoursWorked: number;
  totalLateMinutes: number;
  totalOvertimeHours: number;
  isValidatedByManager?: boolean;
}

export interface StaffSalaryAdvance {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId: string;
  staffName: string;
  amountDzd: number;
  dateIssued: string; // YYYY-MM-DD
  paymentMethod: 'cash' | 'ccp' | 'bank_transfer';
  reason?: string;
  voucherNumber: string;
  status: 'pending' | 'deducted' | 'waived';
  deductedInPeriod?: string; // e.g. "2026-11"
  version?: number;
}

export type PayrollRoundingMode = 'half_away_from_zero' | 'half_even' | 'floor' | 'ceil';

export interface StatutoryRateSnapshot {
  versionId: string;
  versionCode: string;
  effectiveFrom: string | null;
  verificationStatus: 'unverified' | 'verified' | 'superseded';
  cnasSalarialRate: number | null;
  cnasPatronalRate: number | null;
  irgBrackets: Array<{ min_dzd: number; max_dzd: number | null; rate: number }> | null;
  irgAbatementRate: number | null;
  irgAbatementMinDzd: number | null;
  irgAbatementMaxDzd: number | null;
  irgExemptionThresholdDzd: number | null;
  irgTransitionalMaxDzd: number | null;
  irgTransitionalConfig: Record<string, unknown> | null;
  snmgDzd: number | null;
  overtimeMultiplier50: number | null;
  overtimeMultiplier100: number | null;
  roundingMode?: PayrollRoundingMode | null;
  roundingModeVerified?: boolean;
  calculationVersion?: string;
}

export interface StaffPayrollSlipRecord {
  id: string;
  payrollRunId: string;
  staffId: string;
  matricule: string;
  staffFullName: string;
  role: string;
  periodMonth: number;
  periodYear: number;
  periodLabel: string;
  baseSalary: number;
  actualBaseSalary: number;
  workedDays: number;
  standardDays: number;
  coachingCommission?: number;
  primesCotisables: Array<{ label: string; amount: number }>;
  salaireBrutCotisable: number;
  cnasSalarial: number; // 9%
  cnasPatronal: number; // 26%
  salaireBrutImposable: number;
  irgTax: number;
  primesNonImposables: Array<{ label: string; amount: number }>;
  acomptesDeduits: number;
  advanceCarryover?: number;
  autresRetenues: number;
  netAPayer: number;
  paymentMethod: 'cash' | 'ccp' | 'bank_transfer';
  ccpNumber?: string;
  ccpKey?: string;
  bankRib?: string;
  nss?: string;
  isPaid: boolean;
  paidDate?: string;
  receiptNumber: string;
  isBlocked?: boolean;
  manualCalculationRequired?: boolean;
  holdReasons?: string[];
  calculationVersion?: string;
  roundingMode?: PayrollRoundingMode;
  missingStatutoryParams?: string[];
  rateSetId?: string | null;
  rateBasis?: 'legacy' | 'versioned';
  rateSnapshot?: StatutoryRateSnapshot | null;
  version?: number;
}

export interface StaffPayrollRunRecord {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  category?: string;
  periodMonth: number;
  periodYear: number;
  title: string;
  status: 'draft' | 'approved' | 'paid';
  runType?: 'regular' | 'adjustment';
  adjustmentSeq?: number;
  calculationVersion?: string;
  roundingMode?: PayrollRoundingMode;
  blockedSlipsCount?: number;
  rateSetId?: string | null;
  rateBasis?: 'legacy' | 'versioned';
  rateSnapshot?: StatutoryRateSnapshot | null;
  totalGrossCotisable: number;
  totalCnasSalarial: number;
  totalCnasPatronal: number;
  totalIrg: number;
  totalNet: number;
  slipsCount: number;
  createdAt: string;
  approvedAt?: string;
  approvedBy?: string | null;
  version?: number;
}

export type StaffPayrollRun = StaffPayrollRunRecord;

// ============================================================================
// PER-CATEGORY CONFIGURATION, FISCAL RULES, FORMULES & HOME SETUP ENGINE
// ============================================================================

export type ScreenAccessMode = 'full' | 'view_only' | 'none';

export type SettingsTabId =
  | 'profile'
  | 'preferences'
  | 'business_fiscal'
  | 'integrations'
  | 'messaging'
  | 'formules'
  | 'modules'
  | 'roles_access'
  | 'reminders'
  | 'security_rbac'
  | 'branches_devices'
  | 'license'
  | 'cloud_backup'
  | 'guide';

export type BusinessProfileType =
  | 'entreprise'
  | 'auto_entrepreneur'
  | 'profession_liberale'
  | 'exploitation_agricole';

export type BusinessTaxRegime = 'reel' | 'ifu' | 'exonere';

export type FiscalYearNaming = 'opening_year' | 'closing_year';

export type FiscalClosureMode = 'warn' | 'strict';

export interface FiscalCalendarConfig {
  fiscalStartMonth: number; // 1-12
  fiscalStartDay: number; // 1-31
  fiscalYearNaming: FiscalYearNaming;
  closureMode?: FiscalClosureMode;
  softClosedUntil?: string; // YYYY-MM-DD
  hardClosedUntil?: string; // YYYY-MM-DD
  hardClosedAt?: string;
  hardClosedByStaffId?: string;
  hardClosedByStaffName?: string;
  maxFutureDays?: number | null; // e.g., 365; null = unlimited
}

export type DocumentNumberingDomain =
  | 'sales'
  | 'purchases'
  | 'treasury'
  | 'stock'
  | 'expenses'
  | 'vertical';

export type DocumentResetCadence = 'annual' | 'fiscal_year' | 'monthly' | 'never';

export interface DocumentNumberingSeries {
  id: string;
  businessId: string;
  branchId?: string;
  docTypeKey: string;
  domain: DocumentNumberingDomain;
  categoryScope: BusinessCategory | 'all';
  labelEn: string;
  labelFr: string;
  labelAr: string;
  pattern: string; // e.g. "{prefix}-{year}-{number:5}"
  prefix: string;
  digits: number;
  nextNumber: number;
  resetCadence: DocumentResetCadence;
  lastPeriodKey?: string;
  usedCount: number;
  lastIssuedAt?: string;
  updatedAt: string;
}

export interface FiscalProfile {
  companyLegalName?: string;
  address?: string;
  phone?: string;
  email?: string;
  ribCcp?: string;
  profileType?: BusinessProfileType;
  taxRegime?: BusinessTaxRegime;
  nif?: string; // Numéro d'Identification Fiscale (15 digits)
  nis?: string; // Numéro d'Identification Statistique
  rc?: string; // Registre du Commerce
  ai?: string; // Article d'Imposition
  ifu?: string; // Impôt Forfaitaire Unique (Auto-entrepreneur / solo / TPE)
  capitalSocial?: string; // Capital Social (DZD)
  immatriculationNumber?: string; // N° d'immatriculation
  nin?: string; // Numéro d'Identification Nationale
  licenseNumber?: string; // CNOM / N° Ordre / Barreau / Carte Pro / CACOBATPH / ANRH
  licenseLabel?: string;
  legalForm?: 'SARL' | 'EURL' | 'SPA' | 'SNC' | 'AutoEntrepreneur' | 'Liberal' | 'PersonnePhysique';
  wilayaCode?: string;
  ccp?: string;
  rib?: string;
}

export interface OnboardingContext {
  primaryFrustration?:
    | 'manual_tracking'
    | 'lost_revenue'
    | 'staff_coordination'
    | 'compliance_invoicing'
    | 'scheduling'
    | 'inventory'
    | 'billing_creep'
    | 'postal_payments'
    | 'paper_records'
    | 'commercial_invoicing';
  selectedGoalId?: string;
  dailyWorkflow?: 'walkin_pos' | 'appointment_schedule' | 'membership_turnstile' | 'project_deliverables' | 'patient_queue' | 'wholesale_dispatch';
  teamScale?: 'solo' | 'small' | 'mid' | 'large';
  settlementStyle?: 'pos_cash' | 'b2b_tva' | 'ccp_postal' | 'recurring_retainer';
  selectedTradeId?: string;
  catalogSearchQuery?: string;
  recommendedCategory?: BusinessCategory;
  recommendationConfidence?: number;
  skippedDiscovery?: boolean;
  language?: SupportedLanguage;
  languageMode?: 'auto' | 'manual';
  themeMode?: AppThemeMode;
  palette?: AppPalette;
  referralSource?: string;
  wilayaCode?: string;
  capturedAt?: string;
}

export interface CategorySpecificSettings {
  // 1. membership_session
  passExpiryWarningDays?: number;
  maxFreezeDaysPerYear?: number;
  defaultDayPassDzd?: number;
  studioCapacity?: number;
  // 2. appointment_service
  defaultCommissionPercent?: number;
  defaultRetailCommissionPercent?: number;
  slotIntervalMinutes?: 15 | 30 | 45 | 60;
  cancellationWindowHours?: number;
  salonClosingTime?: string;
  hammamCabins?: string[];
  hammamAddons?: Array<{ name: string; priceDzd: number }>;
  // 3. pos_inventory
  openingCashFloatDzd?: number;
  lowStockThreshold?: number;
  defaultCarnetCreditLimitDzd?: number;
  allowNegativeStock?: boolean;
  // 4. project_milestone
  directionApprovalThresholdDzd?: number;
  targetMarginPercent?: number;
  requireBatBeforePrint?: boolean;
  // 5. rental_booking
  defaultSecurityDepositPercent?: number;
  turnoverBufferHours?: number;
  overtimeHourlyFeeDzd?: number;
  // 6. education_cohort
  registrationFeeDzd?: number;
  passingGradeOutOf20?: number;
  minAttendancePercentForCertificate?: number;
  // 7. freelance_solo
  defaultHourlyRate?: number;
  taxReservePercent?: number;
  annualTurnoverCeilingDzd?: number;
  invoicePaymentTermsDays?: number;
  eurToDzdRate?: number;
  usdToDzdRate?: number;
  // 8. trading_commercial
  defaultCreditLimitDzd?: number;
  defaultNetDays?: number;
  requireLegalIdsOnFacture?: boolean;
  // 9. medical_clinic
  cnasChifaEnabled?: boolean;
  ordonnancePaperSize?: 'A4' | 'A5';
  queueTicketPrefix?: string;
  // 10. auto_garage
  workshopHourlyRateDzd?: number;
  warrantyDays?: number;
  warrantyKm?: number;
  // 11. real_estate
  defaultAgencyManagementFeePercent?: number;
  defaultSaleCommissionPercent?: number;
  quittanceBillingDay?: number;
  // 12. manufacturing_production
  overheadPercent?: number;
  scrapTolerancePercent?: number;
  batchCodePrefix?: string;
  // 13. legal_accounting
  legalPracticeMode?: 'Avocat' | 'Notaire' | 'Comptable';
  cpcaAlertDays?: number;
  defaultRetainerPercent?: number;
  // 14. logistics_delivery
  codRemittanceFeePercent?: number;
  baseWeightThresholdKg?: number;
  parcelTrackingPrefix?: string;
  // 15. construction_contractor
  retenueGarantiePercent?: number;
  avanceForfaitairePercent?: number;
  defaultSituationsUnit?: 'm2' | 'm3' | 'ml' | 'forfait';
  // 16. agriculture_farming
  waterQuotaM3PerHa?: number;
  onilMilkPricePerLiterDzd?: number;
  onilSubsidyPerLiterDzd?: number;
  // Universal Client Card Branding Defaults (32-template Card Studio)
  cardBranding?: import('../lib/cards/types').TenantCardBrandingConfig;
  // Click-to-WhatsApp messaging preferences
  whatsappMessaging?: {
    quickPreviewPopover: boolean;
  };
  // Fine-grained action permissions per role (e.g. roleKey -> { email_send: true/false })
  __featureAccessByRole?: Record<string, Record<string, boolean>>;
  // Unified screen-only role access map: roleKey -> screenId -> 'full' | 'view_only' | 'none'
  __screenAccessByRole?: Record<string, Record<string, ScreenAccessMode>>;
  // True once an executive customizes or explicitly confirms the 'other' role in Settings -> Roles & Access
  __otherRoleConfigured?: boolean;
}

export interface HomeSetupState {
  dismissed?: boolean;
  dismissedAt?: string;
  completedStepIds?: string[];
}

export type TradeAvailabilityStatus = 'ready' | 'coming_soon';

export type TradeTerminologyKey =
  | 'members'
  | 'memberSingle'
  | 'registration'
  | 'plan'
  | 'shop'
  | 'scheduler'
  | 'facility';

export type TradeTerminologyOverride = Partial<Record<TradeTerminologyKey, string>>;

export type TradeTerminologyOverridesByLang = Partial<Record<SupportedLanguage, TradeTerminologyOverride>>;

export interface TradeDefaultServiceOrProduct {
  code: string;
  name: Record<SupportedLanguage, string>;
  description: Record<SupportedLanguage, string>;
  kind: 'formule' | 'product' | 'plan' | 'service';
  priceAmount: number;
  costAmount?: number;
  ratePercent?: number;
  durationValue?: number;
  durationUnit?: FormuleDurationUnit;
  skuPrefix?: string;
  stockQuantity?: number;
}

export interface TradeFieldSetConfig {
  requiredFields: string[];
  optionalFields: string[];
  hiddenFields: string[];
}

export interface TradeDocumentTemplateDefault {
  docTitle: Record<SupportedLanguage, string>;
  prefix: string;
  paperSize: 'A4' | 'A5' | '80mm';
  footerHint: Record<SupportedLanguage, string>;
}

export interface TradeChecklistItem {
  id: string;
  title: Record<SupportedLanguage, string>;
  description: Record<SupportedLanguage, string>;
  actionLabel: Record<SupportedLanguage, string>;
  targetTab: SettingsTabId;
}

export interface TradePreset {
  tradeId: string;
  category: BusinessCategory;
  availability: TradeAvailabilityStatus;
  comingSoonReason?: Record<SupportedLanguage, string>;
  pendingCapabilities?: string[];
  terminologyOverrides: Record<SupportedLanguage, TradeTerminologyOverride>;
  defaultServicesOrProducts: TradeDefaultServiceOrProduct[];
  enabledModules: string[];
  disabledModules: string[];
  fieldSets: TradeFieldSetConfig;
  defaultDocumentTemplates: TradeDocumentTemplateDefault;
  defaultFiscalSettings: {
    currency: CurrencyCode;
    defaultTvaRate: number;
    applyTimbreFiscal: boolean;
    categorySettingsPatch: Partial<CategorySpecificSettings>;
  };
  onboardingChecklist: TradeChecklistItem[];
}

export interface BusinessCategoryConfig {
  id: string;
  accountId?: string;
  businessId: string;
  branchId?: string;
  category: BusinessCategory;
  businessSize?: BusinessSize;
  tradePresetId?: string;
  enabledModules?: string[];
  disabledModules?: string[];
  terminologyOverrides?: TradeTerminologyOverridesByLang;
  activeFieldSets?: TradeFieldSetConfig;
  defaultDocumentTemplate?: TradeDocumentTemplateDefault;
  currency: CurrencyCode;
  defaultTvaRate: number; // 0, 9, or 19
  applyTimbreFiscal: boolean;
  fiscalProfile: FiscalProfile;
  onboardingContext: OnboardingContext;
  categorySettings: CategorySpecificSettings;
  setupState: HomeSetupState;
  accountingPeriodClosedMonths?: string[];
  fiscalCalendar?: FiscalCalendarConfig;
  numberingSeries?: DocumentNumberingSeries[];
  defaultTemplateIds?: Record<string, string>;
  currencyLocked?: boolean;
  invoiceFooter?: string;
  rewardsPolicy?: RewardsPolicyConfig;
  systemLanguage?: SupportedLanguage;
  defaultMotionTier?: AppMotionTier | null;
  negativeVariancePinThresholdCentimes?: number;
  version?: number;
  updatedAt?: string;
}

export type CategoryFormuleType =
  | 'membership_plan'
  | 'salon_service'
  | 'pos_combo'
  | 'agency_retainer'
  | 'venue_addon'
  | 'tuition_installment'
  | 'freelance_package'
  | 'wholesale_tier'
  | 'medical_act'
  | 'garage_pack'
  | 'realestate_commission'
  | 'mfg_preset'
  | 'legal_honoraire'
  | 'courier_tier'
  | 'btp_boq_rate'
  | 'agri_piecework';

export type FormuleDurationUnit = 'minutes' | 'hours' | 'days' | 'months' | 'sessions' | 'unit';

export interface CategoryFormule {
  id: string;
  accountId?: string;
  businessId: string;
  branchId?: string;
  category: BusinessCategory;
  formuleType: CategoryFormuleType;
  code?: string;
  name: string;
  description?: string;
  priceAmount: number;
  ratePercent: number;
  durationValue: number;
  durationUnit: FormuleDurationUnit;
  currency: CurrencyCode;
  taxRate: number;
  metadata?: Record<string, any>;
  isActive: boolean;
  sortOrder?: number;
  version?: number;
  createdAt?: string;
  updatedAt?: string;
}

export type PromotionDiscountType = 'percent' | 'fixed_amount' | 'bundle_pack';

export type PromotionAppliesTo = 'all' | 'specific_formules' | 'specific_items';

export type PromotionStatus = 'active' | 'scheduled' | 'expired' | 'paused' | 'exhausted';

export type PromotionSourceType =
  | 'pos_sale'
  | 'membership'
  | 'appointment'
  | 'rental_booking'
  | 'education_enrollment'
  | 'trading_doc'
  | 'garage_order';

export interface CategoryPromotion {
  id: string;
  accountId?: string;
  businessId: string;
  branchId?: string | null;
  category: BusinessCategory;
  code?: string;
  name: string;
  description?: string;
  discountType: PromotionDiscountType;
  discountValue: number;
  maxDiscountCapDzd?: number | null;
  minOrderAmountDzd: number;
  appliesTo: PromotionAppliesTo;
  targetIds: string[];
  validFrom?: string | null;
  validTo?: string | null;
  activeDaysOfWeek?: number[];
  happyHourStart?: string | null;
  happyHourEnd?: string | null;
  usageLimitTotal?: number | null;
  usageLimitPerCustomer?: number | null;
  usedCount: number;
  autoApply: boolean;
  stackable: boolean;
  taxDiscountMode: 'pre_tax_discount';
  currency: CurrencyCode;
  isActive: boolean;
  version?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface PromotionRedemption {
  id: string;
  accountId?: string;
  businessId: string;
  branchId?: string | null;
  promotionId: string;
  promotionCode?: string;
  promotionName?: string;
  partyId?: string | null;
  customerName?: string;
  sourceType: PromotionSourceType;
  sourceId: string;
  orderSubtotalHtDzd: number;
  discountAppliedDzd: number;
  tvaRate: number;
  tvaSavedDzd: number;
  netPayableTtcDzd: number;
  staffId?: string;
  redeemedAt: string;
}

export interface HomeDailyActivityItem {
  id: string;
  timestamp: string;
  displayTime: string;
  title: string;
  subtitle: string;
  actorOrClient: string;
  filterKey: string;
  filterLabel: string;
  statusLabel: string;
  tone: 'neutral' | 'emerald' | 'amber' | 'rose' | 'brand';
  amountText?: string;
  secondaryDetail?: string;
  locationOrRef?: string;
  targetScreen?: string;
  targetActionLabel?: string;
}

export interface HomeSetupStep {
  id: string;
  title: string;
  description: string;
  completed: boolean;
  targetTab: SettingsTabId;
  targetSection?: string;
  actionLabel: string;
  modalId?: string;
}

export interface HomeSetupProgress {
  completedCount: number;
  totalCount: number;
  percent: number;
  isComplete: boolean;
  isDismissed: boolean;
  steps: HomeSetupStep[];
}

// ============================================================
// PHASE 2 (6.1 & 6.2): UNIFIED INVOICING ENGINE & PAYMENTS LEDGER
// ============================================================

export type UnifiedDocType =
  | 'devis'
  | 'commande'
  | 'bl'
  | 'facture'
  | 'avoir'
  | 'retour'
  | 'receipt'
  | 'proforma';

export type UnifiedDocStatus =
  | 'Draft'
  | 'Issued'
  | 'PartiallyPaid'
  | 'Paid'
  | 'Delivered'
  | 'Voided'
  | 'Canceled';

export type UnifiedCurrency = 'DZD' | 'EUR' | 'USD';

export type TimbreCalculationBasis = 'commercial_cash' | 'art_317' | 'exempt';

export type UnifiedPaymentMethod =
  | 'cash'
  | 'ccp'
  | 'bank_transfer'
  | 'cib'
  | 'baridimob'
  | 'cheque'
  | 'traite'
  | 'member_balance'
  | 'credit';

export type ChequeInstrumentStatus = 'received' | 'deposited' | 'cleared' | 'bounced';

export interface UnifiedTvaBreakdownEntry {
  ratePercent: number;
  baseHtCentimes: number;
  tvaCentimes: number;
}

export interface UnifiedFiscalHeaderSnapshot {
  companyName: string;
  address?: string;
  phone?: string;
  email?: string;
  nif?: string;
  nis?: string;
  rc?: string;
  ai?: string;
  ifu?: string;
  capitalSocial?: string;
  immatriculationNumber?: string;
  nin?: string;
  licenseNumber?: string;
  taxRegime?: BusinessTaxRegime;
  profileType?: BusinessProfileType;
  ribCcp?: string;
  logoUrl?: string;
  footerNote?: string;
  templateLanguage?: 'fr' | 'ar' | 'en';
}

export interface UnifiedDocumentLine {
  id: string;
  productId?: string;
  description: string;
  isService: boolean;
  quantity: number;
  unit: string;
  unitPriceHt: number;
  tvaPercent: number;
  discountPercent?: number;
  totalHtCentimes: number;
  totalTvaCentimes: number;
  totalTtcCentimes: number;
}

export interface UnifiedDocument {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  sourceVertical: string;
  docType: UnifiedDocType;
  draftNumber: string;
  docNumber: string | null;
  fiscalYear: number;
  status: UnifiedDocStatus;
  partyId?: string;
  partyName: string;
  partyNif?: string;
  partyNis?: string;
  partyRc?: string;
  partyAi?: string;
  partyAddress?: string;
  partyPhone?: string;
  depotId?: string;
  depotName?: string;
  docDate: string;
  dueDate?: string;
  validityDays?: number;
  paymentMethod: UnifiedPaymentMethod | string;
  paymentTerms: string;
  currency: UnifiedCurrency;
  fxRate: number;
  fxRateDate: string;
  timbreBasis: TimbreCalculationBasis;
  rateSetId?: string | null;
  items: UnifiedDocumentLine[];
  tvaBreakdown: UnifiedTvaBreakdownEntry[];
  totalHtRawCentimes: number;
  generalDiscountPercent: number;
  totalHtFinalCentimes: number;
  totalTvaCentimes: number;
  timbreFiscalCentimes: number;
  totalTtcCentimes: number;
  guaranteeRetentionPercent: number;
  guaranteeRetentionCentimes: number;
  netToPayCentimes: number;
  paidCentimes: number;
  balanceDueCentimes: number;
  fiscalHeaderSnapshot: UnifiedFiscalHeaderSnapshot;
  totalsInWordsFr: string;
  totalsInWordsAr: string;
  includeStampSignature: boolean;
  notesTop?: string;
  notesBottom?: string;
  linkedDocId?: string;
  linkedDocNumber?: string;
  creditNoteForDocId?: string;
  sourceEntityType?: string;
  sourceEntityId?: string;
  issuedAt?: string;
  issuedByStaffId?: string;
  voidedAt?: string;
  voidedReason?: string;
  printedCount: number;
  version?: number;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export interface UnifiedPaymentAllocation {
  id: string;
  paymentId: string;
  documentId: string;
  documentNumber?: string;
  allocatedCentimes: number;
  createdAt: string;
}

export interface UnifiedPayment {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  sourceVertical: string;
  partyId?: string;
  partyName: string;
  paymentNumber: string;
  method: UnifiedPaymentMethod;
  direction: 'inflow' | 'outflow';
  amountCentimes: number;
  unallocatedCreditCentimes: number;
  currency: UnifiedCurrency;
  fxRate: number;
  paymentDate: string;
  recordedByStaffId?: string;
  cashSessionId?: string;
  idempotencyKey?: string;
  status: 'posted' | 'pending_clearance' | 'bounced' | 'reversed';
  instrumentStatus?: ChequeInstrumentStatus;
  instrumentNumber?: string;
  instrumentBank?: string;
  instrumentDueDate?: string;
  bouncedReason?: string;
  reversedPaymentId?: string;
  reversalReason?: string;
  notes?: string;
  allocations: UnifiedPaymentAllocation[];
  version?: number;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

// ==========================================
// PHASE 2 SECTION 6.3: SHARED ACCOUNTING LAYER (SCF LOI 07-11)
// ==========================================
export type ScfJournalCode = 'VE' | 'AC' | 'BQ' | 'CA' | 'PA' | 'ST' | 'OD';

export type ScfAccountClass = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export type ScfAccountType = 'asset' | 'liability' | 'equity' | 'expense' | 'revenue';

export type ScfPostingEventType =
  | 'sale_invoice'
  | 'pos_sale'
  | 'purchase_receipt'
  | 'payment'
  | 'instrument_clear'
  | 'instrument_bounce'
  | 'payroll_run'
  | 'stock_movement'
  | 'legal_scf'
  | 'reversal'
  | 'manual';

export interface ScfAccount {
  id: string;
  accountId: string;
  businessId: string;
  code: string;
  labelFr: string;
  labelAr: string;
  labelEn: string;
  scfClass: ScfAccountClass;
  normalBalance: 'debit' | 'credit';
  accountType: ScfAccountType;
  isReconcilable: boolean;
  isSystem: boolean;
  isActive: boolean;
  version?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface ScfAccountingPeriod {
  id: string;
  accountId: string;
  businessId: string;
  periodKey: string; // YYYY-MM
  fiscalYear: number;
  periodMonth: number;
  status: 'open' | 'closed';
  closedAt?: string;
  closedByStaffId?: string;
  reopenedAt?: string;
  reopenedByStaffId?: string;
  reopenReason?: string;
  version?: number;
  updatedAt?: string;
}

export interface ScfJournalLine {
  id: string;
  lineNo: number;
  accountCode: string;
  accountLabel: string;
  partyId?: string;
  partyName?: string;
  debitCentimes: number;
  creditCentimes: number;
  originalCurrency: UnifiedCurrency;
  originalAmountCentimes: number;
  fxRate: number;
  reconciled: boolean;
  reconciledAt?: string;
  reconciliationRef?: string;
  statementDate?: string;
}

export interface ScfJournalEntry {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  entryNumber: string;
  journalCode: ScfJournalCode;
  entryDate: string; // YYYY-MM-DD
  periodKey: string; // YYYY-MM
  fiscalYear: number;
  pieceRef: string;
  libelle: string;
  sourceVertical: string;
  sourceEventType: ScfPostingEventType;
  sourceDocId?: string;
  idempotencyKey?: string;
  currency: UnifiedCurrency;
  fxRate: number;
  totalDebitCentimes: number;
  totalCreditCentimes: number;
  lines: ScfJournalLine[];
  status: 'posted' | 'reversed';
  reversedEntryId?: string;
  reversalReason?: string;
  postedByStaffId?: string;
  postedAt: string;
  version?: number;
  createdAt: string;
  updatedAt: string;
}

export interface ScfPostingFailure {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  sourceVertical: string;
  sourceEventType: ScfPostingEventType;
  sourceDocId?: string;
  sourceRef: string;
  entryDate: string;
  payload: Record<string, any>;
  errorCode: string;
  errorMessage: string;
  status: 'pending' | 'resolved' | 'dismissed';
  attempts: number;
  lastAttemptAt: string;
  resolvedEntryId?: string;
  createdAt: string;
  updatedAt: string;
}

// ============================================================================
// PHASE 2 SECTION 6.4: UNIFIED CRM & COMMUNICATION (PARTY MASTER & 360)
// ============================================================================

export type CrmPartyKind = 'person' | 'company';

export type CrmLifecycleStage =
  | 'lead'
  | 'qualified'
  | 'customer'
  | 'vip'
  | 'at_risk'
  | 'churned';

export type CrmRfmTier = 'champion' | 'loyal' | 'promising' | 'at_risk' | 'dormant' | 'new';

export type CrmChannel = 'whatsapp' | 'email';

export type CrmTaskChannel = 'in_app' | 'whatsapp' | 'email' | 'call';

export type CrmTaskStatus = 'open' | 'done' | 'snoozed' | 'cancelled';

export type CrmCommunicationStatus = 'queued' | 'opened' | 'sent' | 'failed' | 'blocked_opt_out';

export type CrmCredentialType = 'qr' | 'barcode_128' | 'barcode_ean13' | 'nfc_uid';

export type CrmCredentialStatus = 'active' | 'revoked' | 'lost' | 'expired';

export type CrmRelationshipKind =
  | 'company_contact'
  | 'family_head'
  | 'dependent'
  | 'fleet_driver'
  | 'landlord_agent'
  | 'guarantor'
  | 'partner';

export type CrmLinkEntityType =
  | 'member'
  | 'lead'
  | 'b2b_client'
  | 'b2b_supplier'
  | 'patient'
  | 'renter'
  | 'student'
  | 'freelance_client'
  | 'appointment_client'
  | 'pos_customer'
  | 'pm_client'
  | 'legal_client'
  | 're_client'
  | 'owner'
  | 'merchant'
  | 'garage_client'
  | 'logistics_client'
  | 'mfg_client'
  | 'contractor_client'
  | 'agri_client';

export interface CrmParty {
  id: string;
  accountId: string;
  businessId: string;
  branchId?: string;
  partyKind: CrmPartyKind;
  displayName: string;
  phoneRaw?: string;
  phoneE164?: string;
  phoneWaDigits?: string;
  phoneLocal?: string;
  phoneValid: boolean;
  sharedPhoneGroup?: boolean;
  email?: string;
  nif?: string;
  rc?: string;
  nis?: string;
  ai?: string;
  address?: string;
  wilayaCode?: string;
  preferredLanguage: 'en' | 'fr' | 'ar';
  lifecycleStage?: CrmLifecycleStage;
  acquisitionSource?: string;
  lostReason?: string;
  walletBalanceCentimes?: number;
  loyaltyPoints?: number;
  rfmTier?: CrmRfmTier;
  cardToken?: string;
  referrerPartyId?: string;
  referralCode?: string;
  consentWhatsapp: boolean;
  consentEmail: boolean;
  optOutAll: boolean;
  optOutReason?: string;
  optOutAt?: string;
  mergedIntoPartyId?: string;
  mergedAt?: string;
  mergedByStaffId?: string;
  notes?: string;
  tags?: string[];
  version?: number;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export interface CrmCredential {
  id: string;
  accountId: string;
  businessId: string;
  branchId?: string;
  partyId?: string;
  sourceVertical: string;
  entityId: string;
  credentialType: CrmCredentialType;
  credentialValue: string;
  label?: string;
  status: CrmCredentialStatus;
  issuedAt: string;
  revokedAt?: string;
  revokeReason?: string;
  version?: number;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export interface CrmPartyRelationship {
  id: string;
  accountId: string;
  businessId: string;
  branchId?: string;
  parentPartyId: string;
  childPartyId: string;
  relationshipKind: CrmRelationshipKind;
  roleTitle?: string;
  notes?: string;
  version?: number;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export interface CrmWalletEntry {
  id: string;
  accountId: string;
  businessId: string;
  branchId?: string;
  partyId: string;
  entryType: 'credit_add' | 'credit_spend' | 'points_earn' | 'points_redeem' | 'refund_avoir';
  amountCentimes: number;
  pointsDelta: number;
  balanceAfterCentimes: number;
  pointsAfter: number;
  referenceDocId?: string;
  note?: string;
  createdByStaffId?: string;
  version?: number;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export interface ScanAuditEvent {
  id: string;
  accountId: string;
  businessId: string;
  branchId?: string;
  scanChannel: 'hid_wedge' | 'camera' | 'web_nfc' | 'manual';
  symbology: string;
  rawCode: string;
  resolvedEntityType?: string;
  resolvedEntityId?: string;
  resolvedLabel?: string;
  actionTaken?: string;
  scannedByStaffId?: string;
  deviceId?: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export interface VerticalClientRecord {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  fullName: string;
  clientRole: string;
  phone?: string;
  email?: string;
  wilayaCode?: string;
  address?: string;
  nif?: string;
  rc?: string;
  nis?: string;
  ai?: string;
  balanceCentimes: number;
  creditLimitCentimes?: number;
  loyaltyPoints?: number;
  lifecycleStage: CrmLifecycleStage;
  rfmTier: CrmRfmTier;
  crmPartyId?: string;
  cardToken?: string;
  barcodeValue?: string;
  nfcUid?: string;
  tags: string[];
  notes?: string;
  meta: Record<string, string | number | boolean | undefined>;
  version?: number;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export interface CrmPartyLink {
  id: string;
  accountId: string;
  businessId: string;
  branchId?: string;
  partyId: string;
  sourceVertical: string;
  entityType: CrmLinkEntityType;
  entityId: string;
  entityLabel?: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export interface CrmPartyNote {
  id: string;
  accountId: string;
  businessId: string;
  branchId?: string;
  partyId: string;
  sourceVertical?: string;
  authorStaffId?: string;
  authorName?: string;
  noteType: 'note' | 'call' | 'visit' | 'incident';
  body: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export interface CrmFollowUpTask {
  id: string;
  accountId: string;
  businessId: string;
  branchId?: string;
  partyId: string;
  assignedStaffId?: string;
  assignedStaffName?: string;
  title: string;
  description?: string;
  channel: CrmTaskChannel;
  dueAt: string;
  status: CrmTaskStatus;
  completedAt?: string;
  createdByStaffId?: string;
  version?: number;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export interface CrmMessageTemplate {
  id: string;
  accountId: string;
  businessId: string;
  branchId?: string;
  code: string;
  channel: CrmChannel;
  name: string;
  subjectFr?: string;
  subjectAr?: string;
  subjectEn?: string;
  bodyFr: string;
  bodyAr: string;
  bodyEn: string;
  variables: string[];
  isSystem?: boolean;
  isActive: boolean;
  version?: number;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export interface CrmCommunicationLog {
  id: string;
  accountId: string;
  businessId: string;
  branchId?: string;
  partyId: string;
  templateId?: string;
  channel: CrmChannel;
  recipientAddress: string;
  language: 'en' | 'fr' | 'ar';
  subject?: string;
  renderedBody: string;
  missingVariables: string[];
  status: CrmCommunicationStatus;
  providerName?: string;
  providerMessageId?: string;
  errorCode?: string;
  errorMessage?: string;
  attempts: number;
  lastAttemptAt: string;
  sentAt?: string;
  sentByStaffId?: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

// ============================================================================
// PHASE 2 SECTION 6.5: REMINDER & NOTIFICATION ENGINE
// ============================================================================

export type ReminderEventType =
  | 'membership_expiring'
  | 'invoice_overdue'
  | 'installment_due'
  | 'rent_due'
  | 'appointment_tomorrow'
  | 'low_stock'
  | 'expiry_date'
  | 'service_due'
  | 'dar_lockout'
  | 'cheque_due'
  | 'deadline_cpca'
  | 'contract_expiry'
  | 'vehicle_documents_expiry';

export type ReminderChannel = 'in_app' | 'whatsapp' | 'email';

export type ReminderDeliveryStatus =
  | 'scheduled'
  | 'sent'
  | 'deferred_quiet_hours'
  | 'blocked_opt_out'
  | 'failed'
  | 'skipped_duplicate';

export interface ReminderQuietHoursConfig {
  id: string;
  accountId: string;
  businessId: string;
  enabled: boolean;
  startTime: string; // HH:mm e.g. '21:00'
  endTime: string;   // HH:mm e.g. '08:00'
  timezone: string;  // e.g. 'Africa/Algiers'
  allowInAppDuringQuiet: boolean;
  version?: number;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export interface ReminderRule {
  id: string;
  accountId: string;
  businessId: string;
  branchId?: string;
  eventType: ReminderEventType;
  name: string;
  isEnabled: boolean;
  leadDays: number;
  graceDays?: number;
  odometerBufferKm?: number;
  channels: ReminderChannel[];
  templateId?: string;
  respectQuietHours: boolean;
  cooldownHours: number;
  version?: number;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export interface ReminderDeliveryLog {
  id: string;
  accountId: string;
  businessId: string;
  branchId?: string;
  ruleId?: string;
  eventType: ReminderEventType;
  entityType: string;
  entityId: string;
  entityLabel?: string;
  partyId?: string;
  channel: ReminderChannel;
  idempotencyKey: string;
  status: ReminderDeliveryStatus;
  scheduledFor?: string;
  deliveredAt?: string;
  title: string;
  message: string;
  crmCommLogId?: string;
  errorCode?: string;
  errorMessage?: string;
  attempts: number;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

// ============================================================================
// PHASE 2 SECTION 6.6: SHARED INVENTORY / WMS SERVICES
// ============================================================================

export type WmsNegativeStockPolicy = 'block' | 'warn' | 'allow';
export type WmsLotRecallStatus = 'active' | 'quarantined' | 'recalled' | 'expired';
export type WmsSerialStatus = 'in_stock' | 'reserved' | 'sold' | 'returned' | 'damaged' | 'recalled';
export type WmsCycleCountStatus = 'open' | 'counting' | 'posted' | 'cancelled';
export type WmsTransferStatus = 'draft' | 'in_transit' | 'received' | 'partial' | 'cancelled';
export type WmsLandedCostMethod = 'by_value' | 'by_quantity';
export type WmsConsignmentMovementType = 'issued' | 'returned' | 'lost_charged';

export interface WmsBin {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  warehouseId: string;
  code: string;
  name: string;
  zone?: string;
  aisle?: string;
  rack?: string;
  isDefault: boolean;
  capacityUnits?: number;
  notes?: string;
  version?: number;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export interface WmsStockLot {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  warehouseId?: string;
  binId?: string;
  productId: string;
  productName: string;
  sku?: string;
  lotNumber: string;
  manufactureDate?: string;
  expiryDate?: string;
  qtyOnHand: number;
  qtyReserved: number;
  unitCostCentimes: number;
  recallStatus: WmsLotRecallStatus;
  recallReason?: string;
  supplierName?: string;
  notes?: string;
  version?: number;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export interface WmsSerialNumber {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  warehouseId?: string;
  binId?: string;
  lotId?: string;
  productId: string;
  productName: string;
  serialNumber: string;
  status: WmsSerialStatus;
  sourceDocId?: string;
  saleId?: string;
  notes?: string;
  version?: number;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export interface WmsUnitConversion {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  productId?: string;
  productName?: string;
  fromUnit: string;
  toBaseUnit: string;
  conversionFactor: number;
  barcode?: string;
  isDefaultPurchase: boolean;
  isDefaultSale: boolean;
  version?: number;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export interface WmsReorderRule {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  warehouseId?: string;
  productId: string;
  productName: string;
  minQty: number;
  maxQty: number;
  reorderQty: number;
  preferredSupplierId?: string;
  preferredSupplierName?: string;
  leadTimeDays: number;
  isActive: boolean;
  version?: number;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export interface WmsCycleCountLine {
  id: string;
  cycleCountId: string;
  productId: string;
  productName: string;
  lotId?: string;
  lotNumber?: string;
  binId?: string;
  systemQty: number;
  activeSalesDeltaQty: number;
  countedQty: number;
  varianceQty: number;
  unitCostCentimes: number;
  varianceCentimes: number;
  reason?: string;
}

export interface WmsCycleCount {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  warehouseId?: string;
  countNumber: string;
  status: WmsCycleCountStatus;
  startedAt: string;
  postedAt?: string;
  countedByStaffId?: string;
  countedByName?: string;
  snapshotTakenAt: string;
  totalVarianceUnits: number;
  totalVarianceCentimes: number;
  lines: WmsCycleCountLine[];
  notes?: string;
  version?: number;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export interface WmsStockTransferItem {
  productId: string;
  productName: string;
  sku?: string;
  lotId?: string;
  lotNumber?: string;
  quantity: number;
  receivedQuantity?: number;
  unit?: string;
  unitCostCentimes?: number;
}

export interface WmsStockTransfer {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  toBranchId?: string;
  transferScope?: 'intra_branch' | 'inter_branch';
  transferNumber: string;
  fromWarehouseId?: string;
  fromWarehouseName?: string;
  toWarehouseId?: string;
  toWarehouseName?: string;
  status: WmsTransferStatus;
  dispatchedAt?: string;
  receivedAt?: string;
  carrierName?: string;
  items: WmsStockTransferItem[];
  notes?: string;
  version?: number;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export interface WmsLandedCostLine {
  productId: string;
  productName: string;
  lotId?: string;
  lotNumber?: string;
  quantity: number;
  baseUnitCostCentimes: number;
  allocatedExtraCentimes: number;
  newUnitCostCentimes: number;
}

export interface WmsLandedCostAllocation {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  purchaseDocId?: string;
  referenceNumber: string;
  allocationMethod: WmsLandedCostMethod;
  currency: string;
  fxRate: number;
  freightCentimes: number;
  customsCentimes: number;
  insuranceCentimes: number;
  otherCentimes: number;
  totalLandedCentimes: number;
  lines: WmsLandedCostLine[];
  status: 'draft' | 'applied';
  appliedAt?: string;
  notes?: string;
  version?: number;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export interface WmsConsignmentEntry {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  partyId?: string;
  partyName: string;
  packagingCode: string;
  packagingName: string;
  movementType: WmsConsignmentMovementType;
  quantity: number;
  unitDepositCentimes: number;
  totalDepositCentimes: number;
  referenceDoc?: string;
  movementDate: string;
  notes?: string;
  version?: number;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

// ============================================================================
// PHASE 2 SECTION 6.7: CSV / EXCEL IMPORT & ONBOARDING DATA TOOLS
// ============================================================================

export type ImportEntityType =
  | 'members'
  | 'clients'
  | 'patients'
  | 'products'
  | 'suppliers'
  | 'staff'
  | 'vehicles'
  | 'parcels'
  | 'properties'
  | 'students';

export type ImportEncoding = 'auto' | 'utf-8' | 'utf-16le' | 'windows-1256' | 'iso-8859-1';
export type ImportDelimiter = 'auto' | ',' | ';' | '\t';
export type ImportDuplicatePolicy = 'skip' | 'update' | 'merge';
export type ImportJobStatus =
  | 'previewed'
  | 'dry_run'
  | 'committing'
  | 'committed'
  | 'rolled_back'
  | 'partial_failed'
  | 'failed';

export interface ImportRowError {
  rowNumber: number; // 1-indexed data row (excluding header)
  column?: string;
  errorCode: string;
  messageEn: string;
  messageFr: string;
  messageAr: string;
  rawValue?: string;
}

export interface ImportColumnMapping {
  id: string;
  accountId: string;
  businessId: string;
  branchId?: string;
  entityType: ImportEntityType;
  templateName: string;
  encoding: ImportEncoding;
  delimiter: ImportDelimiter;
  duplicatePolicy: ImportDuplicatePolicy;
  columnMap: Record<string, string>; // sourceHeader -> targetFieldKey
  createdByStaffId?: string;
  version?: number;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export interface ImportJob {
  id: string;
  accountId: string;
  businessId: string;
  branchId?: string;
  entityType: ImportEntityType;
  mappingId?: string;
  fileName: string;
  encoding: ImportEncoding;
  delimiter: ImportDelimiter;
  duplicatePolicy: ImportDuplicatePolicy;
  status: ImportJobStatus;
  totalRows: number;
  validRows: number;
  insertedRows: number;
  updatedRows: number;
  mergedRows: number;
  skippedRows: number;
  errorRows: number;
  chunkSize: number;
  chunksTotal: number;
  chunksCommitted: number;
  errorSummary: ImportRowError[];
  createdRecordIds: string[];
  startedAt: string;
  completedAt?: string;
  createdByStaffId?: string;
  createdByName?: string;
  version?: number;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

// ============================================================================
// PHASE 2 SECTION 6.8: SECURITY POLICY & LAW 18-07 AID
// ============================================================================

export interface SecurityWorkspacePolicy {
  id: string;
  accountId: string;
  businessId: string;
  owner2faEnabled: boolean;
  owner2faConfigured?: boolean;
  owner2faSecretMasked?: string;
  owner2faVerifier?: string;
  owner2faRecoveryHashes: string[];
  owner2faRecoveryCount?: number;
  owner2faVerifiedAt?: string;
  sessionTimeoutMinutes: number;
  pinLockMaxAttempts: number;
  pinLockoutSeconds: number;
  requirePinOnIdle: boolean;
  logSensitiveReads: boolean;
  dataRetentionDays: number;
  law1807ReviewStatus: 'pending_counsel_review' | 'counsel_reviewed';
  counselReviewNotes?: string;
  updatedByStaffId?: string;
  version?: number;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export type DataConsentSubjectType =
  | 'member'
  | 'patient'
  | 'legal_client'
  | 'student'
  | 'customer'
  | 'staff'
  | 'party';

export type DataConsentStatus = 'granted' | 'withdrawn' | 'expired';

export interface DataProtectionConsent {
  id: string;
  accountId: string;
  businessId: string;
  branchId?: string;
  subjectType: DataConsentSubjectType;
  subjectId: string;
  subjectName: string;
  purpose: string;
  legalBasis: 'consent' | 'contract' | 'legal_obligation';
  status: DataConsentStatus;
  consentMethod: 'signed_paper' | 'digital_pin' | 'portal_checkbox';
  capturedByStaffId?: string;
  grantedAt: string;
  withdrawnAt?: string;
  notes?: string;
  version?: number;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export type DataSubjectRequestType = 'export' | 'erase' | 'rectify';
export type DataSubjectRequestStatus = 'requested' | 'exported' | 'erased' | 'rejected';

export interface DataSubjectRequest {
  id: string;
  accountId: string;
  businessId: string;
  branchId?: string;
  subjectType: DataConsentSubjectType;
  subjectId: string;
  subjectName: string;
  requestType: DataSubjectRequestType;
  status: DataSubjectRequestStatus;
  requestedByStaffId?: string;
  processedByStaffId?: string;
  exportSummary?: Record<string, any> | null;
  reason?: string;
  processedAt?: string;
  version?: number;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export interface SensitiveReadEvent {
  id: string;
  accountId: string;
  businessId: string;
  branchId?: string | null;
  actorStaffId?: string | null;
  targetTable: string;
  recordLabel: string;
  vertical: string;
  role: string;
  occurredAt: string;
}

export interface PinAttemptTracker {
  failedAttempts: number;
  firstFailedAtMs?: number;
  lockedUntilMs?: number;
}

export interface SessionLockState {
  isLocked: boolean;
  lockedReason?: 'idle_timeout' | 'manual_lock' | '2fa_required';
  lockedAt?: string;
  lastActivityAtMs: number;
}

// ============================================================================
// PHASE 2 SECTION 6.9: APPROVALS, ATTACHMENTS, CUSTOM FIELDS, API & WEBHOOKS
// ============================================================================

export type ApprovalActionScope =
  | 'discount'
  | 'refund'
  | 'expense'
  | 'payroll_release'
  | 'price_change'
  | 'reward_manual_grant';

export type ApprovalRequestStatus = 'pending' | 'approved' | 'rejected' | 'cancelled';

export interface PlatformApprovalRule {
  id: string;
  accountId: string;
  businessId: string;
  branchId?: string;
  actionScope: ApprovalActionScope;
  ruleName: string;
  thresholdCentimes: number;
  thresholdPercent?: number | null;
  approverRoles: string[];
  requireDualControl: boolean;
  isActive: boolean;
  updatedByStaffId?: string;
  version?: number;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export interface PlatformApprovalRequest {
  id: string;
  accountId: string;
  businessId: string;
  branchId?: string;
  ruleId?: string | null;
  actionScope: ApprovalActionScope;
  entityType: string;
  entityId: string;
  entityLabel: string;
  amountCentimes: number;
  percentDelta?: number | null;
  reason: string;
  status: ApprovalRequestStatus;
  requestedByStaffId?: string;
  requestedByName?: string;
  decidedByStaffId?: string;
  decidedByName?: string;
  decisionNote?: string;
  decidedAt?: string;
  version?: number;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export type VirusScanStatus = 'pending' | 'clean' | 'quarantined';

export interface PlatformAttachmentRecord {
  id: string;
  accountId: string;
  businessId: string;
  branchId?: string;
  entityType: string;
  entityId: string;
  entityLabel: string;
  bucket: string;
  storagePath: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  virusScanStatus: VirusScanStatus;
  signedUrlToken?: string;
  signedUrlExpiresAt?: string;
  retentionDays: number;
  legalHold: boolean;
  eSignatureDataUrl?: string;
  customMetadata?: Record<string, any>;
  uploadedByStaffId?: string;
  purgedAt?: string;
  version?: number;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export type PlatformCustomFieldType = 'text' | 'number' | 'date' | 'select' | 'boolean';

export interface PlatformCustomField {
  id: string;
  accountId: string;
  businessId: string;
  entityType: string;
  fieldKey: string;
  labelEn: string;
  labelFr: string;
  labelAr: string;
  fieldType: PlatformCustomFieldType;
  options: string[];
  isRequired: boolean;
  isActive: boolean;
  version?: number;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export type PrintTemplateDocType =
  | 'invoice'
  | 'quote'
  | 'receipt'
  | 'payslip'
  | 'credit_note'
  | 'report'
  | 'delivery_note'
  | 'return_note'
  | 'service_attestation'
  | 'purchase_order'
  | 'supplier_invoice'
  | 'supplier_return'
  | 'supplier_credit'
  | 'receipt_voucher'
  | 'expense'
  | 'vertical_doc';

export type PrintTemplatePaperFormat = 'a4' | 'a5' | '80mm' | 'label' | 'cr80';

export type PrintTemplateLegalIdKey =
  | 'rc'
  | 'nif'
  | 'nis'
  | 'ai'
  | 'ifu'
  | 'capital'
  | 'immatriculation'
  | 'nin'
  | 'license'
  | 'ccp'
  | 'rib';

export type PrintTemplateColumnKey =
  | 'code'
  | 'unit'
  | 'quantity'
  | 'unitPriceHt'
  | 'discount'
  | 'tva'
  | 'lineTotal';

export interface PlatformPrintTemplate {
  id: string;
  accountId: string;
  businessId: string;
  docType: PrintTemplateDocType;
  docTypeKey?: string;
  name?: string;
  categoryScope?: BusinessCategory | 'all';
  paperFormat?: PrintTemplatePaperFormat;
  isPlatformDefault?: boolean;
  isDefault?: boolean;
  headerNote?: string;
  footerNote?: string;
  accentColor: string;
  showQr: boolean;
  showStamp: boolean;
  showSignature: boolean;
  rtlMirrorLayout: boolean;
  showLogo?: boolean;
  showCompanyAddress?: boolean;
  showClientFiscalIds?: boolean;
  showTimbreFiscal?: boolean;
  showRetenueGarantie?: boolean;
  showAmountInWords?: boolean;
  respectIfuZeroTva?: boolean;
  visibleLegalIds?: PrintTemplateLegalIdKey[];
  visibleColumns?: PrintTemplateColumnKey[];
  watermarkText?: string;
  signatureLeftLabel?: string;
  signatureRightLabel?: string;
  version?: number;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export type PlatformApiScope =
  | 'invoices:read'
  | 'invoices:write'
  | 'payments:read'
  | 'crm:read'
  | 'crm:write'
  | 'wms:read'
  | 'bi:read'
  | 'approvals:read'
  | 'attachments:read';

export interface PlatformApiKey {
  id: string;
  accountId: string;
  businessId: string;
  branchId?: string;
  label: string;
  keyPrefix: string;
  keyHash: string;
  scopes: PlatformApiScope[];
  rateLimitPerMinute: number;
  status: 'active' | 'revoked';
  expiresAt?: string;
  lastUsedAt?: string;
  revokedAt?: string;
  createdByStaffId?: string;
  version?: number;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export type PlatformWebhookEventType =
  | 'invoice.issued'
  | 'payment.recorded'
  | 'approval.decided'
  | 'stock.low'
  | 'crm.party.merged'
  | 'attachment.uploaded'
  | 'dsr.processed';

export interface PlatformWebhook {
  id: string;
  accountId: string;
  businessId: string;
  branchId?: string;
  label: string;
  endpointUrl: string;
  subscribedEvents: PlatformWebhookEventType[];
  signingSecretMasked: string;
  signingSecretHash: string;
  status: 'active' | 'paused';
  maxRetries: number;
  version?: number;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export type WebhookDeliveryStatus = 'pending' | 'delivered' | 'retrying' | 'dead_letter';

export interface PlatformWebhookDelivery {
  id: string;
  accountId: string;
  businessId: string;
  branchId?: string;
  webhookId: string;
  eventType: PlatformWebhookEventType;
  idempotencyKey: string;
  payloadJson: Record<string, any>;
  signatureHeader: string;
  status: WebhookDeliveryStatus;
  attemptCount: number;
  httpStatus?: number | null;
  responseSnippet?: string;
  nextRetryAt?: string;
  deliveredAt?: string;
  version?: number;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

// ==========================================
// PHASE 2 SECTION 6.10: UNIFIED BI KPI REGISTRY & CROSS-VERTICAL REPORTS
// ==========================================

export type BiKpiCategory =
  | 'revenue'
  | 'collections'
  | 'receivables'
  | 'inventory'
  | 'workforce'
  | 'operations';

export type BiKpiUnitType = 'centimes' | 'count' | 'percent' | 'days';

export type BiDateRangePreset = 'today' | '7d' | '30d' | '90d' | 'ytd' | 'custom';

export type BiReportType =
  | 'executive_overview'
  | 'receivables_aging'
  | 'inventory_valuation'
  | 'workforce_payroll'
  | 'branch_comparison';

export interface BiKpiDefinition {
  id: string;
  accountId: string;
  businessId?: string;
  kpiCode: string;
  category: BiKpiCategory;
  labelEn: string;
  labelFr: string;
  labelAr: string;
  formulaSpec: string;
  unitType: BiKpiUnitType;
  sourceTables: string[];
  targetValue?: number | null;
  isActive: boolean;
  version?: number;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export interface BiKpiEvaluation {
  kpiCode: string;
  category: BiKpiCategory;
  labelEn: string;
  labelFr: string;
  labelAr: string;
  formulaSpec: string;
  unitType: BiKpiUnitType;
  sourceTables: string[];
  currentValue: number;
  previousValue: number;
  deltaValue: number;
  deltaPercent: number;
  targetValue?: number | null;
  trend: 'up' | 'down' | 'flat';
}

export type BiAgingBucketKey = 'current' | '1_30' | '31_60' | '61_90' | '90_plus';

export interface BiAgingBucketSummary {
  bucket: BiAgingBucketKey;
  docCount: number;
  amountCentimes: number;
  sharePercent: number;
}

export interface BiBranchComparisonRow {
  branchId: string;
  branchName: string;
  branchCode: string;
  revenueCentimes: number;
  collectionsCentimes: number;
  receivablesCentimes: number;
  expensesCentimes: number;
  collectionRatePercent: number;
  activeDocumentsCount: number;
}

export interface BiSavedReport {
  id: string;
  accountId: string;
  businessId: string;
  branchId?: string;
  title: string;
  reportType: BiReportType;
  kpiCodes: string[];
  dateRangePreset: BiDateRangePreset;
  comparePreviousPeriod: boolean;
  scheduleCron?: string;
  scheduleRecipients: string[];
  lastDispatchedAt?: string;
  createdByStaffId?: string;
  version?: number;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export interface BiReportSnapshot {
  id: string;
  accountId: string;
  businessId: string;
  branchId?: string;
  reportId?: string;
  title: string;
  periodStart: string;
  periodEnd: string;
  previousPeriodStart: string;
  previousPeriodEnd: string;
  metricsJson: Record<string, number>;
  branchBreakdownJson: BiBranchComparisonRow[];
  agingBucketsJson: BiAgingBucketSummary[];
  generatedByStaffId?: string;
  version?: number;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export interface MembershipFreezePolicy {
  maxFreezeDaysPerCycle: number;
  defaultFreezeFeeCentimes: number;
  activeCheckInWindowMinutes: number;
  autoExtendExpiryOnResume: boolean;
}

export interface GymMemberFreezeLog {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  memberId: string;
  memberName?: string;
  staffId?: string;
  action: 'freeze' | 'resume';
  daysFrozen: number;
  feeCentimes: number;
  extendedExpiryTo?: string;
  duringActiveCheckInWindow: boolean;
  overrideReason?: string;
  recordedAt: string;
  version?: number;
}

export interface GymTrainerCommission {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId: string;
  staffName?: string;
  memberId?: string;
  scheduleEventId?: string;
  sourceLabel: string;
  grossAmountCentimes: number;
  commissionRateBps: number;
  commissionCentimes: number;
  status: 'pending' | 'posted_to_payroll' | 'paid' | 'cancelled';
  payrollRunId?: string;
  earnedDate: string;
  version?: number;
}

export type PosSubRole = 'waiter' | 'cashier' | 'kitchen';
export type PosOrderChannel = 'counter' | 'dine_in' | 'takeaway' | 'delivery';

export interface ProductVariant {
  id: string;
  sku: string;
  barcode?: string;
  label: string; // e.g., "M / Black" or "42 / Blue"
  attributes?: Record<string, string>;
  priceDzd?: number;
  costDzd?: number;
  stockQuantity: number;
  isActive: boolean;
}

export interface ProductModifierOption {
  id: string;
  name: string;
  priceDeltaDzd: number;
}

export interface ProductModifierGroup {
  id: string;
  name: string;
  required?: boolean;
  multiSelect?: boolean;
  maxSelect?: number;
  options: ProductModifierOption[];
}

export interface ProductRecipeIngredient {
  ingredientProductId: string;
  ingredientName: string;
  quantityPerUnit: number;
  unit?: string;
}

export interface PosSelectedModifier {
  groupId: string;
  groupName: string;
  optionId: string;
  optionName: string;
  priceDeltaDzd: number;
}

export interface PosFloorTable {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId: string;
  tableCode: string;
  label: string;
  zone: string;
  seats: number;
  status: 'available' | 'occupied' | 'reserved' | 'cleaning';
  currentOrderId?: string;
  waiterStaffId?: string;
  waiterName?: string;
  notes?: string;
  version?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface PosKitchenOrderItem {
  lineKey: string;
  productId: string;
  productName: string;
  quantity: number;
  baseUnitPriceDzd: number;
  modifiersUnitDeltaDzd: number;
  unitPriceDzd: number;
  lineTotalDzd: number;
  variantId?: string;
  variantLabel?: string;
  modifiers?: PosSelectedModifier[];
  weightKg?: number;
  pluCode?: string;
  notes?: string;
}

export interface PosKitchenOrderDelta {
  lineKey: string;
  productId: string;
  productName: string;
  changeType: 'added' | 'removed' | 'increased' | 'decreased';
  previousQty: number;
  newQty: number;
  deltaQty: number;
  variantLabel?: string;
  modifiersSummary?: string;
}

export interface PosKitchenOrder {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId: string;
  orderNumber: string;
  orderChannel: PosOrderChannel;
  tableId?: string;
  tableLabel?: string;
  waiterStaffId?: string;
  waiterName?: string;
  customerId?: string;
  customerName?: string;
  customerPhone?: string;
  deliveryAddress?: string;
  deliveryCourier?: string;
  deliveryFeeCentimes: number;
  kdsStatus: 'draft' | 'sent' | 'preparing' | 'ready' | 'served' | 'settled' | 'voided';
  revision: number;
  currentItems: PosKitchenOrderItem[];
  sentSnapshotItems: PosKitchenOrderItem[];
  deltaItems: PosKitchenOrderDelta[];
  discountCentimes: number;
  tipCentimes: number;
  subtotalCentimes: number;
  totalCentimes: number;
  settledSaleId?: string;
  voidReason?: string;
  voidPinVerified?: boolean;
  voidedByStaffId?: string;
  voidedAt?: string;
  notes?: string;
  sentAt?: string;
  readyAt?: string;
  servedAt?: string;
  settledAt?: string;
  version?: number;
  createdAt: string;
  updatedAt?: string;
}

export interface PosCustomerCreditEntry {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId: string;
  customerId?: string;
  customerName: string;
  customerPhone?: string;
  entryType: 'charge' | 'repayment' | 'adjustment';
  amountCentimes: number;
  creditLimitCentimes: number;
  paymentMethod?: string;
  saleId?: string;
  unifiedPaymentId?: string;
  reference: string;
  notes?: string;
  recordedByStaffId?: string;
  recordedByName?: string;
  occurredAt: string;
  version?: number;
}

export interface PosOpticalPrescription {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId: string;
  customerId?: string;
  customerName: string;
  customerPhone?: string;
  prescriberName?: string;
  prescribedAt: string;
  odSphere?: number;
  odCylinder?: number;
  odAxis?: number;
  odAdd?: number;
  osSphere?: number;
  osCylinder?: number;
  osAxis?: number;
  osAdd?: number;
  pdMm?: number;
  lensType?: string;
  frameModel?: string;
  labStatus: 'measured' | 'ordered_lab' | 'edging' | 'ready' | 'delivered';
  saleId?: string;
  notes?: string;
  version?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface GarageTechCommission {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  technicianStaffId: string;
  technicianName: string;
  workOrderId?: string;
  orderNumber: string;
  periodMonth: string;
  laborBaseCentimes: number;
  commissionRateBps: number;
  commissionCentimes: number;
  commissionAmountDzd: number;
  status: 'pending' | 'posted_to_payroll' | 'cancelled';
  payrollRunId?: string;
  version?: number;
  createdAt: string;
  updatedAt: string;
}

// ============================================================================
// ATRIUM TASKS, ROUTINE CHECKLISTS, AUTOMATIONS, NOTIFICATIONS & PIN SESSION
// ============================================================================

export type TaskStatus =
  | 'todo'
  | 'in_progress'
  | 'blocked'
  | 'waiting_external'
  | 'in_review'
  | 'done'
  | 'cancelled';

export type TaskPriority = 'low' | 'normal' | 'high' | 'urgent';
export type TaskKind = 'follow_up' | 'routine_checklist';
export type WorkweekMode = 'sat_thu' | 'sun_thu' | 'seven_days';
export type ShiftAssignmentMode = 'direct' | 'on_shift_role' | 'team_pool';

export type TaskLinkType =
  | 'member'
  | 'invoice'
  | 'appointment'
  | 'work_order'
  | 'parcel'
  | 'patient_appointment'
  | 'decompte'
  | 'legal_matter'
  | 'harvest_batch'
  | 'rental_booking'
  | 'student_admission'
  | 'commercial_doc'
  | 're_mandate'
  | 'mfg_order'
  | 'project_deliverable'
  | 'pos_order'
  | 'site_submission';

export interface TaskChecklistItem {
  id: string;
  taskId: string;
  label: string;
  done: boolean;
  doneBy?: string | null;
  doneAt?: string | null;
  sortOrder: number;
}

export interface TaskComment {
  id: string;
  taskId: string;
  staffId?: string | null;
  staffName?: string;
  body: string;
  mentions: string[];
  attachments: string[];
  createdAt: string;
}

export interface TaskActivityEntry {
  id: string;
  taskId: string;
  actorStaffId?: string | null;
  actorName?: string;
  eventType: string;
  payload: Record<string, unknown>;
  createdAt: string;
}

export interface TaskAssignee {
  id: string;
  taskId: string;
  staffId: string;
  role: 'owner' | 'helper' | 'watcher';
  acceptedAt?: string | null;
}

export interface TeamRecord {
  id: string;
  accountId: string;
  businessId: string;
  branchId?: string | null;
  name: string;
  description?: string;
  category?: string;
  memberStaffIds: string[];
  leadStaffIds: string[];
  createdAt: string;
}

export interface TaskTypePreset {
  id: string;
  businessId?: string | null;
  context: BusinessCategory;
  key: string;
  kind: TaskKind;
  labelEn: string;
  labelFr: string;
  labelAr: string;
  defaultPriority: TaskPriority;
  workweekMode: WorkweekMode;
  defaultChecklist: Array<{ label: string }>;
  defaultDueHours: number;
  notifyLeadMinutes: number;
  isSystem: boolean;
}

export interface TaskRecurrenceRule {
  id: string;
  businessId: string;
  branchId?: string | null;
  rrule: string;
  tz: 'Africa/Algiers' | string;
  workweekMode: WorkweekMode;
  skipWeekends: boolean;
  skipHolidays: boolean;
  mode: 'fixed' | 'after_completion';
  nextRunAt: string;
  lastRunAt?: string | null;
  isActive: boolean;
}

export interface TaskRoutineTemplate {
  id: string;
  accountId: string;
  businessId: string;
  branchId?: string | null;
  context: BusinessCategory;
  title: string;
  description?: string;
  priority: TaskPriority;
  frequency: 'daily' | 'weekdays' | 'weekly';
  timeOfDay: string;
  workweekMode: WorkweekMode;
  skipWeekends: boolean;
  skipHolidays: boolean;
  steps: string[];
  assignedStaffIds: string[];
  shiftAssignmentMode: ShiftAssignmentMode;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AtriumTask {
  id: string;
  accountId: string;
  businessId: string;
  branchId?: string | null;
  context: BusinessCategory;
  taskTypeKey?: string;
  recurrenceId?: string | null;
  title: string;
  description?: string;
  kind: TaskKind;
  status: TaskStatus;
  blockedReason?: string;
  priority: TaskPriority;
  dueAt?: string | null;
  startAt?: string | null;
  remindAt?: string | null;
  completedAt?: string | null;
  archivedAt?: string | null;
  estimatedMinutes?: number;
  linkType?: TaskLinkType;
  linkId?: string;
  linkLabel?: string;
  dedupeKey?: string;
  resolutionSource?: string;
  assignedTeamId?: string | null;
  assignedRole?: string;
  shiftAssignmentMode: ShiftAssignmentMode;
  requiresApproval: boolean;
  approvedByStaffId?: string | null;
  approvedAt?: string | null;
  reassignmentRequired?: boolean;
  reassignmentReason?: string;
  evidenceUrls: string[];
  signatureData?: string;
  createdByStaffId?: string | null;
  actingStaffId?: string | null;
  completedByStaffId?: string | null;
  assignees: TaskAssignee[];
  checklist: TaskChecklistItem[];
  comments: TaskComment[];
  activity: TaskActivityEntry[];
  version: number;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;
}

export interface TaskSavedFilter {
  id: string;
  businessId: string;
  staffId?: string | null;
  name: string;
  filterSpec: {
    status?: TaskStatus[];
    priority?: TaskPriority[];
    kind?: TaskKind | 'all';
    assigneeId?: string;
    onlyOverdue?: boolean;
    onlyMyDay?: boolean;
  };
  isShared: boolean;
  createdAt: string;
}

export interface AutomationRule {
  id: string;
  accountId: string;
  businessId: string;
  branchId?: string | null;
  context: BusinessCategory;
  triggerEvent: string;
  name: string;
  isEnabled: boolean;
  dryRun: boolean;
  dailyCap: number;
  runsToday: number;
  lastResetDate: string;
  killSwitched: boolean;
  ruleConfig: {
    taskTypeKey?: string;
    priority: TaskPriority;
    dueOffsetHours: number;
    targetRole?: string;
    shiftMode: ShiftAssignmentMode;
  };
  updatedAt: string;
}

export interface AutomationRunLog {
  id: string;
  ruleId: string;
  mode: 'live' | 'dry_run' | 'blocked_cap' | 'blocked_killswitch';
  matchedCount: number;
  createdTaskCount: number;
  previewItems: Array<{ title: string; dedupeKey: string; linkType?: TaskLinkType; linkId?: string }>;
  createdAt: string;
}

export type NotificationKind =
  | 'task_assigned'
  | 'task_due_soon'
  | 'task_overdue'
  | 'task_comment_mention'
  | 'task_blocked_or_escalated'
  | 'routine_checklist_due'
  | 'site_new_submission'
  | 'site_new_order'
  | 'delivery_dead_letter_alert'
  | 'reward_expiry_notice';

export type NotificationPreset = 'recommended' | 'minimal' | 'custom';
export type NotificationChannel = 'in_app' | 'email' | 'web_push';

export interface NotificationPreferenceItem {
  id: string;
  businessId: string;
  staffId: string;
  kind: NotificationKind;
  inAppEnabled: boolean;
  emailEnabled: boolean;
  webPushEnabled: boolean;
  preset: NotificationPreset;
}

export interface NotificationDeliveryRecord {
  id: string;
  notificationId: string;
  channel: NotificationChannel;
  idempotencyKey: string;
  status: 'pending' | 'processing' | 'sent' | 'failed' | 'dead_lettered' | 'skipped_quiet_hours';
  attempts: number;
  lastError?: string | null;
  deadLetteredAt?: string | null;
  sentAt?: string | null;
}

export interface ActingStaffSession {
  token: string;
  staffId: string;
  staffName: string;
  role: string;
  roleRank: number;
  businessId: string;
  branchId?: string;
  issuedAt: number;
  expiresAt: number;
  lastActivityAt: number;
}

// ============================================================================
// CATEGORY-NATIVE BUSINESS WEBSITES & FATORA ORDERS INBOX
// ============================================================================

export type SiteLifecycleStatus = 'draft' | 'published' | 'disabled' | 'suspended';

export type WebsiteSubmissionStatus =
  | 'new'
  | 'confirmed'
  | 'preparing'
  | 'ready'
  | 'dispatched'
  | 'completed'
  | 'cancelled'
  | 'rejected'
  | 'converted';

export type WebsiteSubmissionKind =
  | 'order'
  | 'booking'
  | 'inquiry'
  | 'quote'
  | 'membership_lead'
  | 'callback';

export type PosTradeVariant = 'retail_shop' | 'restaurant_menu';

export type SiteSectionKind =
  | 'header'
  | 'hero'
  | 'schedule'
  | 'plans'
  | 'team'
  | 'stats'
  | 'testimonials'
  | 'faq'
  | 'price_list'
  | 'form'
  | 'gallery'
  | 'visit'
  | 'feature_cards'
  | 'listings'
  | 'steps'
  | 'milestones'
  | 'logo_strip'
  | 'availability_calendar'
  | 'tracker'
  | 'final_cta'
  | 'footer';

export type SiteBackgroundTreatment =
  | 'warm_paper'
  | 'crisp_white'
  | 'mineral_sand'
  | 'charcoal_night'
  | 'slate_technical'
  | 'radial_glow'
  | 'architectural_grid'
  | 'gradient_wash'
  | 'wireframe_qa';

export type SiteModuleBackgroundStyle =
  | 'inherit'
  | 'surface_light'
  | 'surface_alt'
  | 'surface_dark'
  | 'accent_tint'
  | 'hairline_card';

export type SiteModuleDensity = 'compact' | 'comfortable';

export interface SiteModuleConfig {
  id: string;
  kind: SiteSectionKind;
  enabled: boolean;
  locked?: boolean;
  order: number;
  variant?: string;
  density?: SiteModuleDensity;
  backgroundStyle?: SiteModuleBackgroundStyle;
  eyebrowFr?: string;
  eyebrowAr?: string;
  eyebrowEn?: string;
  headingFr?: string;
  headingAr?: string;
  headingEn?: string;
  subtitleFr?: string;
  subtitleAr?: string;
  subtitleEn?: string;
  ctaLabelFr?: string;
  ctaLabelAr?: string;
  ctaLabelEn?: string;
}

export interface SiteHeroIllustrationConfig {
  motif: 'm0' | 'm1' | 'm2' | 'm3' | 'm4' | 'm5';
  seed: number;
  hueShift: number;
  customSvgMarkup?: string;
}

export type WebsiteLanguage = 'fr' | 'ar' | 'en';

export interface SiteLocationRecord {
  id: string;
  branchId?: string;
  name?: string;
  labelFr?: string;
  labelAr?: string;
  labelEn?: string;
  address?: string;
  formattedAddress?: string;
  addressFr?: string;
  addressAr?: string;
  commune?: string;
  wilayaCode?: number;
  lat: number;
  lng: number;
  placeId?: string;
  phone?: string;
  isPrimary?: boolean;
  pinKind?: 'branch' | 'property' | 'neighborhood' | 'hub' | 'relay' | 'emergency';
}

export interface SiteTeamMemberRecord {
  id: string;
  staffId?: string;
  name: string;
  roleFr: string;
  roleAr?: string;
  roleEn?: string;
  avatarUrl?: string;
  photoUrl?: string;
  avatarPath?: string;
  isVisible?: boolean;
}

export interface SiteDraftContent {
  heroTitleFr: string;
  heroTitleAr: string;
  heroTitleEn?: string;
  heroSubtitleFr: string;
  heroSubtitleAr: string;
  heroSubtitleEn?: string;
  aboutFr: string;
  aboutAr: string;
  aboutEn?: string;
  ctaLabelFr: string;
  ctaLabelAr: string;
  ctaLabelEn?: string;
  accentHex: string;
  logoUrl?: string;
  coverUrl?: string;
  fontPreset: 'editorial' | 'clean' | 'classic';
  showPrices: boolean;
  allowWhatsappDirect: boolean;
  showHoursSection: boolean;
  showShowcaseSection: boolean;
  practitionerList?: Array<{ name: string; specialtyFr: string; specialtyAr: string; avatarUrl?: string; staffId?: string }>;
  // Modular Template & Visual Customization (persisted in draft_content JSONB)
  backgroundTreatment?: SiteBackgroundTreatment;
  heroVisualMode?: 'generated_svg' | 'custom_photo' | 'custom_svg';
  heroIllustrationConfig?: SiteHeroIllustrationConfig;
  heroPhotoPath?: string;
  heroFocalPoint?: { x: number; y: number };
  logoPath?: string;
  modules?: SiteModuleConfig[];
  locations?: SiteLocationRecord[];
  teamMembers?: SiteTeamMemberRecord[];
  showByAtriumBadge?: boolean;
  customSectionsData?: Record<string, unknown>;
}

export interface SiteCatalogItem {
  id: string;
  siteId: string;
  businessId: string;
  sourceTable: string;
  sourceId: string;
  itemKind:
    | 'product'
    | 'plan'
    | 'service'
    | 'room'
    | 'course'
    | 'property'
    | 'vehicle_service'
    | 'practice_area'
    | 'pack'
    | 'route';
  titleFr: string;
  titleAr: string;
  descFr?: string;
  descAr?: string;
  priceCentimes: number;
  priceOnRequest: boolean;
  currency: string;
  stockQty?: number | null;
  available: boolean;
  isVisible: boolean;
  photoUrl?: string;
  badgeFr?: string;
  badgeAr?: string;
  sortOrder: number;
  updatedAt: string;
  /** When false, last synced price & stock stay frozen while remaining visible and orderable. */
  syncEnabled?: boolean;
  /** Preserves user-chosen price-on-request override across ERP resyncs. */
  priceOnRequestManual?: boolean;
  /** Preserves custom Arabic title across ERP resyncs. */
  customTitleAr?: string;
  /** Preserves custom French title across ERP resyncs. */
  customTitleFr?: string;
  /** Snapshot captured at pause time so post-publish edits freeze accurately without reverting. */
  frozenPriceCentimes?: number;
  frozenStockQty?: number | null;
  frozenAvailable?: boolean;
  frozenPriceOnRequest?: boolean;
}

export interface SiteShowcaseItem {
  id: string;
  siteId: string;
  businessId: string;
  titleFr: string;
  titleAr: string;
  descFr?: string;
  descAr?: string;
  priceCentimes?: number | null;
  photoUrl: string;
  tag?: string;
  isVisible: boolean;
  sortOrder: number;
  createdAt: string;
}

export interface SiteSocialLinks {
  instagram?: string;
  tiktok?: string;
  facebook?: string;
  youtube?: string;
  x?: string;
  linkedin?: string;
  website?: string;
}

export interface SiteSyncConfig {
  /** Global toggle: push ERP price & catalog updates live to storefront and checkout. */
  autoSyncCatalog: boolean;
  /** Global toggle: push & display live stock quantities / out-of-stock status. */
  syncLiveStock: boolean;
}

export interface SiteSettingsRecord {
  siteId: string;
  businessId: string;
  languages: Array<'fr' | 'ar' | 'en'>;
  whatsapp?: string;
  phone?: string;
  email?: string;
  addressFr?: string;
  addressAr?: string;
  wilayaCode?: number;
  socialLinks?: SiteSocialLinks;
  syncConfig?: SiteSyncConfig;
  paymentOptions: {
    cod: boolean;
    pickupCash: boolean;
    ccpBaridimobInfo: boolean;
  };
  shippingOptions: {
    pickup: boolean;
    localDelivery: boolean;
    wilayaCourier: boolean;
  };
  wilayaDeliveryFees: Record<string, number>;
  hours: Record<string, { open: string; close: string; closed?: boolean }>;
  afterSubmitMessageFr: string;
  afterSubmitMessageAr: string;
  privacyNoticeFr?: string;
  privacyNoticeAr?: string;
}

export interface SiteVersionSnapshot {
  id: string;
  siteId: string;
  versionNumber: number;
  snapshot: {
    businessName: string;
    category: BusinessCategory;
    templateKey: string;
    tradeVariant?: string;
    defaultLang: 'fr' | 'ar' | 'en';
    content: SiteDraftContent;
    settings: SiteSettingsRecord;
    catalogItems?: SiteCatalogItem[];
    showcaseItems?: SiteShowcaseItem[];
  };
  publishedByStaffId?: string | null;
  publishedAt: string;
}

export interface BusinessSiteRecord {
  id: string;
  accountId: string;
  businessId: string;
  businessName?: string;
  branchId?: string | null;
  context: BusinessCategory;
  slug: string;
  slugHistory: string[];
  customDomain?: string | null;
  status: SiteLifecycleStatus;
  suspensionReason?: string | null;
  suspendedAt?: string | null;
  templateKey: string;
  tradeVariant?: PosTradeVariant | string | null;
  defaultLang: 'fr' | 'ar' | 'en';
  publishedVersionId?: string | null;
  publishedVersionNumber?: number;
  draftContent: SiteDraftContent;
  draftUpdatedAt: string;
  publishedAt?: string | null;
  planFlags?: { allowCustomDomain?: boolean; maxShowcaseItems?: number } & Record<string, unknown>;
  settings: SiteSettingsRecord;
  catalogItems: SiteCatalogItem[];
  showcaseItems: SiteShowcaseItem[];
  versions: SiteVersionSnapshot[];
  analytics: {
    views: number;
    shares: number;
    submissions: number;
    whatsappClicks: number;
    callClicks: number;
    utmSources: Record<string, number>;
  };
  createdAt?: string;
  updatedAt: string;
}

export interface SiteSubmissionLineItem {
  catalogItemId?: string;
  sourceTable?: string;
  sourceId?: string;
  title: string;
  quantity: number;
  unitPriceCentimes: number;
  lineTotalCentimes: number;
}

export interface SiteSubmissionRecord {
  id: string;
  accountId: string;
  businessId: string;
  branchId?: string | null;
  siteId: string;
  referenceCode: string;
  kind: WebsiteSubmissionKind;
  status: WebsiteSubmissionStatus;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  wilayaCode?: number;
  commune?: string;
  deliveryMode: 'pickup' | 'local_delivery' | 'wilaya_courier' | 'none';
  paymentMethod: 'cod' | 'pickup_cash' | 'ccp_baridimob_info' | 'quote_only';
  items: SiteSubmissionLineItem[];
  payload: Record<string, unknown>;
  computedSubtotalCentimes: number;
  deliveryFeeCentimes: number;
  computedTotalCentimes: number;
  priceRecheckedAt: string;
  stockDeductedAt?: string | null;
  convertedLinkType?: TaskLinkType;
  convertedLinkId?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export type WorkspaceMode = 'S' | 'B' | 'M' | 'G';

export type WorkspaceTabId =
  | 'overview'
  | 'branches'
  | 'customers'
  | 'sales'
  | 'finance'
  | 'stock'
  | 'staff'
  | 'tasks'
  | 'marketing'
  | 'goals'
  | 'alerts'
  | 'reports'
  | 'control';

export type WorkspaceCoreTabId =
  | 'overview'
  | 'branches'
  | 'finance'
  | 'operations'
  | 'strategy';

export type WorkspaceFinanceSubView = 'sales' | 'treasury' | 'reports';
export type WorkspaceOperationsSubView = 'customers' | 'stock' | 'team' | 'tasks' | 'marketing';
export type WorkspaceStrategySubView = 'goals' | 'alerts' | 'control';

export type ActiveScreen =
  | 'home'
  | 'dashboard'
  | 'kiosk'
  | 'analytics'
  | 'members'
  | 'clients'
  | 'staff'
  | 'registrations'
  | 'shop'
  | 'scheduler'
  | 'agenda'
  | 'finance'
  | 'history'
  | 'settings'
  | 'preferences'
  | 'qc'
  | 'orders'
  | 'attendance'
  // PM Direction Screens
  | 'pm_dir_dashboard'
  | 'pm_dir_new_project'
  | 'pm_dir_projects'
  | 'pm_dir_approvals'
  | 'pm_dir_reports'
  // PM Chef de Projet Screens
  | 'pm_cp_projects'
  | 'pm_cp_catalog'
  | 'pm_cp_orders'
  | 'pm_cp_files'
  | 'pm_cp_deliverables'
  | 'pm_cp_expenses'
  // PM Créa Screens
  | 'pm_crea_kanban'
  | 'pm_crea_production'
  | 'pm_crea_upload'
  | 'pm_crea_briefs'
  // PM Superviseur Screens
  | 'pm_sup_missions'
  | 'pm_sup_attendance'
  | 'pm_sup_staffing'
  | 'pm_sup_expenses'
  // PM RH Screens
  | 'pm_rh_talents'
  | 'pm_rh_dossier'
  | 'pm_rh_walkin'
  // PM Compta Screens
  | 'pm_compta_payroll'
  | 'pm_compta_ccp'
  | 'pm_compta_expenses'
  | 'pm_compta_receivables'
  | 'pm_compta_stock'
  // B2B Trading & Commercial Management (Category 8: trading_commercial)
  | 'trading_dashboard'
  | 'trading_sales'
  | 'trading_purchases'
  | 'trading_inventory'
  | 'trading_directory'
  | 'trading_catalog'
  | 'trading_finance'
  // Category 11: Real Estate & Property Management (Algeria)
  | 'realestate_mandates'
  // Phase 2 Section 6.10 Unified BI & Executive Multi-Branch Workspace
  | 'bi_reports'
  // Atrium Tasks & Team Work + Category-Native Business Websites
  | 'tasks'
  | 'website'
  // Dev-only Phase 1 Component Catalog
  | 'chart_catalog';

export interface PendingFacilitySwitchRequest {
  businessId: string;
  branchId?: string;
  screen?: ActiveScreen;
  contextTitle?: string;
  targetCurrency?: string;
  source?: 'workspace' | 'global';
}

export type WorkspaceAccountingBasis = 'accrual' | 'cash';

export interface RegionalBranchAssignment {
  id: string;
  accountId: string;
  staffId: string;
  businessId: string;
  branchId: string;
  role?: string;
  scopeLabel?: string;
  grantedByStaffId?: string;
  version?: number;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export interface TenantDeletionImpact {
  entityType: 'business' | 'branch';
  entityId: string;
  isOnlyActiveBusiness: boolean;
  isOnlyActiveBranch: boolean;
  isMainBranchWithSiblings: boolean;
  hasRecords: boolean;
  canHardDelete: boolean;
  canArchive: boolean;
  counts: {
    documents: number;
    payments: number;
    stockLots: number;
    staff: number;
    tasks: number;
    pendingApprovals: number;
    customers: number;
  };
}

export interface WorkspaceGoal {
  id: string;
  accountId: string;
  businessId?: string;
  branchId?: string;
  title: string;
  kpiCode?: string;
  targetValue: number;
  currentValue: number;
  unitType: BiKpiUnitType;
  periodLabel: string;
  ownerStaffId?: string;
  status: 'on_track' | 'at_risk' | 'behind' | 'completed';
  lastCheckinNote?: string;
  lastCheckinAt?: string;
  version?: number;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export interface WorkspaceAlert {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  ruleCode: string;
  severity: 'info' | 'warning' | 'critical';
  title: string;
  metricValue?: string;
  status: 'open' | 'snoozed' | 'resolved';
  ownerStaffId?: string;
  snoozedUntil?: string;
  resolutionNote?: string;
  linkedTaskId?: string;
  version?: number;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export interface WorkspaceBranchVisit {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  visitorStaffId?: string;
  visitorName: string;
  visitDate: string;
  auditScore?: number;
  summary: string;
  followUpAction?: string;
  version?: number;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export interface WorkspaceSopItem {
  id: string;
  accountId: string;
  businessId?: string;
  category?: BusinessCategory;
  title: string;
  versionTag: string;
  checklistCount: number;
  rolledOutBranchIds: string[];
  updatedAt: string;
}

export interface WorkspaceBranchSnapshot {
  branchId: string;
  businessId: string;
  category: BusinessCategory;
  dayDate: string;
  currency: string;
  revenueCentimes: number;
  collectionsCentimes: number;
  receivablesCentimes: number;
  expensesCentimes: number;
  stockValuationCentimes?: number;
  marginPct: number;
  activeCustomersCount: number;
  openTasksCount: number;
  lastSyncedAt: string;
}

export interface CustomerFeedback {
  id: string;
  accountId: string;
  businessId: string;
  branchId?: string;
  partyId?: string;
  customerName?: string;
  rating: number;
  npsScore?: number;
  comment?: string;
  channel?: string;
  createdAt: string;
  deletedAt?: string;
}

export interface TenantLifecycleModalState {
  isOpen: boolean;
  mode:
    | 'create_business'
    | 'edit_business'
    | 'create_branch'
    | 'edit_branch'
    | 'delete_or_archive'
    | 'restore_archived';
  businessId?: string;
  branchId?: string;
  entityType?: 'business' | 'branch';
}

// ============================================================================
// END-TO-END 16-CATEGORY REWARDS ENGINE TYPES
// ============================================================================

export type RewardWalletScope = 'branch' | 'business' | 'account_group';
export type RewardCrossBranchSettlement =
  | 'issuing_branch'
  | 'redeeming_branch'
  | 'inter_branch_clearing';
export type RewardQrVisibility = 'hidden' | 'points_stamps_only' | 'phone_last4_unlock';
export type RewardSharedPhonePolicy = 'per_person_wallet' | 'household_payer_link';
export type RewardMergeBalancePolicy = 'auto_sum_with_threshold' | 'always_require_pin';
export type RewardOfflineRedemptionMode = 'online_only' | 'single_branch_capped_wallet';
export type RewardCurrencyMode = 'points' | 'stamps' | 'credit_centimes';
export type RewardTaxDiscountMode = 'pre_tax_discount' | 'post_tax_tender';

export interface RewardsPolicyConfig {
  id?: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  isEnabled: boolean;
  walletScope: RewardWalletScope;
  crossBranchRedeem: boolean;
  crossBranchSettlement: RewardCrossBranchSettlement;
  qrPublicVisibility: RewardQrVisibility;
  sharedPhonePolicy: RewardSharedPhonePolicy;
  mergeBalancePolicy: RewardMergeBalancePolicy;
  offlineRedemptionMode: RewardOfflineRedemptionMode;
  offlineWalletCapCentimes: number;
  defaultCurrencyMode: RewardCurrencyMode;
  pointUnitValueCentimes: number;
  manualGrantPinRequired: boolean;
  manualGrantApprovalThresholdCentimes: number;
  staffDailyGrantCapCentimes: number;
  expiryNoticeDays: number;
  blockSilentExpiry: boolean;
  notificationChannels: {
    receipt: boolean;
    qr: boolean;
    whatsapp: boolean;
    email: boolean;
  };
  taxDiscountMode: RewardTaxDiscountMode;
  scfLiabilityAccount: string;
  scfExpenseAccount: string;
  scfBreakageAccount: string;
  excludeChifaThirdParty: boolean;
  excludeCarpaEscrow: boolean;
  excludeRentalDeposits: boolean;
  excludeCodPrincipal: boolean;
  regulatedVerticalUnlocked: boolean;
  regulatedUnlockAttestation?: string;
  regulatedUnlockedByStaffId?: string;
  regulatedUnlockedAt?: string;
  version?: number;
  updatedAt?: string;
}

export type RewardTriggerType =
  | 'sale_paid'
  | 'appointment_completed'
  | 'checkin_recorded'
  | 'class_attended'
  | 'membership_renewed'
  | 'invoice_paid_on_time'
  | 'milestone_approved'
  | 'rental_settled'
  | 'tuition_paid'
  | 'repair_order_settled'
  | 'lease_rent_paid'
  | 'shipment_settled_tier'
  | 'production_order_delivered'
  | 'btp_decompte_settled'
  | 'agri_wholesale_settled'
  | 'website_order_settled'
  | 'referral_converted'
  | 'birthday'
  | 'anniversary'
  | 'streak_reached'
  | 'review_submitted'
  | 'manual_staff_grant';

export type RewardGrantKind =
  | 'points'
  | 'stamps'
  | 'credit_centimes'
  | 'discount_percent'
  | 'discount_fixed_centimes'
  | 'free_item'
  | 'free_class'
  | 'extra_membership_days'
  | 'bonus_freeze_days'
  | 'physical_gift_stock'
  | 'tier_upgrade'
  | 'voucher';

export interface RewardRuleConditions {
  minAmountCentimes?: number;
  maxAmountCentimes?: number;
  requiredSegment?: 'all' | 'new' | 'returning' | 'vip';
  requiredTierId?: string;
  requiredFormuleIds?: string[];
  requiredProductIds?: string[];
  excludedItemIds?: string[];
  branchWhitelistIds?: string[];
  daysOfWeek?: number[]; // 0 (Sun) - 6 (Sat)
  happyHourStart?: string; // "HH:MM"
  happyHourEnd?: string;   // "HH:MM"
  minCountInPeriod?: number;
  periodDays?: number;
  streakTargetCount?: number;
}

export interface RewardGrantSpec {
  kind: RewardGrantKind;
  mode: 'fixed' | 'per_1000_dzd' | 'percent_of_spend';
  value: number; // integer units (points/stamps/days/percent) or centimes for fixed credit/discount
  unitValueCentimes: number; // liability per unit (or equal to credit centimes)
  targetItemId?: string;
  targetItemLabel?: string;
  targetTierId?: string;
  voucherExpiryDays?: number;
}

export interface RewardLimitsSpec {
  maxGrantsPerCustomerPeriod?: number;
  customerCapPeriodDays?: number;
  maxPointsOrCentimesPerCustomerPeriod?: number;
  expiryDays?: number;
  requireApprovalAboveCentimes?: number;
}

export interface RewardRuleSpec {
  conditions: RewardRuleConditions;
  grant: RewardGrantSpec;
  limits: RewardLimitsSpec;
}

export interface RewardProgram {
  id: string;
  accountId: string;
  businessId: string;
  branchId?: string;
  categoryContext: BusinessCategory;
  name: string;
  description?: string;
  audienceFilter: {
    rfmTiers?: CrmRfmTier[];
    tags?: string[];
  };
  scope: RewardWalletScope;
  crossBranchRedeem: boolean;
  budgetCapCentimes?: number;
  spentCentimes: number;
  autoPauseOnBudget: boolean;
  killSwitchActive: boolean;
  status: 'draft' | 'active' | 'paused' | 'archived';
  activeFrom?: string;
  activeTo?: string;
  version?: number;
  createdByStaffId?: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export interface RewardRule {
  id: string;
  accountId: string;
  businessId: string;
  branchId?: string;
  programId: string;
  linkedFormuleId?: string;
  recipeKey?: string;
  name: string;
  triggerType: RewardTriggerType;
  ruleVersion: number;
  ruleSpec: RewardRuleSpec;
  limitsSpec: RewardLimitsSpec;
  stackingMode: 'stack' | 'highest_only' | 'exclusive';
  priority: number;
  isActive: boolean;
  version?: number;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export interface RewardTier {
  id: string;
  accountId: string;
  businessId: string;
  branchId?: string;
  programId?: string;
  name: string;
  rankOrder: number;
  minLifetimeSpendCentimes: number;
  minVisits: number;
  pointsMultiplier: number;
  perks: {
    discountPercent?: number;
    priorityBooking?: boolean;
    freeFreezeDays?: number;
  };
  isActive: boolean;
  version?: number;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export interface RewardEventItemSnapshot {
  itemId?: string;
  name: string;
  quantity: number;
  amountCentimes: number;
  formuleId?: string;
  category?: string;
}

export interface RewardEventRecord {
  id: string;
  accountId: string;
  businessId: string;
  branchId?: string;
  idempotencyKey: string;
  eventType: RewardTriggerType;
  sourceVertical: BusinessCategory | 'website' | 'unified_invoicing';
  partyId?: string;
  sourceRecordType?: string;
  sourceRecordId?: string;
  amountCentimes: number;
  excludedCentimes: number;
  items: RewardEventItemSnapshot[];
  staffId?: string;
  occurredAt: string;
  status: 'queued' | 'processed' | 'reversed' | 'ignored' | 'failed';
  matchedRuleIds: string[];
  payload: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export interface RewardWallet {
  id: string;
  accountId: string;
  businessId: string;
  branchId?: string;
  partyId: string;
  scopeKey: string;
  prepaidAvoirCentimes: number;
  rewardCreditCentimes: number;
  pointsBalance: number;
  stampsByProgram: Record<string, number>;
  reservedAvoirCentimes: number;
  reservedCreditCentimes: number;
  reservedPoints: number;
  lifetimeEarnedPoints: number;
  lifetimeRedeemedCentimes: number;
  currentTierId?: string;
  version?: number;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export type RewardLedgerEntryType =
  | 'earn'
  | 'redeem'
  | 'reserve'
  | 'release'
  | 'reverse'
  | 'expire'
  | 'manual_grant'
  | 'avoir_deposit'
  | 'avoir_spend'
  | 'merge_transfer'
  | 'migration_opening';

export type RewardLedgerCurrencyKind =
  | 'points'
  | 'stamps'
  | 'reward_credit'
  | 'prepaid_avoir'
  | 'days'
  | 'gift';

export interface RewardLedgerEntry {
  id: string;
  accountId: string;
  businessId: string;
  branchId?: string;
  issuingBranchId?: string;
  redeemingBranchId?: string;
  walletId: string;
  partyId: string;
  programId?: string;
  ruleId?: string;
  ruleVersion?: number;
  eventId?: string;
  redemptionId?: string;
  approvalRequestId?: string;
  entryType: RewardLedgerEntryType;
  currencyKind: RewardLedgerCurrencyKind;
  units: number;
  remainingUnits: number;
  centimesDelta: number;
  unitValueCentimes: number;
  balanceAfterUnits: number;
  balanceAfterCentimes: number;
  idempotencyKey?: string;
  expiresAt?: string;
  notificationSentAt?: string;
  reasonCode?: string;
  note?: string;
  staffId?: string;
  createdAt: string;
}

export interface RewardVoucher {
  id: string;
  accountId: string;
  businessId: string;
  branchId?: string;
  partyId?: string;
  programId?: string;
  ruleId?: string;
  codeDisplay: string;
  codeHash: string;
  rewardKind:
    | 'discount_percent'
    | 'discount_fixed_centimes'
    | 'free_item'
    | 'free_class'
    | 'credit_centimes'
    | 'extra_days';
  rewardValue: number;
  targetItemId?: string;
  maxUses: number;
  usedCount: number;
  status: 'active' | 'reserved' | 'redeemed' | 'expired' | 'revoked';
  issuedAt: string;
  expiresAt?: string;
  redeemedAt?: string;
  redeemedBranchId?: string;
  version?: number;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export interface RewardRedemption {
  id: string;
  accountId: string;
  businessId: string;
  branchId?: string;
  issuingBranchId?: string;
  redeemingBranchId?: string;
  walletId: string;
  partyId: string;
  voucherId?: string;
  idempotencyKey: string;
  sourceDocType: string;
  sourceDocId: string;
  avoirCentimes: number;
  creditCentimes: number;
  pointsSpent: number;
  stampsSpent: number;
  discountCentimes: number;
  status: 'reserved' | 'committed' | 'released' | 'reversed';
  reservedUntil?: string;
  committedAt?: string;
  reversedAt?: string;
  reversalReason?: string;
  staffId?: string;
  version?: number;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export interface RewardReferral {
  id: string;
  accountId: string;
  businessId: string;
  branchId?: string;
  programId?: string;
  referrerPartyId: string;
  refereePartyId: string;
  referralCode?: string;
  qualifyingEventId?: string;
  rewardedLedgerEntryId?: string;
  status: 'pending' | 'qualified' | 'rewarded' | 'reversed' | 'rejected';
  qualifiedAt?: string;
  reversedAt?: string;
  version?: number;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export interface RewardReplaySimulationResult {
  windowDays: number;
  evaluatedEventsCount: number;
  matchedEventsCount: number;
  uniqueCustomersRewarded: number;
  projectedPoints: number;
  projectedStamps: number;
  projectedCreditCentimes: number;
  projectedLiabilityCentimes: number;
  budgetCapCentimes?: number;
  wouldExceedBudget: boolean;
}

