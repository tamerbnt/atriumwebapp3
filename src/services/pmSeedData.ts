import type {
  PMAttendance,
  PMBatDeliverable,
  PMCcpSlip,
  PMClient,
  PMClientPortalReview,
  PMCollateralItem,
  PMEquipmentStock,
  PMExpense,
  PMMilestone,
  PMMission,
  PMPayrollBatch,
  PMPrintOrder,
  PMProject,
  PMTalent,
  PMTimesheet,
  StaffMember,
  UnifiedDocument,
  UnifiedPayment,
} from '../types/index';

export const INITIAL_PM_STAFF: StaffMember[] = [];
export const INITIAL_PM_CLIENTS: PMClient[] = [];
export const INITIAL_PM_PROJECTS: PMProject[] = [];
export const INITIAL_PM_MILESTONES: PMMilestone[] = [];
export const INITIAL_PM_COLLATERAL_CATALOG: PMCollateralItem[] = [];
export const INITIAL_PM_PRINT_ORDERS: PMPrintOrder[] = [];
export const INITIAL_PM_BAT_DELIVERABLES: PMBatDeliverable[] = [];
export const INITIAL_PM_CLIENT_PORTAL_REVIEWS: PMClientPortalReview[] = [];
export const INITIAL_PM_TALENTS: PMTalent[] = [];
export const INITIAL_PM_MISSIONS: PMMission[] = [];
export const INITIAL_PM_ATTENDANCES: PMAttendance[] = [];
export const INITIAL_PM_EXPENSES: PMExpense[] = [];
export const INITIAL_PM_TIMESHEETS: PMTimesheet[] = [];
export const INITIAL_PM_PAYROLL_BATCHES: PMPayrollBatch[] = [];
export const INITIAL_PM_CCP_SLIPS: PMCcpSlip[] = [];
export const INITIAL_PM_EQUIPMENT_STOCK: PMEquipmentStock[] = [];
export const INITIAL_PM_UNIFIED_DOCUMENTS: UnifiedDocument[] = [];
export const INITIAL_PM_UNIFIED_PAYMENTS: UnifiedPayment[] = [];

export interface ProjectMilestoneScopedSeed {
  pmClients: PMClient[];
  pmProjects: PMProject[];
  pmMilestones: PMMilestone[];
  pmCollateralCatalog: PMCollateralItem[];
  pmPrintOrders: PMPrintOrder[];
  pmBatDeliverables: PMBatDeliverable[];
  pmClientPortalReviews: PMClientPortalReview[];
  pmTalents: PMTalent[];
  pmMissions: PMMission[];
  pmAttendances: PMAttendance[];
  pmExpenses: PMExpense[];
  pmTimesheets: PMTimesheet[];
  pmPayrollBatches: PMPayrollBatch[];
  pmCcpSlips: PMCcpSlip[];
  pmEquipmentStock: PMEquipmentStock[];
  unifiedDocuments: UnifiedDocument[];
  unifiedPayments: UnifiedPayment[];
  pmStaff: StaffMember[];
}

export function buildProjectMilestoneSeedForScope(_params: {
  accountId: string;
  businessId: string;
  branchId: string;
  ownerStaffId?: string;
}): ProjectMilestoneScopedSeed {
  return {
    pmClients: [],
    pmProjects: [],
    pmMilestones: [],
    pmCollateralCatalog: [],
    pmPrintOrders: [],
    pmBatDeliverables: [],
    pmClientPortalReviews: [],
    pmTalents: [],
    pmMissions: [],
    pmAttendances: [],
    pmExpenses: [],
    pmTimesheets: [],
    pmPayrollBatches: [],
    pmCcpSlips: [],
    pmEquipmentStock: [],
    unifiedDocuments: [],
    unifiedPayments: [],
    pmStaff: [],
  };
}
