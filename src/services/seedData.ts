import {
  Account,
  Appointment,
  Business,
  Branch,
  Device,
  Member,
  MembershipPlan,
  Product,
  RegistrationLead,
  Sale,
  ScheduleEvent,
  ServiceItem,
  StaffMember,
  SubscriptionPlan,
  FreelanceClient,
  FreelanceProject,
  TimeLogEntry,
  FreelanceInvoice,
  FreelanceProposal,
  FreelanceExpense,
  ActiveTimerState,
  FreelanceAutoEntrepreneurConfig,
  FreelanceContractTemplate,
  FreelanceClientContract,
  FreelanceTranslationEntry,
  FreelancePhotoShoot,
  ParkedOrder,
  StockMovement,
  ReceiptConfig,
  RentableUnit,
  RentalBooking,
  RentalRenter,
  SecurityDepositRecord,
  EduCourse,
  EduClassroom,
  EduCohort,
  EduStudent,
  EduEnrollment,
  EduSession,
  EduAttendance,
  EduGrade,
  EduCertificate,
  EduAdmissionLead,
  EduParentCommunication,
  EduVacataireLog,
  EduDrivingLog,
  EduK12Service,
  SalonWorkstation,
  StylistPayout,
  B2bClient,
  B2bSupplier,
  WarehouseDepot,
  CommercialDocument,
  PurchaseDocument,
  StockMovementVoucher,
  TradingPriceList,
  TradingDeliveryRound,
  TradingRepCommission,
  StaffAttendanceLogRecord,
  StaffSalaryAdvance,
  StaffPayrollSlipRecord,
  StaffPayrollRunRecord,
} from '../types/index';

import {
  INITIAL_PM_CLIENTS,
  INITIAL_PM_PROJECTS,
  INITIAL_PM_MILESTONES,
  INITIAL_PM_COLLATERAL_CATALOG,
  INITIAL_PM_PRINT_ORDERS,
  INITIAL_PM_BAT_DELIVERABLES,
  INITIAL_PM_TALENTS,
  INITIAL_PM_MISSIONS,
  INITIAL_PM_ATTENDANCES,
  INITIAL_PM_EXPENSES,
  INITIAL_PM_PAYROLL_BATCHES,
  INITIAL_PM_CCP_SLIPS,
  INITIAL_PM_EQUIPMENT_STOCK,
  INITIAL_PM_TIMESHEETS,
  INITIAL_PM_CLIENT_PORTAL_REVIEWS,
  INITIAL_PM_STAFF,
  INITIAL_PM_UNIFIED_DOCUMENTS,
  INITIAL_PM_UNIFIED_PAYMENTS,
} from './pmSeedData';

export const DEMO_SEED_ACCOUNT_ID = '';
export const DEMO_SEED_OWNER_STAFF_ID = '';
export const DEMO_SEED_STAFF_ID = '';

export const INITIAL_PLANS: SubscriptionPlan[] = [
  {
    id: 'plan_free_web',
    name: 'Free Web',
    tierRank: 0,
    maxBusinesses: 1,
    maxBranches: 1,
    maxDevices: 1,
    maxStaff: 3,
    crossBranchReports: false,
    sharedMembers: false,
    branchWebsiteIncluded: false,
    customWebsiteIncluded: false,
    isFreeTier: true,
    trialDays: 14,
    priceLabel: '14-Day Free Trial',
  },
  {
    id: 'plan_essential',
    name: 'Essential',
    tierRank: 1,
    maxBusinesses: 1,
    maxBranches: 1,
    maxDevices: 2,
    maxStaff: 3,
    crossBranchReports: false,
    sharedMembers: false,
    branchWebsiteIncluded: true,
    customWebsiteIncluded: false,
    isFreeTier: false,
    trialDays: 0,
    priceLabel: '4,900 DZD/mo',
  },
  {
    id: 'plan_growth',
    name: 'Growth',
    tierRank: 2,
    maxBusinesses: 1,
    maxBranches: 3,
    maxDevices: 5,
    maxStaff: 8,
    crossBranchReports: true,
    sharedMembers: false,
    branchWebsiteIncluded: true,
    customWebsiteIncluded: false,
    isFreeTier: false,
    trialDays: 0,
    priceLabel: '9,900 DZD/mo',
  },
  {
    id: 'plan_business',
    name: 'Business',
    tierRank: 3,
    maxBusinesses: 3,
    maxBranches: 10,
    maxDevices: 12,
    maxStaff: 20,
    crossBranchReports: true,
    sharedMembers: true,
    branchWebsiteIncluded: true,
    customWebsiteIncluded: false,
    isFreeTier: false,
    trialDays: 0,
    priceLabel: '19,900 DZD/mo',
  },
  {
    id: 'plan_scale',
    name: 'Scale',
    tierRank: 4,
    maxBusinesses: 10,
    maxBranches: 30,
    maxDevices: 35,
    maxStaff: 50,
    crossBranchReports: true,
    sharedMembers: true,
    branchWebsiteIncluded: true,
    customWebsiteIncluded: true,
    isFreeTier: false,
    trialDays: 0,
    priceLabel: '39,900 DZD/mo',
  },
];

export const INITIAL_ACCOUNT: Account = {
  id: '',
  fullName: '',
  email: '',
  phone: '',
  isActive: false,
  createdAt: '',
};

export const INITIAL_BUSINESSES: Business[] = [];
export const INITIAL_BRANCHES: Branch[] = [];
export const INITIAL_DEVICES: Device[] = [];
export const INITIAL_PLANS_BY_BRANCH: Record<string, MembershipPlan[]> = {};
export const INITIAL_MEMBERS: Member[] = [];
export const INITIAL_LEADS: RegistrationLead[] = [];
export const INITIAL_STAFF: StaffMember[] = [];
export const INITIAL_PRODUCTS: Product[] = [];
export const INITIAL_SCHEDULE: ScheduleEvent[] = [];
export const INITIAL_SALES: Sale[] = [];
export const INITIAL_PARKED_ORDERS: ParkedOrder[] = [];
export const INITIAL_STOCK_MOVEMENTS: StockMovement[] = [];

export const DEFAULT_RECEIPT_CONFIG: ReceiptConfig = {
  headerTitle: '',
  subHeader: '',
  address: '',
  phone: '',
  taxId: '',
  footerMessage: '',
  showTaxBreakdown: true,
  showCashier: true,
  showBarcode: true,
};

export const INITIAL_SALON_SERVICES: ServiceItem[] = [];
export const INITIAL_SALON_WORKSTATIONS: SalonWorkstation[] = [];
export const INITIAL_STYLIST_PAYOUTS: StylistPayout[] = [];
export const INITIAL_SALON_CLIENTS: Member[] = [];
export const INITIAL_APPOINTMENTS: Appointment[] = [];

export const INITIAL_FREELANCE_CLIENTS: FreelanceClient[] = [];
export const INITIAL_FREELANCE_PROJECTS: FreelanceProject[] = [];
export const INITIAL_TIME_LOGS: TimeLogEntry[] = [];
export const INITIAL_FREELANCE_INVOICES: FreelanceInvoice[] = [];
export const INITIAL_FREELANCE_PROPOSALS: FreelanceProposal[] = [];
export const INITIAL_FREELANCE_EXPENSES: FreelanceExpense[] = [];
export const INITIAL_FREELANCE_AE_CONFIGS: FreelanceAutoEntrepreneurConfig[] = [];
export const INITIAL_FREELANCE_CONTRACT_TEMPLATES: FreelanceContractTemplate[] = [];
export const INITIAL_FREELANCE_CLIENT_CONTRACTS: FreelanceClientContract[] = [];
export const INITIAL_FREELANCE_TRANSLATION_REGISTERS: FreelanceTranslationEntry[] = [];
export const INITIAL_FREELANCE_PHOTO_SHOOTS: FreelancePhotoShoot[] = [];
export const INITIAL_ACTIVE_TIMER: ActiveTimerState = {
  isRunning: false,
  isPaused: false,
  clientId: '',
  clientName: '',
  projectId: '',
  projectTitle: '',
  deliverableId: undefined,
  deliverableTitle: undefined,
  taskDescription: '',
  elapsedSeconds: 0,
  accumulatedSeconds: 0,
  isBillable: true,
  isPomodoro: false,
  pomodoroRemainingSeconds: 1500,
  pomodoroMode: 'work',
  startedAt: null,
  lastHeartbeatAt: null,
  sourceDeviceId: null,
};

export const getVenueDateStr = (dayOffset: number, timeStr = '10:00:00Z'): string => {
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  const dateStr = d.toISOString().split('T')[0];
  return `${dateStr}T${timeStr}`;
};

export const INITIAL_RENTABLE_UNITS: RentableUnit[] = [];
export const INITIAL_RENTAL_RENTERS: RentalRenter[] = [];
export const createInitialRentalBookings = (): RentalBooking[] => [];
export const INITIAL_RENTAL_BOOKINGS: RentalBooking[] = [];
export const createInitialSecurityDeposits = (): SecurityDepositRecord[] => [];
export const INITIAL_SECURITY_DEPOSITS: SecurityDepositRecord[] = [];

export const INITIAL_EDU_COURSES: EduCourse[] = [];
export const INITIAL_EDU_CLASSROOMS: EduClassroom[] = [];
export const INITIAL_EDU_COHORTS: EduCohort[] = [];
export const INITIAL_EDU_STUDENTS: EduStudent[] = [];
export const INITIAL_EDU_ENROLLMENTS: EduEnrollment[] = [];
export const INITIAL_EDU_SESSIONS: EduSession[] = [];
export const INITIAL_EDU_ATTENDANCE: EduAttendance[] = [];
export const INITIAL_EDU_GRADES: EduGrade[] = [];
export const INITIAL_EDU_CERTIFICATES: EduCertificate[] = [];
export const INITIAL_EDU_ADMISSIONS: EduAdmissionLead[] = [];
export const INITIAL_EDU_PARENT_COMMS: EduParentCommunication[] = [];
export const INITIAL_EDU_VACATAIRE_LOGS: EduVacataireLog[] = [];
export const INITIAL_EDU_DRIVING_LOGS: EduDrivingLog[] = [];
export const INITIAL_EDU_K12_SERVICES: EduK12Service[] = [];

export {
  INITIAL_PM_CLIENTS,
  INITIAL_PM_PROJECTS,
  INITIAL_PM_MILESTONES,
  INITIAL_PM_COLLATERAL_CATALOG,
  INITIAL_PM_PRINT_ORDERS,
  INITIAL_PM_BAT_DELIVERABLES,
  INITIAL_PM_TALENTS,
  INITIAL_PM_MISSIONS,
  INITIAL_PM_ATTENDANCES,
  INITIAL_PM_EXPENSES,
  INITIAL_PM_PAYROLL_BATCHES,
  INITIAL_PM_CCP_SLIPS,
  INITIAL_PM_EQUIPMENT_STOCK,
  INITIAL_PM_TIMESHEETS,
  INITIAL_PM_CLIENT_PORTAL_REVIEWS,
  INITIAL_PM_STAFF,
  INITIAL_PM_UNIFIED_DOCUMENTS,
  INITIAL_PM_UNIFIED_PAYMENTS,
};

export const INITIAL_WAREHOUSES: WarehouseDepot[] = [];
export const INITIAL_B2B_CLIENTS: B2bClient[] = [];
export const INITIAL_B2B_SUPPLIERS: B2bSupplier[] = [];
export const INITIAL_COMMERCIAL_DOCS: CommercialDocument[] = [];
export const INITIAL_PURCHASE_DOCS: PurchaseDocument[] = [];
export const INITIAL_STOCK_VOUCHERS: StockMovementVoucher[] = [];
export const INITIAL_TRADING_PRODUCTS: Product[] = [];
export const INITIAL_TRADING_PRICE_LISTS: TradingPriceList[] = [];
export const INITIAL_TRADING_DELIVERY_ROUNDS: TradingDeliveryRound[] = [];
export const INITIAL_TRADING_REP_COMMISSIONS: TradingRepCommission[] = [];

export const INITIAL_STAFF_ATTENDANCE_LOGS: StaffAttendanceLogRecord[] = [];
export const INITIAL_STAFF_SALARY_ADVANCES: StaffSalaryAdvance[] = [];
export const INITIAL_STAFF_PAYROLL_RUNS: StaffPayrollRunRecord[] = [];
export const INITIAL_STAFF_PAYROLL_SLIPS: StaffPayrollSlipRecord[] = [];
