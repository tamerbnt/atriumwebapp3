import { useMemo, useCallback, useEffect, useRef } from 'react';
import { atriumActions, getGlobalState, selectCurrentBusinessConfigFromState, useAtriumSelector } from '../../../services/store';
import { buildPermissionStateFromAppState, getAuditorBlockedMessage, guardCategoryHookApi } from '../../../utils/auditorGuard';
import { dzdToCentimes } from '../../../utils/money';
import { formatMoney } from '../../../utils/rules';
import { emitGuideAction } from '../../../guide/guideStore';
import {
  cloneSnapshot,
  pickLocalizedText,
  registerUndoEntry,
} from '../../../services/undoEngine';
import {
  isSupabaseConfigured,
  garageService,
  realtimeService,
  syncCoordinator,
  subscribeConcurrencyResolutions,
  runWithConcurrency,
} from '../../../lib/supabase/index';
import { generateIdempotencyKey } from '../../../lib/supabase/offlineQueue';
import { isDemoModeEnabled } from '../../../lib/supabase/tenantContext';
import { DEMO_SEED_ACCOUNT_ID, DEMO_SEED_OWNER_STAFF_ID } from '../../../services/seedData';
import { createCollectionContract, runTrackedSyncWrite } from '../../../lib/dataAccessContract';
import {
  hydrateUnifiedSliceFromRemote,
  pruneUnifiedBranchSlice,
  registerUnifiedCategoryHydrator,
  useUnifiedBranchSlice,
} from '../../../lib/unifiedCategoryStore';
import { isPhase2_5TableQuarantined } from '../../../config/featureFlags';
import type { GarageTechCommission } from '../../../types';
import {
  captureQuoteUnitPricesSnapshot,
  computeFlatRateLaborLine,
  createSupplierPurchaseOrder,
  evaluateBayAssignment,
  prepareWorkOrderReopenWithCreditNote,
  receivePurchaseOrderGoods,
  startTechTimeLog,
  stopTechTimeLog,
  transferVehicleOwnership,
  type BodyShopInsuranceClaim,
  type DetailingPackage,
  type FlatRateLaborItem,
  type GarageEstimatePhoto,
  type GaragePlateFormat,
  type GaragePurchaseOrderLine,
  type GaragePurchaseOrderRecord,
  type GarageSupplierRecord,
  type GarageVehicleType,
  type InspectionCenterPv,
  type OrderLaborLine,
  type TechnicianTimeLog,
  type TireStorageEntry,
  type VehicleOwnershipHistoryEntry,
} from '../../../utils/garageDepth';

export type {
  BodyShopInsuranceClaim,
  DetailingPackage,
  FlatRateLaborItem,
  GarageEstimatePhoto,
  GaragePlateFormat,
  GaragePurchaseOrderLine,
  GaragePurchaseOrderRecord,
  GarageSupplierRecord,
  GarageVehicleType,
  InspectionCenterPv,
  OrderLaborLine,
  TechnicianTimeLog,
  TireStorageEntry,
  VehicleOwnershipHistoryEntry,
};

export interface DamageMarker {
  id: string;
  view: 'front' | 'rear' | 'left' | 'right' | 'roof' | 'glass';
  xPercent: number; // 0 to 100 on schematic canvas
  yPercent: number;
  damageType: 'scratch' | 'dent' | 'crack' | 'missing_part' | 'paint_chip';
  severity: 'minor' | 'moderate' | 'severe';
  notes?: string;
}

export interface WorkshopBay {
  id: string;
  branchId: string;
  bayNumber: number;
  name: string;
  bayType: 'lift_2post' | 'lift_4post' | 'pit' | 'diagnostic_electric' | 'wash_prep';
  maxTonnage: number;
  isOccupied: boolean;
  activeOrderId?: string;
  assignedTechnicianName?: string;
  version?: number;
}

export interface CorporateFleetAccount {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  companyName: string;
  tradeName: string;
  contactPerson: string;
  phone: string;
  email: string;
  nif: string; // 15 digits
  nis: string;
  rcNumber: string;
  articleImposition: string;
  creditLimitDzd: number;
  currentOutstandingDzd: number;
  paymentTermsDays: number; // 30, 45, 60
  negotiatedHourlyRateDzd: number;
  partsDiscountPercent: number;
  activeVehicleCount: number;
  contractActive: boolean;
  version?: number;
}

export interface RequisitionedPartLine {
  id: string;
  partId: string;
  name: string;
  sku: string;
  quantity: number;
  unitPriceDzd: number;
  totalPriceDzd: number;
  issuedAt?: string;
}

export interface RepairOrder {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  orderNumber: string;
  vehiclePlate: string;
  vehicleModel: string;
  clientName: string;
  clientPhone: string;
  clientType?: 'individual' | 'corporate_fleet';
  fleetId?: string;
  fleetName?: string;
  intakeDate: string;
  promisedDate?: string;
  diagnosticNotes: string;
  status: 'Intake' | 'Diagnostic' | 'WaitingApproval' | 'WaitingParts' | 'InRepair' | 'Testing' | 'ReadyForPickup' | 'Delivered';
  estimatedCostDzd: number;
  finalCostDzd: number;
  laborHoursEstimated?: number;
  laborHoursActual?: number;
  hourlyRateDzd?: number;
  laborCostDzd?: number;
  partsCostDzd?: number;
  partsUsed: RequisitionedPartLine[];
  technicianName: string;
  assignedBayId?: string;
  bayName?: string;
  fuelLevel?: '0' | '25' | '50' | '75' | '100';
  inOdometerKm?: number;
  isVehicleDirty?: boolean;
  damageMarkers?: DamageMarker[];
  clientSignatureSvg?: string;
  clientCrmPartyId?: string;
  technicianChecklist?: Array<{ id: string; label: string; done: boolean }>;
  laborLines?: OrderLaborLine[];
  mileageOverrideReason?: string;
  estimateStatus?: 'draft' | 'sent' | 'approved' | 'rejected';
  estimateApprovedAt?: string;
  estimateApprovedBy?: string;
  estimatePhotos?: GarageEstimatePhoto[];
  quoteUnitPricesSnapshot?: Record<string, number>;
  detailingPackageId?: string;
  isLockedInvoiced?: boolean;
  reopenCreditNoteId?: string;
  reopenCreditNoteNumber?: string;
  reopenReason?: string;
  reopenedAt?: string;
  unifiedDocumentId?: string;
  journalEntryId?: string;
  billingType?: 'bon_caisse' | 'facture_dgi';
  isPaid?: boolean;
  invoiceId?: string;
  version?: number;
}

export interface VehicleAsset {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  crmPartyId?: string;
  vehicleType?: GarageVehicleType;
  plateFormat?: GaragePlateFormat;
  plateNumber: string; // e.g. "00142-118-16"
  brand: string;
  model: string;
  year: number;
  vin: string;
  fuelType?: 'Diesel' | 'Essence' | 'GPL' | 'Hybride';
  ownerName: string;
  ownerPhone: string;
  ownerEmail?: string;
  isFleet?: boolean;
  fleetId?: string;
  fleetName?: string;
  mileageKm: number;
  lastServiceKm?: number;
  lastServiceDate?: string;
  nextServiceKm?: number;
  serviceIntervalKm?: number;
  nextServiceDate?: string;
  dailyAvgKm?: number;
  techControlExpiry?: string;
  insuranceExpiry?: string;
  carteGriseNumber?: string;
  ownershipHistory?: VehicleOwnershipHistoryEntry[];
  notes?: string;
  version?: number;
}

export interface SparePart {
  id: string;
  accountId?: string;
  businessId?: string;
  branchId?: string;
  staffId?: string;
  sku: string;
  oemReference?: string;
  name: string;
  brand?: string;
  category: 'Filtration' | 'Freinage' | 'Suspension' | 'Moteur' | 'Électrique' | 'Huiles & Fluides';
  stockQuantity: number;
  minThreshold: number;
  buyingPriceDzd: number;
  sellingPriceDzd: number;
  locationBin: string; // e.g. "Rayon B-02"
  unit?: 'piece' | 'litre' | 'jeu' | 'kit';
  supplierId?: string;
  supplierName?: string;
  defaultWarrantyMonths?: number;
  compatibility?: string[];
  createdAt?: string;
  version?: number;
}

export interface GarageInvoice {
  id: string;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  invoiceNumber: string; // e.g. "FAC-2026-00128" or "BC-2026-00431"
  orderId: string;
  orderNumber: string;
  vehiclePlate: string;
  vehicleModel: string;
  clientId: string;
  clientName: string;
  clientPhone: string;
  clientType: 'individual' | 'corporate_fleet';
  clientNif?: string;
  clientNis?: string;
  clientRc?: string;
  clientAi?: string;
  billingType: 'facture_dgi' | 'bon_caisse';
  paymentMethod: 'especes' | 'cib_dahabia' | 'cheque' | 'virement';
  laborTotalHt: number;
  partsTotalHt: number;
  discountHt: number;
  subtotalHt: number;
  tvaRate: number; // 19%
  tvaAmount: number;
  totalTtc: number;
  timbreFiscal: number;
  netToPayDzd: number;
  issuedAt: string;
  isPaid: boolean;
  warrantyDays?: number;
  warrantyKm?: number;
  version?: number;
}

export interface GarageCashClosure {
  id: string;
  branchId: string;
  businessId: string;
  accountId: string;
  zNumber: string;
  closedAt: string;
  closedBy: string;
  cashTotalDzd: number;
  cardTotalDzd: number;
  transferTotalDzd: number;
  checkTotalDzd: number;
  timbreFiscalTotalDzd: number;
  grandTotalDzd: number;
  invoiceCount: number;
  staffId?: string;
  version?: number;
}

// ----------------------------------------------------------------------
// Algerian Initial Seed Data
// ----------------------------------------------------------------------

export const INITIAL_BAYS: WorkshopBay[] = [];
export const INITIAL_FLEETS: CorporateFleetAccount[] = [];
export const INITIAL_VEHICLES: VehicleAsset[] = [];
export const INITIAL_PARTS: SparePart[] = [];
export const INITIAL_ORDERS: RepairOrder[] = [];
export const INITIAL_INVOICES: GarageInvoice[] = [];
export const INITIAL_GARAGE_SUPPLIERS: GarageSupplierRecord[] = [];
export const INITIAL_FLAT_RATE_LABOR: FlatRateLaborItem[] = [];
export const INITIAL_DETAILING_PACKAGES: DetailingPackage[] = [];

// ----------------------------------------------------------------------
// Algerian Fiscal & Mileage Math Pure Utilities
// ----------------------------------------------------------------------

export const computeAlgerianTimbreFiscal = (totalTtc: number, paymentMethod: string): number => {
  // Article 317 du Code du Timbre Algérien: Droit de timbre uniquement sur les paiements en espèces (Cash)
  if (paymentMethod !== 'especes') {
    return 0;
  }
  if (totalTtc <= 0) return 0;
  
  // Tranches du droit de timbre : 1% avec minimum légal et arrondi standard DGI
  const stamp = Math.ceil(totalTtc * 0.01);
  return Math.min(stamp, 10000); // Plafond légal standard
};

export const calculateEstimatedMileage = (
  lastKm: number,
  lastDateStr?: string,
  dailyAvgKm = 45
): number => {
  if (!lastDateStr) return lastKm;
  const lastDate = new Date(lastDateStr).getTime();
  const now = Date.now();
  const daysDiff = Math.max(0, Math.floor((now - lastDate) / (1000 * 60 * 60 * 24)));
  return lastKm + daysDiff * dailyAvgKm;
};

// ----------------------------------------------------------------------
// Universal useGarageData React Hook
// ----------------------------------------------------------------------

// Register auto_garage with the central Two-Tier Unified Sync Coordinator
registerUnifiedCategoryHydrator('auto_garage', ({ branchId, updatedAfter, onlyTables }) => {
  const tier1Tasks: Array<() => Promise<void>> = [];
  const tier2Tasks: Array<() => Promise<void>> = [];
  const should = (tbl: string) => !onlyTables || onlyTables.has(tbl);

  if (should('garage_work_orders')) {
    tier1Tasks.push(async () => {
      const rows = await garageService.fetchWorkOrders(branchId, updatedAfter);
      if (Array.isArray(rows) && rows.length > 0) {
        const next = hydrateUnifiedSliceFromRemote(branchId, 'orders', rows as RepairOrder[], {
          legacyLocalStorageKey: 'atrium_garage_orders_v2',
        });
        atriumActions.syncGroupBEntities({ garageOrders: next }, branchId);
      }
    });
  }
  if (should('garage_vehicles')) {
    tier1Tasks.push(async () => {
      const rows = await garageService.fetchVehicles(branchId, updatedAfter);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'vehicles', rows as VehicleAsset[], {
          legacyLocalStorageKey: 'atrium_garage_vehicles_v2',
        });
      }
    });
  }
  if (should('garage_bays')) {
    tier1Tasks.push(async () => {
      const rows = await garageService.fetchBays(branchId, updatedAfter);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'garage_bays', rows as WorkshopBay[], {
          defaultValue: [],
          legacyLocalStorageKey: 'atrium_garage_bays_v2',
        });
      }
    });
  }
  if (should('garage_parts')) {
    tier1Tasks.push(async () => {
      const rows = await garageService.fetchParts(branchId, updatedAfter);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'garage_parts', rows as SparePart[], {
          legacyLocalStorageKey: 'atrium_garage_parts_v2',
        });
      }
    });
  }
  if (should('garage_fleet_contracts')) {
    tier2Tasks.push(async () => {
      const rows = await garageService.fetchFleetAccounts(branchId, updatedAfter);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'garage_fleets', rows as CorporateFleetAccount[], {
          defaultValue: isDemoModeEnabled() ? INITIAL_FLEETS : [],
          legacyLocalStorageKey: 'atrium_garage_fleets_v2',
        });
      }
    });
  }
  if (should('garage_invoices')) {
    tier2Tasks.push(async () => {
      const rows = await garageService.fetchInvoices(branchId, updatedAfter);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'garage_invoices', rows as GarageInvoice[], {
          legacyLocalStorageKey: 'atrium_garage_invoices_v2',
        });
      }
    });
  }
  if (should('garage_suppliers')) {
    tier2Tasks.push(async () => {
      const rows = await garageService.fetchSuppliers(branchId, updatedAfter);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'garage_suppliers', rows as GarageSupplierRecord[], {
          defaultValue: isDemoModeEnabled() ? INITIAL_GARAGE_SUPPLIERS : [],
          legacyLocalStorageKey: 'atrium_garage_suppliers_v1',
        });
      }
    });
  }
  if (should('garage_purchase_orders')) {
    tier2Tasks.push(async () => {
      const rows = await garageService.fetchPurchaseOrders(branchId, updatedAfter);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'garage_purchase_orders', rows as GaragePurchaseOrderRecord[], {
          legacyLocalStorageKey: 'atrium_garage_pos_v1',
        });
      }
    });
  }
  if (should('garage_flat_rate_labor') && !isPhase2_5TableQuarantined('garage_flat_rate_labor')) {
    tier2Tasks.push(async () => {
      const rows = await garageService.fetchFlatRateLabor(branchId);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'garage_flat_rates', rows as FlatRateLaborItem[], {
          defaultValue: isDemoModeEnabled() ? INITIAL_FLAT_RATE_LABOR : [],
          legacyLocalStorageKey: 'atrium_garage_flat_rates_v1',
        });
      }
    });
  }
  if (should('garage_technician_time_logs') && !isPhase2_5TableQuarantined('garage_technician_time_logs')) {
    tier2Tasks.push(async () => {
      const rows = await garageService.fetchTechTimeLogs(branchId);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'garage_time_logs', rows as TechnicianTimeLog[], {
          legacyLocalStorageKey: 'atrium_garage_time_logs_v1',
        });
      }
    });
  }
  if (should('garage_insurance_claims') && !isPhase2_5TableQuarantined('garage_insurance_claims')) {
    tier2Tasks.push(async () => {
      const rows = await garageService.fetchInsuranceClaims(branchId);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'garage_claims', rows as BodyShopInsuranceClaim[], {
          legacyLocalStorageKey: 'atrium_garage_claims_v1',
        });
      }
    });
  }
  if (should('garage_inspection_pvs') && !isPhase2_5TableQuarantined('garage_inspection_pvs')) {
    tier2Tasks.push(async () => {
      const rows = await garageService.fetchInspectionPvs(branchId);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'garage_inspection_pvs', rows as InspectionCenterPv[], {
          legacyLocalStorageKey: 'atrium_garage_inspections_v1',
        });
      }
    });
  }
  if (should('garage_detailing_packages') && !isPhase2_5TableQuarantined('garage_detailing_packages')) {
    tier2Tasks.push(async () => {
      const rows = await garageService.fetchDetailingPackages(branchId);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'garage_detailing_packages', rows as DetailingPackage[], {
          defaultValue: isDemoModeEnabled() ? INITIAL_DETAILING_PACKAGES : [],
          legacyLocalStorageKey: 'atrium_garage_detailing_v1',
        });
      }
    });
  }
  if (should('garage_tire_storage') && !isPhase2_5TableQuarantined('garage_tire_storage')) {
    tier2Tasks.push(async () => {
      const rows = await garageService.fetchTireStorage(branchId);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'garage_tire_storage', rows as TireStorageEntry[], {
          legacyLocalStorageKey: 'atrium_garage_tire_storage_v1',
        });
      }
    });
  }
  if (should('garage_cash_closures') && !isPhase2_5TableQuarantined('garage_cash_closures')) {
    tier2Tasks.push(async () => {
      const rows = await garageService.fetchCashClosures(branchId);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'garage_closures', rows, {
          legacyLocalStorageKey: 'atrium_garage_closures_v1',
        });
      }
    });
  }
  if (should('garage_tech_commissions') && !isPhase2_5TableQuarantined('garage_tech_commissions')) {
    tier2Tasks.push(async () => {
      const rows = await garageService.fetchTechCommissions(branchId);
      if (Array.isArray(rows) && rows.length > 0) {
        atriumActions.syncGarageTechCommissionsFromRemote(rows, branchId);
      }
    });
  }

  return { tier1Tasks, tier2Tasks };
});

export const useGarageData = () => {
  const currentBranchId = useAtriumSelector((s) => s.currentBranchId);
  const currentBusinessId = useAtriumSelector((s) => s.currentBusinessId);
  const currentAccountId = useAtriumSelector((s) => s.account.id);
  const currentStaffId = useAtriumSelector((s) => s.currentUser.id);
  const language = useAtriumSelector((s) => s.language);
  const activeBranchId = currentBranchId || 'branch_garage_main';
  const garageCtx = useMemo(
    () => ({
      accountId: currentAccountId || '',
      businessId: currentBusinessId || 'biz_garage',
      branchId: activeBranchId,
      staffId: currentStaffId || '',
    }),
    [currentAccountId, currentBusinessId, activeBranchId, currentStaffId]
  );
  const belongsToActiveBranch = useCallback(
    (item: { branchId?: string; facilityId?: string }) =>
      (item.branchId || item.facilityId || 'branch_garage_main') === activeBranchId,
    [activeBranchId]
  );
  const withBranch = <T extends object>(item: T): T =>
    ({
      ...item,
      branchId: (item as { branchId?: string }).branchId || activeBranchId,
      businessId: (item as { businessId?: string }).businessId || garageCtx.businessId,
      accountId: (item as { accountId?: string }).accountId || garageCtx.accountId,
    }) as T;

  const [orders, setOrders] = useUnifiedBranchSlice<RepairOrder[]>(
    'orders',
    activeBranchId,
    [],
    'atrium_garage_orders_v2'
  );

  const [vehicles, setVehicles] = useUnifiedBranchSlice<VehicleAsset[]>(
    'vehicles',
    activeBranchId,
    [],
    'atrium_garage_vehicles_v2'
  );

  const [parts, setParts] = useUnifiedBranchSlice<SparePart[]>(
    'garage_parts',
    activeBranchId,
    [],
    'atrium_garage_parts_v2'
  );

  const [bays, setBays] = useUnifiedBranchSlice<WorkshopBay[]>(
    'garage_bays',
    activeBranchId,
    () => (isDemoModeEnabled() ? INITIAL_BAYS : []),
    'atrium_garage_bays_v2'
  );

  const [fleets, setFleets] = useUnifiedBranchSlice<CorporateFleetAccount[]>(
    'garage_fleets',
    activeBranchId,
    () => (isDemoModeEnabled() ? INITIAL_FLEETS : []),
    'atrium_garage_fleets_v2'
  );

  const [invoices, setInvoices] = useUnifiedBranchSlice<GarageInvoice[]>(
    'garage_invoices',
    activeBranchId,
    [],
    'atrium_garage_invoices_v2'
  );

  const [cashClosures, setCashClosures] = useUnifiedBranchSlice<GarageCashClosure[]>(
    'garage_closures',
    activeBranchId,
    [],
    'atrium_garage_closures_v1'
  );

  const [suppliers, setSuppliers] = useUnifiedBranchSlice<GarageSupplierRecord[]>(
    'garage_suppliers',
    activeBranchId,
    () => (isDemoModeEnabled() ? INITIAL_GARAGE_SUPPLIERS : []),
    'atrium_garage_suppliers_v1'
  );

  const [purchaseOrders, setPurchaseOrders] = useUnifiedBranchSlice<GaragePurchaseOrderRecord[]>(
    'garage_purchase_orders',
    activeBranchId,
    [],
    'atrium_garage_pos_v1'
  );

  const [flatRateCatalog, setFlatRateCatalog] = useUnifiedBranchSlice<FlatRateLaborItem[]>(
    'garage_flat_rates',
    activeBranchId,
    () => (isDemoModeEnabled() ? INITIAL_FLAT_RATE_LABOR : []),
    'atrium_garage_flat_rates_v1'
  );

  const [timeLogs, setTimeLogs] = useUnifiedBranchSlice<TechnicianTimeLog[]>(
    'garage_time_logs',
    activeBranchId,
    [],
    'atrium_garage_time_logs_v1'
  );

  const [claims, setClaims] = useUnifiedBranchSlice<BodyShopInsuranceClaim[]>(
    'garage_claims',
    activeBranchId,
    [],
    'atrium_garage_claims_v1'
  );

  const [inspectionPvs, setInspectionPvs] = useUnifiedBranchSlice<InspectionCenterPv[]>(
    'garage_inspection_pvs',
    activeBranchId,
    [],
    'atrium_garage_inspections_v1'
  );

  const [detailingPackages, setDetailingPackages] = useUnifiedBranchSlice<DetailingPackage[]>(
    'garage_detailing_packages',
    activeBranchId,
    () => (isDemoModeEnabled() ? INITIAL_DETAILING_PACKAGES : []),
    'atrium_garage_detailing_v1'
  );

  const [tireStorage, setTireStorage] = useUnifiedBranchSlice<TireStorageEntry[]>(
    'garage_tire_storage',
    activeBranchId,
    [],
    'atrium_garage_tire_storage_v1'
  );

  const techCommissions = useAtriumSelector((s) => s.garageTechCommissions) || [];

  const trackGarageWrite = useCallback(
    <TResult,>(
      table: string,
      recordId: string,
      entityLabel: string,
      write: () => Promise<TResult>,
      opts?: { opId?: string; undoEntryId?: string; emitPillToast?: boolean; pillTitle?: string }
    ) =>
      runTrackedSyncWrite<TResult>({
        branchId: activeBranchId,
        category: 'auto_garage',
        vertical: 'auto_garage',
        table,
        recordId,
        entityLabel,
        opId: opts?.opId,
        undoEntryId: opts?.undoEntryId,
        emitPillToast: opts?.emitPillToast,
        pillTitle: opts?.pillTitle,
        write,
      }),
    [activeBranchId]
  );

  useEffect(() => {
    atriumActions.syncGroupBEntities({ garageOrders: orders }, activeBranchId);
  }, [orders, activeBranchId]);

  // Unified category hydration fallback (zero duplicate fetch when switchFacility already synced)
  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    void atriumActions.ensureCategoryHydrated(activeBranchId, 'auto_garage');
  }, [activeBranchId]);

  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    let cancelled = false;
    const watchedTables = [
      'garage_work_orders',
      'garage_vehicles',
      'garage_parts',
      'garage_bays',
      'garage_fleet_contracts',
      'garage_invoices',
    ].filter((tbl) => !isPhase2_5TableQuarantined(tbl));

    return realtimeService.subscribeTableChanges(watchedTables, (changedTables, deletedIdsByTable) => {
      const prune = (table: string, sliceKey: string) => {
        const ids = deletedIdsByTable[table];
        if (!ids || ids.length === 0) return;
        pruneUnifiedBranchSlice(activeBranchId, sliceKey, ids);
      };

      prune('garage_work_orders', 'orders');
      prune('garage_vehicles', 'vehicles');
      prune('garage_parts', 'garage_parts');
      prune('garage_bays', 'garage_bays');
      prune('garage_fleet_contracts', 'garage_fleets');
      prune('garage_invoices', 'garage_invoices');

      const changedSet = new Set(changedTables);
      const tasks: Array<() => Promise<void>> = [];

      if (changedSet.has('garage_work_orders')) {
        tasks.push(async () => {
          const rows = await garageService.fetchWorkOrders(activeBranchId);
          if (!cancelled && Array.isArray(rows) && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, 'orders', rows as RepairOrder[]);
          }
        });
      }
      if (changedSet.has('garage_vehicles')) {
        tasks.push(async () => {
          const rows = await garageService.fetchVehicles(activeBranchId);
          if (!cancelled && Array.isArray(rows) && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, 'vehicles', rows as VehicleAsset[]);
          }
        });
      }
      if (changedSet.has('garage_parts')) {
        tasks.push(async () => {
          const rows = await garageService.fetchParts(activeBranchId);
          if (!cancelled && Array.isArray(rows) && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, 'garage_parts', rows as SparePart[]);
          }
        });
      }
      if (changedSet.has('garage_bays')) {
        tasks.push(async () => {
          const rows = await garageService.fetchBays(activeBranchId);
          if (!cancelled && Array.isArray(rows) && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, 'garage_bays', rows as WorkshopBay[]);
          }
        });
      }
      if (changedSet.has('garage_fleet_contracts')) {
        tasks.push(async () => {
          const rows = await garageService.fetchFleetAccounts(activeBranchId);
          if (!cancelled && Array.isArray(rows) && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, 'garage_fleets', rows as CorporateFleetAccount[]);
          }
        });
      }
      if (changedSet.has('garage_invoices')) {
        tasks.push(async () => {
          const rows = await garageService.fetchInvoices(activeBranchId);
          if (!cancelled && Array.isArray(rows) && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, 'garage_invoices', rows as GarageInvoice[]);
          }
        });
      }

      if (tasks.length > 0) {
        void syncCoordinator.runSingleFlight(
          `garage:rt:${activeBranchId}:${[...changedSet].sort().join(',')}`,
          () => runWithConcurrency(tasks, 4)
        );
      }
    });
  }, [activeBranchId]);

  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    let cancelled = false;
    const unsub = subscribeConcurrencyResolutions((evt) => {
      if (isPhase2_5TableQuarantined(evt.table)) return;
      const tasks: Array<() => Promise<void>> = [];
      if (evt.table === 'garage_work_orders') {
        tasks.push(async () => {
          const rows = await garageService.fetchWorkOrders(activeBranchId);
          if (!cancelled && Array.isArray(rows) && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, 'orders', rows as RepairOrder[]);
          }
        });
      } else if (evt.table === 'garage_vehicles') {
        tasks.push(async () => {
          const rows = await garageService.fetchVehicles(activeBranchId);
          if (!cancelled && Array.isArray(rows) && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, 'vehicles', rows as VehicleAsset[]);
          }
        });
      } else if (evt.table === 'garage_parts') {
        tasks.push(async () => {
          const rows = await garageService.fetchParts(activeBranchId);
          if (!cancelled && Array.isArray(rows) && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, 'garage_parts', rows as SparePart[]);
          }
        });
      } else if (evt.table === 'garage_bays') {
        tasks.push(async () => {
          const rows = await garageService.fetchBays(activeBranchId);
          if (!cancelled && Array.isArray(rows) && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, 'garage_bays', rows as WorkshopBay[]);
          }
        });
      } else if (evt.table === 'garage_fleet_contracts') {
        tasks.push(async () => {
          const rows = await garageService.fetchFleetAccounts(activeBranchId);
          if (!cancelled && Array.isArray(rows) && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, 'garage_fleets', rows as CorporateFleetAccount[]);
          }
        });
      } else if (evt.table === 'garage_invoices') {
        tasks.push(async () => {
          const rows = await garageService.fetchInvoices(activeBranchId);
          if (!cancelled && Array.isArray(rows) && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, 'garage_invoices', rows as GarageInvoice[]);
          }
        });
      }

      if (tasks.length > 0) {
        void syncCoordinator.runSingleFlight(
          `garage:res:${activeBranchId}:${evt.table}`,
          () => runWithConcurrency(tasks, 4)
        );
      }
    });
    return () => {
      cancelled = true;
      unsub();
    };
  }, [activeBranchId]);

  const latestRef = useRef({
    orders,
    vehicles,
    parts,
    bays,
    fleets,
    invoices,
    suppliers,
    purchaseOrders,
    flatRateCatalog,
    timeLogs,
    claims,
    inspectionPvs,
    detailingPackages,
    tireStorage,
  });
  latestRef.current = {
    orders,
    vehicles,
    parts,
    bays,
    fleets,
    invoices,
    suppliers,
    purchaseOrders,
    flatRateCatalog,
    timeLogs,
    claims,
    inspectionPvs,
    detailingPackages,
    tireStorage,
  };

  const restoreAt = <T extends { id: string }>(
    setter: React.Dispatch<React.SetStateAction<T[]>>,
    snapshot: T,
    index: number
  ) => {
    const item = cloneSnapshot(snapshot);
    setter((prev) => {
      if (prev.some((x) => x.id === item.id)) return prev;
      const next = [...prev];
      const safeIndex = Math.max(0, Math.min(index, next.length));
      next.splice(safeIndex, 0, item);
      return next;
    });
  };

  // Order Mutations
  const addOrder = (order: RepairOrder) => {
    const scopedOrder = withBranch(order);
    const snap = cloneSnapshot(scopedOrder);
    const prevBays = scopedOrder.assignedBayId ? cloneSnapshot(latestRef.current.bays) : null;

    setOrders((prev) => [scopedOrder, ...prev]);
    emitGuideAction('garage_create_wo');
    if (scopedOrder.assignedBayId) {
      setBays((prevBaysState) =>
        prevBaysState.map((b) =>
          b.id === scopedOrder.assignedBayId ? { ...b, isOccupied: true, activeOrderId: scopedOrder.id } : b
        )
      );
      trackGarageWrite('garage_bays', scopedOrder.assignedBayId, scopedOrder.bayName || scopedOrder.assignedBayId, () =>
        garageService.assignBay(scopedOrder.assignedBayId!, scopedOrder.id, scopedOrder.technicianName || '')
      );
    }

    const opId = generateIdempotencyKey('gar');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'auto_garage',
      operationType: 'create',
      businessId: garageCtx.businessId,
      branchId: activeBranchId,
      entityLabel: scopedOrder.orderNumber,
      summary: pickLocalizedText(language, {
        fr: `Ordre de réparation ${scopedOrder.orderNumber} créé`,
        en: `Repair order ${scopedOrder.orderNumber} created`,
        ar: `تم إنشاء أمر الإصلاح ${scopedOrder.orderNumber}`,
      }),
      undo: () => {
        setOrders((prev) => prev.filter((o) => o.id !== snap.id));
        if (prevBays) {
          setBays(cloneSnapshot(prevBays));
        }
        trackGarageWrite('garage_work_orders', snap.id, snap.orderNumber, () =>
          garageService.deleteWorkOrder(snap.id, currentStaffId),
          { emitPillToast: true }
        );
        if (snap.assignedBayId) {
          trackGarageWrite('garage_bays', snap.assignedBayId, snap.bayName || snap.assignedBayId, () =>
            garageService.releaseBay(snap.assignedBayId!)
          );
        }
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setOrders((prev) => (prev.some((o) => o.id === re.id) ? prev : [re, ...prev]));
        if (re.assignedBayId) {
          setBays((prevBaysState) =>
            prevBaysState.map((b) =>
              b.id === re.assignedBayId ? { ...b, isOccupied: true, activeOrderId: re.id } : b
            )
          );
          trackGarageWrite('garage_bays', re.assignedBayId, re.bayName || re.assignedBayId, () =>
            garageService.assignBay(re.assignedBayId!, re.id, re.technicianName || '')
          );
        }
        trackGarageWrite('garage_work_orders', re.id, re.orderNumber, () =>
          syncCoordinator
            .restoreRow('garage_work_orders', re.id, currentStaffId)
            .then(() => garageService.upsertWorkOrder(re, garageCtx)),
          { emitPillToast: true }
        );
      },
    });
    trackGarageWrite('garage_work_orders', scopedOrder.id, scopedOrder.orderNumber, () =>
      garageService.upsertWorkOrder(scopedOrder, garageCtx),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const updateOrder = (order: RepairOrder) => {
    const scopedOrder = withBranch(order);
    const existing = latestRef.current.orders.find((o) => o.id === order.id);
    const prevSnap = existing ? cloneSnapshot(existing) : null;
    const nextSnap = cloneSnapshot(scopedOrder);
    setOrders((prev) => prev.map((o) => (o.id === order.id ? scopedOrder : o)));

    const opId = generateIdempotencyKey('gar');
    let undoEntryId: string | undefined;
    if (prevSnap) {
      const undoEntry = registerUndoEntry({
        opId,
        syncStatus: 'saving',
        vertical: 'auto_garage',
        operationType: 'edit',
        businessId: garageCtx.businessId,
        branchId: activeBranchId,
        entityLabel: nextSnap.orderNumber,
        summary: pickLocalizedText(language, {
          fr: `Ordre ${nextSnap.orderNumber} modifié`,
          en: `Repair order ${nextSnap.orderNumber} updated`,
          ar: `تم تعديل أمر الإصلاح ${nextSnap.orderNumber}`,
        }),
        undo: () => {
          const prevCopy = cloneSnapshot(prevSnap);
          setOrders((prev) => prev.map((o) => (o.id === prevCopy.id ? prevCopy : o)));
          trackGarageWrite('garage_work_orders', prevCopy.id, prevCopy.orderNumber, () =>
            garageService.upsertWorkOrder(withBranch(prevCopy), garageCtx),
            { emitPillToast: true }
          );
        },
        redo: () => {
          const nextCopy = cloneSnapshot(nextSnap);
          setOrders((prev) => prev.map((o) => (o.id === nextCopy.id ? nextCopy : o)));
          trackGarageWrite('garage_work_orders', nextCopy.id, nextCopy.orderNumber, () =>
            garageService.upsertWorkOrder(nextCopy, garageCtx),
            { emitPillToast: true }
          );
        },
      });
      undoEntryId = undoEntry?.id;
    }
    trackGarageWrite('garage_work_orders', scopedOrder.id, scopedOrder.orderNumber, () =>
      garageService.upsertWorkOrder(scopedOrder, garageCtx),
      { opId, undoEntryId, emitPillToast: !prevSnap }
    );
  };

  const deleteOrder = (id: string) => {
    const idx = latestRef.current.orders.findIndex((o) => o.id === id);
    const existing = idx >= 0 ? cloneSnapshot(latestRef.current.orders[idx]) : null;
    const prevBays = cloneSnapshot(latestRef.current.bays);

    setOrders((prev) => prev.filter((o) => o.id !== id));
    setBays((prevBaysState) =>
      prevBaysState.map((b) => (b.activeOrderId === id ? { ...b, isOccupied: false, activeOrderId: undefined } : b))
    );
    if (existing?.assignedBayId) {
      trackGarageWrite('garage_bays', existing.assignedBayId, existing.bayName || existing.assignedBayId, () =>
        garageService.releaseBay(existing.assignedBayId!)
      );
    }

    const opId = generateIdempotencyKey('gar');
    let undoEntryId: string | undefined;
    if (existing) {
      const undoEntry = registerUndoEntry({
        opId,
        syncStatus: 'saving',
        vertical: 'auto_garage',
        operationType: 'delete',
        businessId: garageCtx.businessId,
        branchId: activeBranchId,
        entityLabel: existing.orderNumber,
        summary: pickLocalizedText(language, {
          fr: `Ordre ${existing.orderNumber} supprimé`,
          en: `Repair order ${existing.orderNumber} deleted`,
          ar: `تم حذف أمر الإصلاح ${existing.orderNumber}`,
        }),
        undo: () => {
          restoreAt(setOrders, existing, idx);
          setBays(cloneSnapshot(prevBays));
          trackGarageWrite('garage_work_orders', existing.id, existing.orderNumber, () =>
            syncCoordinator
              .restoreRow('garage_work_orders', existing.id, currentStaffId)
              .then(() => garageService.upsertWorkOrder(withBranch(cloneSnapshot(existing)), garageCtx)),
            { emitPillToast: true }
          );
          if (existing.assignedBayId) {
            trackGarageWrite('garage_bays', existing.assignedBayId, existing.bayName || existing.assignedBayId, () =>
              garageService.assignBay(existing.assignedBayId!, existing.id, existing.technicianName || '')
            );
          }
        },
        redo: () => {
          setOrders((prev) => prev.filter((o) => o.id !== existing.id));
          setBays((prevBaysState) =>
            prevBaysState.map((b) =>
              b.activeOrderId === existing.id ? { ...b, isOccupied: false, activeOrderId: undefined } : b
            )
          );
          trackGarageWrite('garage_work_orders', existing.id, existing.orderNumber, () =>
            garageService.deleteWorkOrder(existing.id, currentStaffId),
            { emitPillToast: true }
          );
          if (existing.assignedBayId) {
            trackGarageWrite('garage_bays', existing.assignedBayId, existing.bayName || existing.assignedBayId, () =>
              garageService.releaseBay(existing.assignedBayId!)
            );
          }
        },
      });
      undoEntryId = undoEntry?.id;
    }
    trackGarageWrite('garage_work_orders', id, existing?.orderNumber || id, () =>
      garageService.deleteWorkOrder(id, currentStaffId),
      { opId, undoEntryId, emitPillToast: !existing }
    );
  };

  const updateOrderStatus = (id: string, status: RepairOrder['status']) => {
    const existing = latestRef.current.orders.find((o) => o.id === id);
    if (!existing) return;
    const prevOrder = cloneSnapshot(existing);
    const prevBays = cloneSnapshot(latestRef.current.bays);
    const nextOrder = withBranch({ ...existing, status });
    const nextSnap = cloneSnapshot(nextOrder);

    setOrders((prev) => prev.map((o) => (o.id === id ? nextOrder : o)));
    if (status === 'Delivered' && existing.assignedBayId) {
      setBays((prevBaysState) =>
        prevBaysState.map((b) =>
          b.id === existing.assignedBayId ? { ...b, isOccupied: false, activeOrderId: undefined } : b
        )
      );
      trackGarageWrite('garage_bays', existing.assignedBayId, existing.bayName || existing.assignedBayId, () =>
        garageService.releaseBay(existing.assignedBayId!)
      );
    }

    const opId = generateIdempotencyKey('gar');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'auto_garage',
      operationType: 'status',
      businessId: garageCtx.businessId,
      branchId: activeBranchId,
      entityLabel: existing.orderNumber,
      summary: pickLocalizedText(language, {
        fr: `Statut ordre ${existing.orderNumber} → ${status}`,
        en: `Order ${existing.orderNumber} → ${status}`,
        ar: `تحديث حالة الأمر ${existing.orderNumber} → ${status}`,
      }),
      undo: () => {
        const prevCopy = cloneSnapshot(prevOrder);
        setOrders((prev) => prev.map((o) => (o.id === prevCopy.id ? prevCopy : o)));
        setBays(cloneSnapshot(prevBays));
        trackGarageWrite('garage_work_orders', prevCopy.id, prevCopy.orderNumber, () =>
          garageService.upsertWorkOrder(withBranch(prevCopy), garageCtx),
          { emitPillToast: true }
        );
        if (status === 'Delivered' && prevCopy.assignedBayId) {
          trackGarageWrite('garage_bays', prevCopy.assignedBayId, prevCopy.bayName || prevCopy.assignedBayId, () =>
            garageService.assignBay(prevCopy.assignedBayId!, prevCopy.id, prevCopy.technicianName || '')
          );
        }
      },
      redo: () => {
        const nextCopy = cloneSnapshot(nextSnap);
        setOrders((prev) => prev.map((o) => (o.id === nextCopy.id ? nextCopy : o)));
        if (status === 'Delivered' && nextCopy.assignedBayId) {
          setBays((prevBaysState) =>
            prevBaysState.map((b) =>
              b.id === nextCopy.assignedBayId ? { ...b, isOccupied: false, activeOrderId: undefined } : b
            )
          );
          trackGarageWrite('garage_bays', nextCopy.assignedBayId, nextCopy.bayName || nextCopy.assignedBayId, () =>
            garageService.releaseBay(nextCopy.assignedBayId!)
          );
        }
        trackGarageWrite('garage_work_orders', nextCopy.id, nextCopy.orderNumber, () =>
          garageService.upsertWorkOrder(nextCopy, garageCtx),
          { emitPillToast: true }
        );
      },
    });
    trackGarageWrite('garage_work_orders', nextOrder.id, existing.orderNumber, () =>
      garageService.upsertWorkOrder(nextOrder, garageCtx),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  // Bay Assignment (guarded against occupied double-assignment)
  const assignBayToOrder = (
    orderId: string,
    bayId: string
  ): { ok: boolean; errorMessage?: string } => {
    const targetBay = latestRef.current.bays.find((b) => b.id === bayId);
    const targetOrder = latestRef.current.orders.find((o) => o.id === orderId);
    if (!targetOrder) return { ok: false, errorMessage: 'Ordre de réparation introuvable.' };

    const guard = evaluateBayAssignment({ bay: targetBay, workOrderId: orderId });
    if (!guard.ok) {
      return { ok: false, errorMessage: guard.errorMessage };
    }

    const prevOrder = cloneSnapshot(targetOrder);
    const prevBays = cloneSnapshot(latestRef.current.bays);
    const nextOrder = withBranch({ ...targetOrder, assignedBayId: bayId, bayName: targetBay?.name });

    setOrders((prev) => prev.map((o) => (o.id === orderId ? nextOrder : o)));
    setBays((prev) =>
      prev.map((b) => {
        if (b.id === bayId) return { ...b, isOccupied: true, activeOrderId: orderId };
        if (b.activeOrderId === orderId) return { ...b, isOccupied: false, activeOrderId: undefined };
        return b;
      })
    );
    trackGarageWrite('garage_bays', bayId, targetBay?.name || bayId, () =>
      garageService.assignBay(bayId, orderId, targetOrder.technicianName || '')
    );

    const opId = generateIdempotencyKey('gar');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'auto_garage',
      operationType: 'status',
      businessId: garageCtx.businessId,
      branchId: activeBranchId,
      entityLabel: targetOrder.orderNumber,
      summary: pickLocalizedText(language, {
        fr: `Pont ${targetBay?.name || bayId} affecté à ${targetOrder.orderNumber}`,
        en: `Bay ${targetBay?.name || bayId} assigned to ${targetOrder.orderNumber}`,
        ar: `تم تخصيص المحطة لطلب ${targetOrder.orderNumber}`,
      }),
      undo: () => {
        const prevCopy = cloneSnapshot(prevOrder);
        setOrders((prev) => prev.map((o) => (o.id === prevCopy.id ? prevCopy : o)));
        setBays(cloneSnapshot(prevBays));
        trackGarageWrite('garage_work_orders', prevCopy.id, prevCopy.orderNumber, () =>
          garageService.upsertWorkOrder(withBranch(prevCopy), garageCtx),
          { emitPillToast: true }
        );
        trackGarageWrite('garage_bays', bayId, targetBay?.name || bayId, () =>
          garageService.releaseBay(bayId)
        );
        if (prevCopy.assignedBayId) {
          trackGarageWrite('garage_bays', prevCopy.assignedBayId, prevCopy.bayName || prevCopy.assignedBayId, () =>
            garageService.assignBay(prevCopy.assignedBayId!, prevCopy.id, prevCopy.technicianName || '')
          );
        }
      },
      redo: () => {
        const nextCopy = cloneSnapshot(nextOrder);
        setOrders((prev) => prev.map((o) => (o.id === nextCopy.id ? nextCopy : o)));
        setBays((prev) =>
          prev.map((b) => {
            if (b.id === bayId) return { ...b, isOccupied: true, activeOrderId: orderId };
            if (b.activeOrderId === orderId) return { ...b, isOccupied: false, activeOrderId: undefined };
            return b;
          })
        );
        trackGarageWrite('garage_work_orders', nextCopy.id, nextCopy.orderNumber, () =>
          garageService.upsertWorkOrder(nextCopy, garageCtx),
          { emitPillToast: true }
        );
        trackGarageWrite('garage_bays', bayId, targetBay?.name || bayId, () =>
          garageService.assignBay(bayId, orderId, targetOrder.technicianName || '')
        );
      },
    });
    trackGarageWrite('garage_work_orders', nextOrder.id, targetOrder.orderNumber, () =>
      garageService.upsertWorkOrder(nextOrder, garageCtx),
      { opId, undoEntryId: undoEntry?.id }
    );
    return { ok: true };
  };

  const releaseBay = (bayId: string) => {
    const existingBay = latestRef.current.bays.find((b) => b.id === bayId);
    const prevBay = existingBay ? cloneSnapshot(existingBay) : null;
    setBays((prev) =>
      prev.map((b) => (b.id === bayId ? { ...b, isOccupied: false, activeOrderId: undefined } : b))
    );

    const opId = generateIdempotencyKey('gar');
    let undoEntryId: string | undefined;
    if (prevBay) {
      const undoEntry = registerUndoEntry({
        opId,
        syncStatus: 'saving',
        vertical: 'auto_garage',
        operationType: 'status',
        businessId: garageCtx.businessId,
        branchId: activeBranchId,
        entityLabel: prevBay.name,
        summary: pickLocalizedText(language, {
          fr: `Pont ${prevBay.name} libéré`,
          en: `Bay ${prevBay.name} released`,
          ar: `تم تحرير المحطة ${prevBay.name}`,
        }),
        undo: () => {
          const prevCopy = cloneSnapshot(prevBay);
          setBays((prev) => prev.map((b) => (b.id === prevCopy.id ? prevCopy : b)));
          if (prevCopy.isOccupied && prevCopy.activeOrderId) {
            trackGarageWrite('garage_bays', prevCopy.id, prevCopy.name, () =>
              garageService.assignBay(prevCopy.id, prevCopy.activeOrderId!, prevCopy.assignedTechnicianName || ''),
              { emitPillToast: true }
            );
          }
        },
        redo: () => {
          setBays((prev) =>
            prev.map((b) => (b.id === bayId ? { ...b, isOccupied: false, activeOrderId: undefined } : b))
          );
          trackGarageWrite('garage_bays', bayId, prevBay.name, () =>
            garageService.releaseBay(bayId),
            { emitPillToast: true }
          );
        },
      });
      undoEntryId = undoEntry?.id;
    }
    trackGarageWrite('garage_bays', bayId, prevBay?.name || bayId, () =>
      garageService.releaseBay(bayId),
      { opId, undoEntryId, emitPillToast: !prevBay }
    );
  };

  // Vehicle Mutations
  const vehiclesContract = useMemo(
    () =>
      createCollectionContract<VehicleAsset>({
        table: 'garage_vehicles',
        vertical: 'auto_garage',
        getItems: () => latestRef.current.vehicles,
        setItems: setVehicles,
        scope: {
          getBusinessId: () => garageCtx.businessId,
          getBranchId: () => activeBranchId,
          getLanguage: () => language,
          getActorStaffId: () => currentStaffId,
          scopeItem: (entry) => withBranch(entry),
        },
        remote: {
          upsert: (entry) => garageService.upsertVehicle(entry, garageCtx),
          softDelete: (id, actorId) => garageService.deleteVehicle(id, actorId),
        },
      }),
    [garageCtx, activeBranchId, currentStaffId, language]
  );

  const addVehicle = (vehicle: VehicleAsset) => {
    emitGuideAction('garage_add_vehicle');
    void vehiclesContract.create(vehicle, {
      entityLabel: vehicle.plateNumber,
      summary: {
        fr: `Véhicule ${vehicle.plateNumber} ajouté`,
        en: `Vehicle ${vehicle.plateNumber} added`,
        ar: `تمت إضافة المركبة ${vehicle.plateNumber}`,
      },
    });
  };

  const updateVehicle = (vehicle: VehicleAsset) => {
    void vehiclesContract.update(vehicle.id, vehicle, {
      entityLabel: vehicle.plateNumber,
      summary: {
        fr: `Véhicule ${vehicle.plateNumber} modifié`,
        en: `Vehicle ${vehicle.plateNumber} updated`,
        ar: `تم تعديل المركبة ${vehicle.plateNumber}`,
      },
    });
  };

  const deleteVehicle = (id: string) => {
    const existing = latestRef.current.vehicles.find((v) => v.id === id);
    void vehiclesContract.delete(id, {
      entityLabel: existing?.plateNumber || id,
      summary: existing
        ? {
            fr: `Véhicule ${existing.plateNumber} supprimé`,
            en: `Vehicle ${existing.plateNumber} deleted`,
            ar: `تم حذف المركبة ${existing.plateNumber}`,
          }
        : undefined,
    });
  };

  // Spare Part Mutations & Requisition
  const addPart = (part: SparePart) => {
    const scoped = withBranch(part);
    const snap = cloneSnapshot(scoped);
    setParts((prev) => [scoped, ...prev]);
    emitGuideAction('garage_add_part');

    const opId = generateIdempotencyKey('gar');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'auto_garage',
      operationType: 'create',
      businessId: garageCtx.businessId,
      branchId: activeBranchId,
      entityLabel: scoped.name,
      summary: pickLocalizedText(language, {
        fr: `Pièce ${scoped.name} ajoutée`,
        en: `Spare part ${scoped.name} added`,
        ar: `تمت إضافة قطعة الغيار ${scoped.name}`,
      }),
      undo: () => {
        setParts((prev) => prev.filter((p) => p.id !== snap.id));
        trackGarageWrite('garage_parts', snap.id, snap.name, () =>
          garageService.deletePart(snap.id, currentStaffId),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setParts((prev) => (prev.some((p) => p.id === re.id) ? prev : [re, ...prev]));
        trackGarageWrite('garage_parts', re.id, re.name, () =>
          syncCoordinator
            .restoreRow('garage_parts', re.id, currentStaffId)
            .then(() => garageService.upsertPart(re, garageCtx)),
          { emitPillToast: true }
        );
      },
    });
    trackGarageWrite('garage_parts', scoped.id, scoped.name, () =>
      garageService.upsertPart(scoped, garageCtx),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const updatePart = (part: SparePart) => {
    const scoped = withBranch(part);
    const existing = latestRef.current.parts.find((p) => p.id === part.id);
    const prevSnap = existing ? cloneSnapshot(existing) : null;
    const nextSnap = cloneSnapshot(scoped);
    setParts((prev) => prev.map((p) => (p.id === part.id ? scoped : p)));

    const opId = generateIdempotencyKey('gar');
    let undoEntryId: string | undefined;
    if (prevSnap) {
      const undoEntry = registerUndoEntry({
        opId,
        syncStatus: 'saving',
        vertical: 'auto_garage',
        operationType: 'edit',
        businessId: garageCtx.businessId,
        branchId: activeBranchId,
        entityLabel: nextSnap.name,
        summary: pickLocalizedText(language, {
          fr: `Pièce ${nextSnap.name} modifiée`,
          en: `Spare part ${nextSnap.name} updated`,
          ar: `تم تعديل قطعة الغيار ${nextSnap.name}`,
        }),
        undo: () => {
          const prevCopy = cloneSnapshot(prevSnap);
          setParts((prev) => prev.map((p) => (p.id === prevCopy.id ? prevCopy : p)));
          trackGarageWrite('garage_parts', prevCopy.id, prevCopy.name, () =>
            garageService.upsertPart(withBranch(prevCopy), garageCtx),
            { emitPillToast: true }
          );
        },
        redo: () => {
          const nextCopy = cloneSnapshot(nextSnap);
          setParts((prev) => prev.map((p) => (p.id === nextCopy.id ? nextCopy : p)));
          trackGarageWrite('garage_parts', nextCopy.id, nextCopy.name, () =>
            garageService.upsertPart(nextCopy, garageCtx),
            { emitPillToast: true }
          );
        },
      });
      undoEntryId = undoEntry?.id;
    }
    trackGarageWrite('garage_parts', scoped.id, scoped.name, () =>
      garageService.upsertPart(scoped, garageCtx),
      { opId, undoEntryId, emitPillToast: !prevSnap }
    );
  };

  const deletePart = (id: string) => {
    const idx = latestRef.current.parts.findIndex((p) => p.id === id);
    const existing = idx >= 0 ? cloneSnapshot(latestRef.current.parts[idx]) : null;
    setParts((prev) => prev.filter((p) => p.id !== id));

    const opId = generateIdempotencyKey('gar');
    let undoEntryId: string | undefined;
    if (existing) {
      const undoEntry = registerUndoEntry({
        opId,
        syncStatus: 'saving',
        vertical: 'auto_garage',
        operationType: 'delete',
        businessId: garageCtx.businessId,
        branchId: activeBranchId,
        entityLabel: existing.name,
        summary: pickLocalizedText(language, {
          fr: `Pièce ${existing.name} supprimée`,
          en: `Spare part ${existing.name} deleted`,
          ar: `تم حذف قطعة الغيار ${existing.name}`,
        }),
        undo: () => {
          restoreAt(setParts, existing, idx);
          trackGarageWrite('garage_parts', existing.id, existing.name, () =>
            syncCoordinator
              .restoreRow('garage_parts', existing.id, currentStaffId)
              .then(() => garageService.upsertPart(withBranch(cloneSnapshot(existing)), garageCtx)),
            { emitPillToast: true }
          );
        },
        redo: () => {
          setParts((prev) => prev.filter((p) => p.id !== existing.id));
          trackGarageWrite('garage_parts', existing.id, existing.name, () =>
            garageService.deletePart(existing.id, currentStaffId),
            { emitPillToast: true }
          );
        },
      });
      undoEntryId = undoEntry?.id;
    }
    trackGarageWrite('garage_parts', id, existing?.name || id, () =>
      garageService.deletePart(id, currentStaffId),
      { opId, undoEntryId, emitPillToast: !existing }
    );
  };

  const requisitionPartToOrder = (orderId: string, partId: string, quantity = 1) => {
    const part = latestRef.current.parts.find((p) => p.id === partId);
    const targetOrder = latestRef.current.orders.find((o) => o.id === orderId);
    if (!part || !targetOrder || part.stockQuantity < quantity) return false;

    const prevPartSnap = cloneSnapshot(part);
    const prevOrderSnap = cloneSnapshot(targetOrder);
    const nextStock = Math.max(0, part.stockQuantity - quantity);
    const nextPartSnap = cloneSnapshot(withBranch({ ...part, stockQuantity: nextStock }));

    const existingLine = targetOrder.partsUsed.find((line) => line.partId === partId);
    let updatedParts: RequisitionedPartLine[];
    if (existingLine) {
      updatedParts = targetOrder.partsUsed.map((line) =>
        line.partId === partId
          ? {
              ...line,
              quantity: line.quantity + quantity,
              totalPriceDzd: (line.quantity + quantity) * line.unitPriceDzd,
            }
          : line
      );
    } else {
      updatedParts = [
        ...targetOrder.partsUsed,
        {
          id: `req_${Date.now()}`,
          partId: part.id,
          name: part.name,
          sku: part.sku,
          quantity,
          unitPriceDzd: part.sellingPriceDzd,
          totalPriceDzd: quantity * part.sellingPriceDzd,
          issuedAt: new Date().toISOString(),
        },
      ];
    }

    const newPartsCost = updatedParts.reduce((acc, p) => acc + p.totalPriceDzd, 0);
    const finalCost = (targetOrder.laborCostDzd || 0) + newPartsCost;
    const nextOrder = withBranch({
      ...targetOrder,
      partsUsed: updatedParts,
      partsCostDzd: newPartsCost,
      finalCostDzd: finalCost,
    });
    const nextOrderSnap = cloneSnapshot(nextOrder);

    setParts((prev) => prev.map((p) => (p.id === partId ? nextPartSnap : p)));
    setOrders((prev) => prev.map((o) => (o.id === orderId ? nextOrder : o)));

    trackGarageWrite('garage_parts', nextPartSnap.id, nextPartSnap.name, () =>
      garageService.upsertPart(nextPartSnap, garageCtx)
    );
    trackGarageWrite('garage_parts', `${orderId}_${partId}`, part.name, () =>
      garageService.requisitionPart(orderId, partId, quantity)
    );

    const opId = generateIdempotencyKey('gar');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'auto_garage',
      operationType: 'edit',
      businessId: garageCtx.businessId,
      branchId: activeBranchId,
      entityLabel: targetOrder.orderNumber,
      summary: pickLocalizedText(language, {
        fr: `Pièce ${part.name} (×${quantity}) imputée à ${targetOrder.orderNumber}`,
        en: `Part ${part.name} (×${quantity}) issued to ${targetOrder.orderNumber}`,
        ar: `تم صرف ${part.name} (×${quantity}) للأمر ${targetOrder.orderNumber}`,
      }),
      undo: () => {
        const prevPartCopy = cloneSnapshot(prevPartSnap);
        const prevOrderCopy = cloneSnapshot(prevOrderSnap);
        setParts((prev) => prev.map((p) => (p.id === prevPartCopy.id ? prevPartCopy : p)));
        setOrders((prev) => prev.map((o) => (o.id === prevOrderCopy.id ? prevOrderCopy : o)));
        trackGarageWrite('garage_parts', prevPartCopy.id, prevPartCopy.name, () =>
          garageService.upsertPart(withBranch(prevPartCopy), garageCtx)
        );
        trackGarageWrite('garage_work_orders', prevOrderCopy.id, prevOrderCopy.orderNumber, () =>
          garageService.upsertWorkOrder(withBranch(prevOrderCopy), garageCtx),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const nextPartCopy = cloneSnapshot(nextPartSnap);
        const nextOrderCopy = cloneSnapshot(nextOrderSnap);
        setParts((prev) => prev.map((p) => (p.id === nextPartCopy.id ? nextPartCopy : p)));
        setOrders((prev) => prev.map((o) => (o.id === nextOrderCopy.id ? nextOrderCopy : o)));
        trackGarageWrite('garage_parts', nextPartCopy.id, nextPartCopy.name, () =>
          garageService.upsertPart(nextPartCopy, garageCtx)
        );
        trackGarageWrite('garage_work_orders', nextOrderCopy.id, nextOrderCopy.orderNumber, () =>
          garageService.upsertWorkOrder(nextOrderCopy, garageCtx),
          { emitPillToast: true }
        );
      },
    });
    trackGarageWrite('garage_work_orders', nextOrder.id, targetOrder.orderNumber, () =>
      garageService.upsertWorkOrder(nextOrder, garageCtx),
      { opId, undoEntryId: undoEntry?.id }
    );

    return true;
  };

  // Fleet Mutations
  const addFleet = (fleet: CorporateFleetAccount) => {
    const scoped = withBranch(fleet);
    const snap = cloneSnapshot(scoped);
    setFleets((prev) => [scoped, ...prev]);

    const opId = generateIdempotencyKey('gar');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'auto_garage',
      operationType: 'create',
      businessId: garageCtx.businessId,
      branchId: activeBranchId,
      entityLabel: scoped.companyName,
      summary: pickLocalizedText(language, {
        fr: `Flotte ${scoped.companyName} ajoutée`,
        en: `Fleet ${scoped.companyName} added`,
        ar: `تمت إضافة الأسطول ${scoped.companyName}`,
      }),
      undo: () => {
        setFleets((prev) => prev.filter((f) => f.id !== snap.id));
        trackGarageWrite('garage_fleet_contracts', snap.id, snap.companyName, () =>
          garageService.deleteFleetAccount(snap.id, currentStaffId),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setFleets((prev) => (prev.some((f) => f.id === re.id) ? prev : [re, ...prev]));
        trackGarageWrite('garage_fleet_contracts', re.id, re.companyName, () =>
          syncCoordinator
            .restoreRow('garage_fleet_contracts', re.id, currentStaffId)
            .then(() => garageService.upsertFleetAccount(re)),
          { emitPillToast: true }
        );
      },
    });
    trackGarageWrite('garage_fleet_contracts', scoped.id, scoped.companyName, () =>
      garageService.upsertFleetAccount(scoped),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const updateFleet = (fleet: CorporateFleetAccount) => {
    const scoped = withBranch(fleet);
    const existing = latestRef.current.fleets.find((f) => f.id === fleet.id);
    const prevSnap = existing ? cloneSnapshot(existing) : null;
    const nextSnap = cloneSnapshot(scoped);
    setFleets((prev) => prev.map((f) => (f.id === fleet.id ? scoped : f)));

    const opId = generateIdempotencyKey('gar');
    let undoEntryId: string | undefined;
    if (prevSnap) {
      const undoEntry = registerUndoEntry({
        opId,
        syncStatus: 'saving',
        vertical: 'auto_garage',
        operationType: 'edit',
        businessId: garageCtx.businessId,
        branchId: activeBranchId,
        entityLabel: nextSnap.companyName,
        summary: pickLocalizedText(language, {
          fr: `Flotte ${nextSnap.companyName} modifiée`,
          en: `Fleet ${nextSnap.companyName} updated`,
          ar: `تم تعديل الأسطول ${nextSnap.companyName}`,
        }),
        undo: () => {
          const prevCopy = cloneSnapshot(prevSnap);
          setFleets((prev) => prev.map((f) => (f.id === prevCopy.id ? prevCopy : f)));
          trackGarageWrite('garage_fleet_contracts', prevCopy.id, prevCopy.companyName, () =>
            garageService.upsertFleetAccount(withBranch(prevCopy)),
            { emitPillToast: true }
          );
        },
        redo: () => {
          const nextCopy = cloneSnapshot(nextSnap);
          setFleets((prev) => prev.map((f) => (f.id === nextCopy.id ? nextCopy : f)));
          trackGarageWrite('garage_fleet_contracts', nextCopy.id, nextCopy.companyName, () =>
            garageService.upsertFleetAccount(nextCopy),
            { emitPillToast: true }
          );
        },
      });
      undoEntryId = undoEntry?.id;
    }
    trackGarageWrite('garage_fleet_contracts', scoped.id, scoped.companyName, () =>
      garageService.upsertFleetAccount(scoped),
      { opId, undoEntryId, emitPillToast: !prevSnap }
    );
  };

  const deleteFleet = (id: string) => {
    const idx = latestRef.current.fleets.findIndex((f) => f.id === id);
    const existing = idx >= 0 ? cloneSnapshot(latestRef.current.fleets[idx]) : null;
    setFleets((prev) => prev.filter((f) => f.id !== id));

    const opId = generateIdempotencyKey('gar');
    let undoEntryId: string | undefined;
    if (existing) {
      const undoEntry = registerUndoEntry({
        opId,
        syncStatus: 'saving',
        vertical: 'auto_garage',
        operationType: 'delete',
        businessId: garageCtx.businessId,
        branchId: activeBranchId,
        entityLabel: existing.companyName,
        summary: pickLocalizedText(language, {
          fr: `Flotte ${existing.companyName} supprimée`,
          en: `Fleet ${existing.companyName} deleted`,
          ar: `تم حذف الأسطول ${existing.companyName}`,
        }),
        undo: () => {
          restoreAt(setFleets, existing, idx);
          trackGarageWrite('garage_fleet_contracts', existing.id, existing.companyName, () =>
            syncCoordinator
              .restoreRow('garage_fleet_contracts', existing.id, currentStaffId)
              .then(() => garageService.upsertFleetAccount(withBranch(cloneSnapshot(existing)))),
            { emitPillToast: true }
          );
        },
        redo: () => {
          setFleets((prev) => prev.filter((f) => f.id !== existing.id));
          trackGarageWrite('garage_fleet_contracts', existing.id, existing.companyName, () =>
            garageService.deleteFleetAccount(existing.id, currentStaffId),
            { emitPillToast: true }
          );
        },
      });
      undoEntryId = undoEntry?.id;
    }
    trackGarageWrite('garage_fleet_contracts', id, existing?.companyName || id, () =>
      garageService.deleteFleetAccount(id, currentStaffId),
      { opId, undoEntryId, emitPillToast: !existing }
    );
  };

  // Invoicing Mutations
  const createInvoice = (inv: GarageInvoice) => {
    const scopedInv = withBranch(inv);
    const invSnap = cloneSnapshot(scopedInv);
    const linkedOrder = latestRef.current.orders.find((o) => o.id === scopedInv.orderId);
    const prevOrderSnap = linkedOrder ? cloneSnapshot(linkedOrder) : null;

    setInvoices((prev) => [scopedInv, ...prev]);
    emitGuideAction('garage_create_invoice');
    setOrders((prev) =>
      prev.map((o) => {
        if (o.id !== scopedInv.orderId) return o;
        const next = {
          ...o,
          isPaid: scopedInv.isPaid,
          billingType: scopedInv.billingType,
          invoiceId: scopedInv.id,
          isLockedInvoiced: true,
        };
        trackGarageWrite('garage_work_orders', next.id, next.orderNumber, () =>
          garageService.upsertWorkOrder(withBranch(next), garageCtx)
        );
        return next;
      })
    );

    const opId = generateIdempotencyKey('gar');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'auto_garage',
      operationType: 'create',
      businessId: garageCtx.businessId,
      branchId: activeBranchId,
      entityLabel: scopedInv.invoiceNumber,
      summary: pickLocalizedText(language, {
        fr: `Facture ${scopedInv.invoiceNumber} générée`,
        en: `Invoice ${scopedInv.invoiceNumber} generated`,
        ar: `تم إنشاء الفاتورة ${scopedInv.invoiceNumber}`,
      }),
      undo: () => {
        setInvoices((prev) => prev.filter((i) => i.id !== invSnap.id));
        trackGarageWrite('garage_invoices', invSnap.id, invSnap.invoiceNumber, () =>
          garageService.deleteInvoice(invSnap.id, currentStaffId),
          { emitPillToast: true }
        );
        if (prevOrderSnap) {
          const prevOrderCopy = cloneSnapshot(prevOrderSnap);
          setOrders((prev) => prev.map((o) => (o.id === prevOrderCopy.id ? prevOrderCopy : o)));
          trackGarageWrite('garage_work_orders', prevOrderCopy.id, prevOrderCopy.orderNumber, () =>
            garageService.upsertWorkOrder(withBranch(prevOrderCopy), garageCtx)
          );
        }
      },
      redo: () => {
        const re = cloneSnapshot(invSnap);
        setInvoices((prev) => (prev.some((i) => i.id === re.id) ? prev : [re, ...prev]));
        trackGarageWrite('garage_invoices', re.id, re.invoiceNumber, () =>
          syncCoordinator
            .restoreRow('garage_invoices', re.id, currentStaffId)
            .then(() => garageService.upsertInvoice(re)),
          { emitPillToast: true }
        );
        setOrders((prev) =>
          prev.map((o) => {
            if (o.id !== re.orderId) return o;
            const next = { ...o, isPaid: re.isPaid, billingType: re.billingType, invoiceId: re.id };
            trackGarageWrite('garage_work_orders', next.id, next.orderNumber, () =>
              garageService.upsertWorkOrder(withBranch(next), garageCtx)
            );
            return next;
          })
        );
      },
    });
    trackGarageWrite('garage_invoices', scopedInv.id, scopedInv.invoiceNumber, () =>
      garageService.upsertInvoice(scopedInv),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const markInvoicePaid = (id: string) => {
    const existing = latestRef.current.invoices.find((i) => i.id === id);
    if (!existing) return;
    const prevSnap = cloneSnapshot(existing);
    const next = withBranch({ ...existing, isPaid: true });
    const nextSnap = cloneSnapshot(next);
    setInvoices((prev) => prev.map((i) => (i.id === id ? next : i)));

    if (!existing.isPaid) {
      atriumActions.emitBusinessRewardEvent({
        eventType: 'repair_order_settled',
        sourceVertical: 'auto_garage',
        customerLookup: {
          entityType: 'garage_client',
          entityId: existing.clientId || existing.id,
          displayName: existing.clientName,
          phone: existing.clientPhone,
        },
        amountCentimes: dzdToCentimes(Number(existing.netToPayDzd || existing.totalTtc || 0)),
        items: [
          {
            itemId: existing.orderId || existing.id,
            name: existing.orderNumber || existing.vehiclePlate || 'Repair Order',
            quantity: 1,
            amountCentimes: dzdToCentimes(Number(existing.netToPayDzd || existing.totalTtc || 0)),
          },
        ],
        sourceRecordType: 'garage_invoice',
        sourceRecordId: existing.id,
        idempotencyKey: `evt_garage_${existing.id}`,
        businessId: garageCtx.businessId,
        branchId: activeBranchId,
      });
    }

    const opId = generateIdempotencyKey('gar');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'auto_garage',
      operationType: 'status',
      businessId: garageCtx.businessId,
      branchId: activeBranchId,
      entityLabel: existing.invoiceNumber,
      summary: pickLocalizedText(language, {
        fr: `Facture ${existing.invoiceNumber} encaissée`,
        en: `Invoice ${existing.invoiceNumber} marked paid`,
        ar: `تم تحصيل الفاتورة ${existing.invoiceNumber}`,
      }),
      undo: () => {
        const prevCopy = cloneSnapshot(prevSnap);
        setInvoices((prev) => prev.map((i) => (i.id === prevCopy.id ? prevCopy : i)));
        trackGarageWrite('garage_invoices', prevCopy.id, prevCopy.invoiceNumber, () =>
          garageService.upsertInvoice(withBranch(prevCopy)),
          { emitPillToast: true }
        );
        if (!prevCopy.isPaid) {
          atriumActions.reverseRewardEventsForSource(
            'garage_invoice',
            prevCopy.id,
            'Garage invoice payment undone'
          );
        }
      },
      redo: () => {
        const nextCopy = cloneSnapshot(nextSnap);
        setInvoices((prev) => prev.map((i) => (i.id === nextCopy.id ? nextCopy : i)));
        trackGarageWrite('garage_invoices', nextCopy.id, nextCopy.invoiceNumber, () =>
          garageService.upsertInvoice(nextCopy),
          { emitPillToast: true }
        );
      },
    });
    trackGarageWrite('garage_invoices', next.id, existing.invoiceNumber, () =>
      garageService.upsertInvoice(next),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  // Reset active branch data to empty state
  const resetGarageDemoData = () => {
    const snap = cloneSnapshot(latestRef.current);
    setOrders((prev) => prev.filter((o) => !belongsToActiveBranch(o)));
    setVehicles((prev) => prev.filter((v) => !belongsToActiveBranch(v)));
    setParts((prev) => prev.filter((p) => !belongsToActiveBranch(p)));
    setInvoices((prev) => prev.filter((i) => !belongsToActiveBranch(i)));
    setBays((prev) => prev.filter((b) => !belongsToActiveBranch(b)));
    setFleets((prev) => prev.filter((f) => !belongsToActiveBranch(f)));

    registerUndoEntry({
      vertical: 'auto_garage',
      operationType: 'bulk',
      businessId: garageCtx.businessId,
      branchId: activeBranchId,
      summary: pickLocalizedText(language, {
        fr: 'Données atelier réinitialisées',
        en: 'Workshop data reset',
        ar: 'تمت إعادة ضبط بيانات الورشة',
      }),
      undo: () => {
        const s = cloneSnapshot(snap);
        setOrders(s.orders);
        setVehicles(s.vehicles);
        setParts(s.parts);
        setInvoices(s.invoices);
        setBays(s.bays);
        setFleets(s.fleets);
      },
    });
  };

  const closeCashRegisterZ = (): GarageCashClosure => {
    const activeInvoices = latestRef.current.invoices.filter(belongsToActiveBranch);
    const paidInvoices = activeInvoices.filter((i) => i.isPaid);
    const cashTotalDzd = paidInvoices.filter((i) => i.paymentMethod === 'especes').reduce((s, i) => s + i.netToPayDzd, 0);
    const cardTotalDzd = paidInvoices.filter((i) => i.paymentMethod === 'cib_dahabia').reduce((s, i) => s + i.netToPayDzd, 0);
    const transferTotalDzd = paidInvoices.filter((i) => i.paymentMethod === 'virement').reduce((s, i) => s + i.netToPayDzd, 0);
    const checkTotalDzd = paidInvoices.filter((i) => i.paymentMethod === 'cheque').reduce((s, i) => s + i.netToPayDzd, 0);
    const timbreFiscalTotalDzd = paidInvoices.reduce((s, i) => s + i.timbreFiscal, 0);
    const seq = cashClosures.filter(belongsToActiveBranch).length + 1;
    const zNumber = `Z-GAR-${new Date().getFullYear()}-${String(seq).padStart(4, '0')}`;
    const closure: GarageCashClosure = {
      id: `gar_z_${Date.now()}`,
      branchId: activeBranchId,
      businessId: garageCtx.businessId,
      accountId: garageCtx.accountId,
      staffId: currentStaffId || undefined,
      zNumber,
      closedAt: new Date().toISOString(),
      closedBy: currentStaffId || 'Gérant',
      cashTotalDzd,
      cardTotalDzd,
      transferTotalDzd,
      checkTotalDzd,
      timbreFiscalTotalDzd,
      grandTotalDzd: cashTotalDzd + cardTotalDzd + transferTotalDzd + checkTotalDzd,
      invoiceCount: paidInvoices.length,
    };

    const activeCurrency = selectCurrentBusinessConfigFromState(getGlobalState())?.currency || 'DZD';
    const formattedTotal = formatMoney(closure.grandTotalDzd, activeCurrency);

    setCashClosures((prev) => [closure, ...prev]);
    emitGuideAction('add_finance_entry');

    const opId = generateIdempotencyKey('gar');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'auto_garage',
      operationType: 'create',
      businessId: garageCtx.businessId,
      branchId: activeBranchId,
      entityLabel: zNumber,
      summary: pickLocalizedText(language, {
        fr: `Clôture caisse ${zNumber} enregistrée (${formattedTotal})`,
        en: `Register Z closure ${zNumber} recorded (${formattedTotal})`,
        ar: `تم إقفال الصندوق ${zNumber} (${formattedTotal})`,
      }),
      undo: () => {
        setCashClosures((prev) => prev.filter((c) => c.id !== closure.id));
        trackGarageWrite('garage_cash_closures', closure.id, zNumber, () =>
          garageService.deleteCashClosure(closure.id, currentStaffId),
          { emitPillToast: true }
        );
      },
      redo: () => {
        setCashClosures((prev) => (prev.some((c) => c.id === closure.id) ? prev : [closure, ...prev]));
        trackGarageWrite('garage_cash_closures', closure.id, zNumber, () =>
          syncCoordinator
            .restoreRow('garage_cash_closures', closure.id, currentStaffId)
            .then(() => garageService.upsertCashClosure(closure, garageCtx)),
          { emitPillToast: true }
        );
      },
    });

    trackGarageWrite('garage_cash_closures', closure.id, zNumber, () =>
      garageService.upsertCashClosure(closure, garageCtx),
      { opId, undoEntryId: undoEntry?.id }
    );

    return closure;
  };

  // Phase 3 Step 10 (7.10) Depth Actions
  const transferVehicleOwner = (
    vehicleId: string,
    params: {
      newOwnerName: string;
      newOwnerPhone: string;
      newOwnerEmail?: string;
      newFleetId?: string;
      newFleetName?: string;
      reason: string;
      odometerAtTransferKm?: number;
    }
  ) => {
    const existing = latestRef.current.vehicles.find((v) => v.id === vehicleId);
    if (!existing) throw new Error('VEHICLE_NOT_FOUND');
    const prevSnap = cloneSnapshot(existing);
    const { updatedVehicle } = transferVehicleOwnership({
      vehicle: existing,
      ...params,
    });
    const scoped = withBranch(updatedVehicle);
    setVehicles((prev) => prev.map((v) => (v.id === vehicleId ? scoped : v)));

    const opId = generateIdempotencyKey('gar');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'auto_garage',
      operationType: 'edit',
      businessId: garageCtx.businessId,
      branchId: activeBranchId,
      entityLabel: scoped.plateNumber,
      summary: pickLocalizedText(language, {
        fr: `Cession véhicule ${scoped.plateNumber} → ${scoped.ownerName}`,
        en: `Vehicle ${scoped.plateNumber} transferred → ${scoped.ownerName}`,
        ar: `نقل ملكية المركبة ${scoped.plateNumber} ← ${scoped.ownerName}`,
      }),
      undo: () => {
        setVehicles((prev) => prev.map((v) => (v.id === vehicleId ? prevSnap : v)));
        trackGarageWrite('garage_vehicles', vehicleId, prevSnap.plateNumber, () =>
          garageService.upsertVehicle(withBranch(prevSnap), garageCtx),
          { emitPillToast: true }
        );
      },
      redo: () => {
        setVehicles((prev) => prev.map((v) => (v.id === vehicleId ? scoped : v)));
        trackGarageWrite('garage_vehicles', vehicleId, scoped.plateNumber, () =>
          garageService.upsertVehicle(scoped, garageCtx),
          { emitPillToast: true }
        );
      },
    });
    trackGarageWrite('garage_vehicles', scoped.id, scoped.plateNumber, () =>
      garageService.upsertVehicle(scoped, garageCtx),
      { opId, undoEntryId: undoEntry?.id }
    );
    return scoped;
  };

  const approveWorkOrderEstimate = (orderId: string, approvedBy: string) => {
    const existing = latestRef.current.orders.find((o) => o.id === orderId);
    if (!existing) return null;
    const prevSnap = cloneSnapshot(existing);
    const snapshot = captureQuoteUnitPricesSnapshot(existing.partsUsed);
    const nextOrder = withBranch({
      ...existing,
      estimateStatus: 'approved' as const,
      estimateApprovedAt: new Date().toISOString(),
      estimateApprovedBy: approvedBy.trim() || 'Client',
      quoteUnitPricesSnapshot: snapshot,
      status: existing.status === 'WaitingApproval' ? ('InRepair' as const) : existing.status,
    });
    setOrders((prev) => prev.map((o) => (o.id === orderId ? nextOrder : o)));

    const opId = generateIdempotencyKey('gar');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'auto_garage',
      operationType: 'status',
      businessId: garageCtx.businessId,
      branchId: activeBranchId,
      entityLabel: nextOrder.orderNumber,
      summary: pickLocalizedText(language, {
        fr: `Devis ${nextOrder.orderNumber} approuvé`,
        en: `Estimate ${nextOrder.orderNumber} approved`,
        ar: `تمت الموافقة على عرض السعر ${nextOrder.orderNumber}`,
      }),
      undo: () => {
        setOrders((prev) => prev.map((o) => (o.id === orderId ? prevSnap : o)));
        trackGarageWrite('garage_work_orders', orderId, prevSnap.orderNumber, () =>
          garageService.upsertWorkOrder(withBranch(prevSnap), garageCtx),
          { emitPillToast: true }
        );
      },
      redo: () => {
        setOrders((prev) => prev.map((o) => (o.id === orderId ? nextOrder : o)));
        trackGarageWrite('garage_work_orders', orderId, nextOrder.orderNumber, () =>
          garageService.upsertWorkOrder(nextOrder, garageCtx),
          { emitPillToast: true }
        );
      },
    });
    trackGarageWrite('garage_work_orders', nextOrder.id, nextOrder.orderNumber, () =>
      garageService.upsertWorkOrder(nextOrder, garageCtx),
      { opId, undoEntryId: undoEntry?.id }
    );
    return nextOrder;
  };

  const attachEstimatePhoto = (orderId: string, photo: GarageEstimatePhoto) => {
    const existing = latestRef.current.orders.find((o) => o.id === orderId);
    if (!existing) return;
    const nextOrder = withBranch({
      ...existing,
      estimatePhotos: [photo, ...(existing.estimatePhotos || [])],
    });
    setOrders((prev) => prev.map((o) => (o.id === orderId ? nextOrder : o)));
    trackGarageWrite('garage_work_orders', nextOrder.id, nextOrder.orderNumber, () =>
      garageService.upsertWorkOrder(nextOrder, garageCtx),
      { emitPillToast: true }
    );
  };

  const removeEstimatePhoto = (orderId: string, photoId: string) => {
    const existing = latestRef.current.orders.find((o) => o.id === orderId);
    if (!existing) return;
    const prevSnap = cloneSnapshot(existing);
    const nextOrder = withBranch({
      ...existing,
      estimatePhotos: (existing.estimatePhotos || []).filter((p) => p.id !== photoId),
    });
    const nextSnap = cloneSnapshot(nextOrder);
    setOrders((prev) => prev.map((o) => (o.id === orderId ? nextOrder : o)));
    const opId = generateIdempotencyKey('gar');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'auto_garage',
      operationType: 'edit',
      businessId: garageCtx.businessId,
      branchId: activeBranchId,
      entityLabel: nextOrder.orderNumber,
      summary: pickLocalizedText(language, {
        fr: `Photo retirée de l'OR ${nextOrder.orderNumber}`,
        en: `Photo removed from RO ${nextOrder.orderNumber}`,
        ar: `تم حذف صورة من أمر الإصلاح ${nextOrder.orderNumber}`,
      }),
      undo: () => {
        const prevCopy = cloneSnapshot(prevSnap);
        setOrders((prev) => prev.map((o) => (o.id === orderId ? prevCopy : o)));
        trackGarageWrite('garage_work_orders', prevCopy.id, prevCopy.orderNumber, () =>
          garageService.upsertWorkOrder(withBranch(prevCopy), garageCtx),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const nextCopy = cloneSnapshot(nextSnap);
        setOrders((prev) => prev.map((o) => (o.id === orderId ? nextCopy : o)));
        trackGarageWrite('garage_work_orders', nextCopy.id, nextCopy.orderNumber, () =>
          garageService.upsertWorkOrder(nextCopy, garageCtx),
          { emitPillToast: true }
        );
      },
    });
    trackGarageWrite('garage_work_orders', nextOrder.id, nextOrder.orderNumber, () =>
      garageService.upsertWorkOrder(nextOrder, garageCtx),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const addFlatRateLaborLine = (
    orderId: string,
    item: FlatRateLaborItem,
    technicianStaffId?: string,
    technicianName?: string
  ) => {
    const existing = latestRef.current.orders.find((o) => o.id === orderId);
    if (!existing) return null;
    const prevSnap = cloneSnapshot(existing);
    const fleet = existing.fleetId
      ? latestRef.current.fleets.find((f) => f.id === existing.fleetId)
      : undefined;
    const line = computeFlatRateLaborLine({
      item,
      fleetNegotiatedHourlyRateDzd: fleet?.negotiatedHourlyRateDzd,
      technicianStaffId,
      technicianName: technicianName || existing.technicianName,
    });
    const nextLines = [...(existing.laborLines || []), line];
    const laborHoursActual = nextLines.reduce((s, l) => s + l.hours, 0);
    const laborCostDzd = nextLines.reduce((s, l) => s + l.totalDzd, 0);
    const partsCostDzd = existing.partsUsed.reduce((s, p) => s + p.totalPriceDzd, 0);
    const nextOrder = withBranch({
      ...existing,
      laborLines: nextLines,
      laborHoursActual,
      laborCostDzd,
      partsCostDzd,
      finalCostDzd: laborCostDzd + partsCostDzd,
    });
    const nextSnap = cloneSnapshot(nextOrder);
    setOrders((prev) => prev.map((o) => (o.id === orderId ? nextOrder : o)));
    const opId = generateIdempotencyKey('gar');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'auto_garage',
      operationType: 'edit',
      businessId: garageCtx.businessId,
      branchId: activeBranchId,
      entityLabel: nextOrder.orderNumber,
      summary: pickLocalizedText(language, {
        fr: `Main d'œuvre ajoutée à l'OR ${nextOrder.orderNumber}`,
        en: `Labor line added to RO ${nextOrder.orderNumber}`,
        ar: `تمت إضافة يد عاملة لأمر الإصلاح ${nextOrder.orderNumber}`,
      }),
      undo: () => {
        const prevCopy = cloneSnapshot(prevSnap);
        setOrders((prev) => prev.map((o) => (o.id === orderId ? prevCopy : o)));
        trackGarageWrite('garage_work_orders', prevCopy.id, prevCopy.orderNumber, () =>
          garageService.upsertWorkOrder(withBranch(prevCopy), garageCtx),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const nextCopy = cloneSnapshot(nextSnap);
        setOrders((prev) => prev.map((o) => (o.id === orderId ? nextCopy : o)));
        trackGarageWrite('garage_work_orders', nextCopy.id, nextCopy.orderNumber, () =>
          garageService.upsertWorkOrder(nextCopy, garageCtx),
          { emitPillToast: true }
        );
      },
    });
    trackGarageWrite('garage_work_orders', nextOrder.id, nextOrder.orderNumber, () =>
      garageService.upsertWorkOrder(nextOrder, garageCtx),
      { opId, undoEntryId: undoEntry?.id }
    );
    return nextOrder;
  };

  const startWorkOrderTimer = (params: {
    orderId: string;
    technicianStaffId?: string;
    technicianName: string;
    taskLabel: string;
    commissionRateBps?: number;
  }) => {
    const order = latestRef.current.orders.find((o) => o.id === params.orderId);
    if (!order) return null;
    const log = startTechTimeLog({
      branchId: activeBranchId,
      workOrderId: order.id,
      orderNumber: order.orderNumber,
      technicianStaffId: params.technicianStaffId,
      technicianName: params.technicianName,
      taskLabel: params.taskLabel,
      commissionRateBps: params.commissionRateBps,
    });
    setTimeLogs((prev) => [log, ...prev]);
    trackGarageWrite('garage_technician_time_logs', log.id, log.orderNumber, () =>
      garageService.upsertTechTimeLog(log, garageCtx),
      { emitPillToast: true }
    );
    return log;
  };

  const stopWorkOrderTimer = (logId: string, hourlyRateOverrideDzd?: number) => {
    const log = latestRef.current.timeLogs.find((l) => l.id === logId);
    if (!log || log.status !== 'running') return null;
    const order = latestRef.current.orders.find((o) => o.id === log.workOrderId);
    const hourlyRateDzd = hourlyRateOverrideDzd ?? order?.hourlyRateDzd ?? 2500;
    const { completedLog, commissionRecord } = stopTechTimeLog({
      log,
      hourlyRateDzd,
      accountId: garageCtx.accountId,
      businessId: garageCtx.businessId,
    });
    setTimeLogs((prev) => prev.map((l) => (l.id === logId ? completedLog : l)));
    trackGarageWrite('garage_technician_time_logs', completedLog.id, completedLog.orderNumber, () =>
      garageService.upsertTechTimeLog(completedLog, garageCtx),
      { emitPillToast: true }
    );
    atriumActions.recordGarageTechCommission(commissionRecord);
    return { completedLog, commissionRecord };
  };

  const applyDetailingPackage = (orderId: string, pkg: DetailingPackage) => {
    const existing = latestRef.current.orders.find((o) => o.id === orderId);
    if (!existing) return null;
    const prevSnap = cloneSnapshot(existing);
    const pkgLine: OrderLaborLine = {
      id: `lab_det_${Date.now()}`,
      flatRateCode: pkg.code,
      label: `Detailing · ${pkg.name}`,
      hours: Number((pkg.durationMinutes / 60).toFixed(2)),
      hourlyRateDzd: pkg.priceDzd,
      totalDzd: pkg.priceDzd,
      technicianName: existing.technicianName,
    };
    const nextLines = [...(existing.laborLines || []), pkgLine];
    const laborCostDzd = nextLines.reduce((s, l) => s + l.totalDzd, 0);
    const partsCostDzd = existing.partsUsed.reduce((s, p) => s + p.totalPriceDzd, 0);
    const nextOrder = withBranch({
      ...existing,
      detailingPackageId: pkg.id,
      laborLines: nextLines,
      laborCostDzd,
      finalCostDzd: laborCostDzd + partsCostDzd,
    });
    const nextSnap = cloneSnapshot(nextOrder);
    setOrders((prev) => prev.map((o) => (o.id === orderId ? nextOrder : o)));
    const opId = generateIdempotencyKey('gar');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'auto_garage',
      operationType: 'edit',
      businessId: garageCtx.businessId,
      branchId: activeBranchId,
      entityLabel: nextOrder.orderNumber,
      summary: pickLocalizedText(language, {
        fr: `Forfait detailing ${pkg.name} appliqué`,
        en: `Detailing package ${pkg.name} applied`,
        ar: `تم تطبيق باقة التلميع ${pkg.name}`,
      }),
      undo: () => {
        const prevCopy = cloneSnapshot(prevSnap);
        setOrders((prev) => prev.map((o) => (o.id === orderId ? prevCopy : o)));
        trackGarageWrite('garage_work_orders', prevCopy.id, prevCopy.orderNumber, () =>
          garageService.upsertWorkOrder(withBranch(prevCopy), garageCtx),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const nextCopy = cloneSnapshot(nextSnap);
        setOrders((prev) => prev.map((o) => (o.id === orderId ? nextCopy : o)));
        trackGarageWrite('garage_work_orders', nextCopy.id, nextCopy.orderNumber, () =>
          garageService.upsertWorkOrder(nextCopy, garageCtx),
          { emitPillToast: true }
        );
      },
    });
    trackGarageWrite('garage_work_orders', nextOrder.id, nextOrder.orderNumber, () =>
      garageService.upsertWorkOrder(nextOrder, garageCtx),
      { opId, undoEntryId: undoEntry?.id }
    );
    return nextOrder;
  };

  const addSupplier = (supplier: Omit<GarageSupplierRecord, 'id' | 'branchId'>) => {
    const record: GarageSupplierRecord = {
      ...supplier,
      id: `sup_gar_${Date.now()}`,
      branchId: activeBranchId,
    };
    const snap = cloneSnapshot(record);
    setSuppliers((prev) => [record, ...prev]);
    const opId = generateIdempotencyKey('gar');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'auto_garage',
      operationType: 'create',
      businessId: garageCtx.businessId,
      branchId: activeBranchId,
      entityLabel: record.name,
      summary: pickLocalizedText(language, {
        fr: `Fournisseur ${record.name} ajouté`,
        en: `Supplier ${record.name} added`,
        ar: `تمت إضافة المورد ${record.name}`,
      }),
      undo: () => {
        setSuppliers((prev) => prev.filter((s) => s.id !== snap.id));
        trackGarageWrite('garage_suppliers', snap.id, snap.name, () =>
          syncCoordinator.softDeleteRow('garage_suppliers', snap.id, currentStaffId).then((r) => r.success),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setSuppliers((prev) => (prev.some((s) => s.id === re.id) ? prev : [re, ...prev]));
        trackGarageWrite('garage_suppliers', re.id, re.name, () =>
          syncCoordinator
            .restoreRow('garage_suppliers', re.id, currentStaffId)
            .then(() => garageService.upsertSupplier(re, garageCtx)),
          { emitPillToast: true }
        );
      },
    });
    trackGarageWrite('garage_suppliers', record.id, record.name, () =>
      garageService.upsertSupplier(record, garageCtx),
      { opId, undoEntryId: undoEntry?.id }
    );
    return record;
  };

  const createPurchaseOrder = (params: {
    supplierId: string;
    supplierName: string;
    items: GaragePurchaseOrderLine[];
    warrantyMonths?: number;
    notes?: string;
    status?: 'Draft' | 'Ordered';
  }) => {
    const po = createSupplierPurchaseOrder({
      branchId: activeBranchId,
      existingPoNumbers: latestRef.current.purchaseOrders.map((p) => p.poNumber),
      ...params,
    });
    const snap = cloneSnapshot(po);
    setPurchaseOrders((prev) => [po, ...prev]);
    const opId = generateIdempotencyKey('gar');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'auto_garage',
      operationType: 'create',
      businessId: garageCtx.businessId,
      branchId: activeBranchId,
      entityLabel: po.poNumber,
      summary: pickLocalizedText(language, {
        fr: `Bon de commande ${po.poNumber} créé`,
        en: `Purchase order ${po.poNumber} created`,
        ar: `تم إنشاء أمر الشراء ${po.poNumber}`,
      }),
      undo: () => {
        setPurchaseOrders((prev) => prev.filter((p) => p.id !== snap.id));
        trackGarageWrite('garage_purchase_orders', snap.id, snap.poNumber, () =>
          syncCoordinator.softDeleteRow('garage_purchase_orders', snap.id, currentStaffId).then((r) => r.success),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setPurchaseOrders((prev) => (prev.some((p) => p.id === re.id) ? prev : [re, ...prev]));
        trackGarageWrite('garage_purchase_orders', re.id, re.poNumber, () =>
          syncCoordinator
            .restoreRow('garage_purchase_orders', re.id, currentStaffId)
            .then(() => garageService.upsertPurchaseOrder(re, garageCtx)),
          { emitPillToast: true }
        );
      },
    });
    trackGarageWrite('garage_purchase_orders', po.id, po.poNumber, () =>
      garageService.upsertPurchaseOrder(po, garageCtx),
      { opId, undoEntryId: undoEntry?.id }
    );
    return po;
  };

  const receivePurchaseOrderWithBl = (params: {
    poId: string;
    deliveryNoteNumber: string;
    receivedByName: string;
    receivedLines?: GaragePurchaseOrderLine[];
  }) => {
    const po = latestRef.current.purchaseOrders.find((p) => p.id === params.poId);
    if (!po) throw new Error('GARAGE_PO_NOT_FOUND');
    const prevPartsSnap = cloneSnapshot(latestRef.current.parts);
    const prevPoSnap = cloneSnapshot(po);
    const { updatedPo, stockAdjustments } = receivePurchaseOrderGoods({
      po,
      deliveryNoteNumber: params.deliveryNoteNumber,
      receivedByName: params.receivedByName,
      receivedLines: params.receivedLines,
    });

    const enrichedPo: GaragePurchaseOrderRecord = { ...updatedPo };
    if (enrichedPo.totalDzd > 0 && garageCtx.businessId && activeBranchId) {
      try {
        const activeCurrency = selectCurrentBusinessConfigFromState(getGlobalState())?.currency || 'DZD';
        const partyRes = atriumActions.ensurePartyForEntity({
          businessId: garageCtx.businessId,
          branchId: activeBranchId,
          sourceVertical: 'auto_garage',
          entityType: 'b2b_supplier',
          entityId: enrichedPo.supplierId || `sup_${enrichedPo.supplierName}`,
          partyKind: 'company',
          displayName: enrichedPo.supplierName || 'Fournisseur Pièces',
        });
        const receiptDate = (enrichedPo.receivedAt || new Date().toISOString()).slice(0, 10);
        const receiptLines =
          enrichedPo.linesReceived && enrichedPo.linesReceived.length > 0
            ? enrichedPo.linesReceived
            : enrichedPo.items;
        atriumActions.createUnifiedDocument({
          docType: 'bl',
          sourceVertical: 'auto_garage',
          partyId: partyRes?.party?.id,
          partyName: enrichedPo.supplierName || 'Fournisseur Pièces',
          docDate: receiptDate,
          paymentMethod: 'transfer',
          sourceEntityType: 'garage_purchase_order',
          sourceEntityId: enrichedPo.id,
          items: (receiptLines || []).map((line) => ({
            description: `${line.sku ? `${line.sku} · ` : ''}${line.name}`,
            isService: false,
            quantity: Number(line.quantityReceived ?? line.quantity ?? 1),
            unit: 'u',
            unitPriceHt: Number(line.unitCostDzd || 0),
            tvaPercent: 0,
          })),
          issueImmediately: true,
        });
        const totalCentimes = dzdToCentimes(enrichedPo.totalDzd);
        if (totalCentimes > 0) {
          const scfRes = atriumActions.postManualJournalEntry({
            journalCode: 'AC',
            entryDate: receiptDate,
            pieceRef: enrichedPo.deliveryNoteNumber || enrichedPo.poNumber,
            libelle: `Réception BL ${enrichedPo.deliveryNoteNumber || ''} (${enrichedPo.poNumber}) · ${enrichedPo.supplierName}`.trim(),
            sourceVertical: 'auto_garage',
            sourceEventType: 'purchase_receipt',
            sourceDocId: enrichedPo.id,
            idempotencyKey: `gar_po_scf_${enrichedPo.id}`,
            currency: activeCurrency,
            fxRate: 1,
            lines: [
              {
                accountCode: '601000',
                accountLabel: 'Achats matières & pièces',
                partyName: enrichedPo.supplierName || 'Fournisseur',
                debitCentimes: totalCentimes,
                creditCentimes: 0,
              },
              {
                accountCode: '401000',
                accountLabel: 'Fournisseurs de stocks & services',
                partyName: enrichedPo.supplierName || 'Fournisseur',
                debitCentimes: 0,
                creditCentimes: totalCentimes,
              },
            ],
            silentSuccessToast: true,
          });
          if (scfRes?.ok && scfRes.entry?.id) {
            enrichedPo.journalEntryId = scfRes.entry.id;
          }
        }
      } catch {
        // Non-blocking in isolated/offline environments without initialized store org
      }
    }

    setPurchaseOrders((prev) => prev.map((p) => (p.id === po.id ? enrichedPo : p)));
    setParts((prev) =>
      prev.map((part) => {
        const adj = stockAdjustments.find((a) => a.partId === part.id);
        if (!adj) return part;
        const nextPart = withBranch({
          ...part,
          stockQuantity: part.stockQuantity + adj.addedQty,
          buyingPriceDzd: adj.newBuyingPriceDzd > 0 ? adj.newBuyingPriceDzd : part.buyingPriceDzd,
          supplierId: po.supplierId || part.supplierId,
          supplierName: po.supplierName || part.supplierName,
        });
        trackGarageWrite('garage_parts', nextPart.id, nextPart.name, () =>
          garageService.upsertPart(nextPart, garageCtx)
        );
        return nextPart;
      })
    );

    const opId = generateIdempotencyKey('gar');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'auto_garage',
      operationType: 'edit',
      businessId: garageCtx.businessId,
      branchId: activeBranchId,
      entityLabel: enrichedPo.poNumber,
      summary: pickLocalizedText(language, {
        fr: `Réception BL ${enrichedPo.deliveryNoteNumber} (${enrichedPo.poNumber}) enregistrée`,
        en: `Goods receipt BL ${enrichedPo.deliveryNoteNumber} (${enrichedPo.poNumber}) completed`,
        ar: `تم استلام وصل التسليم ${enrichedPo.deliveryNoteNumber} للطلب ${enrichedPo.poNumber}`,
      }),
      undo: () => {
        setPurchaseOrders((prev) => prev.map((p) => (p.id === po.id ? prevPoSnap : p)));
        setParts(prevPartsSnap);
      },
      redo: () => {
        setPurchaseOrders((prev) => prev.map((p) => (p.id === po.id ? enrichedPo : p)));
      },
    });
    trackGarageWrite('garage_purchase_orders', po.id, enrichedPo.poNumber, () =>
      garageService
        .receivePurchaseOrder(po.id, params.deliveryNoteNumber, params.receivedByName, params.receivedLines)
        .then((ok) => (enrichedPo.journalEntryId ? garageService.upsertPurchaseOrder(enrichedPo, garageCtx) : ok)),
      { opId, undoEntryId: undoEntry?.id }
    );
    return { updatedPo: enrichedPo, stockAdjustments };
  };

  const upsertInsuranceClaim = (claim: BodyShopInsuranceClaim) => {
    const existing = latestRef.current.claims.find((c) => c.id === claim.id);
    const prevSnap = existing ? cloneSnapshot(existing) : null;
    const scoped: BodyShopInsuranceClaim = { ...claim, branchId: claim.branchId || activeBranchId };
    const nextSnap = cloneSnapshot(scoped);
    setClaims((prev) => {
      const idx = prev.findIndex((c) => c.id === scoped.id);
      return idx >= 0 ? prev.map((c) => (c.id === scoped.id ? scoped : c)) : [scoped, ...prev];
    });
    const opId = generateIdempotencyKey('gar');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'auto_garage',
      operationType: prevSnap ? 'edit' : 'create',
      businessId: garageCtx.businessId,
      branchId: activeBranchId,
      entityLabel: scoped.claimNumber || scoped.id,
      summary: pickLocalizedText(language, prevSnap ? {
        fr: `Sinistre ${scoped.claimNumber || scoped.id} modifié`,
        en: `Insurance claim ${scoped.claimNumber || scoped.id} updated`,
        ar: `تم تعديل ملف التأمين ${scoped.claimNumber || scoped.id}`,
      } : {
        fr: `Sinistre ${scoped.claimNumber || scoped.id} créé`,
        en: `Insurance claim ${scoped.claimNumber || scoped.id} created`,
        ar: `تم إنشاء ملف التأمين ${scoped.claimNumber || scoped.id}`,
      }),
      undo: () => {
        if (prevSnap) {
          const prevCopy = cloneSnapshot(prevSnap);
          setClaims((prev) => prev.map((c) => (c.id === prevCopy.id ? prevCopy : c)));
          trackGarageWrite('garage_insurance_claims', prevCopy.id, prevCopy.claimNumber || prevCopy.id, () =>
            garageService.upsertInsuranceClaim(prevCopy, garageCtx),
            { emitPillToast: true }
          );
        } else {
          setClaims((prev) => prev.filter((c) => c.id !== nextSnap.id));
          trackGarageWrite('garage_insurance_claims', nextSnap.id, nextSnap.claimNumber || nextSnap.id, () =>
            syncCoordinator.softDeleteRow('garage_insurance_claims', nextSnap.id, currentStaffId).then((r) => r.success),
            { emitPillToast: true }
          );
        }
      },
      redo: () => {
        const re = cloneSnapshot(nextSnap);
        setClaims((prev) =>
          prev.some((c) => c.id === re.id) ? prev.map((c) => (c.id === re.id ? re : c)) : [re, ...prev]
        );
        trackGarageWrite('garage_insurance_claims', re.id, re.claimNumber || re.id, () =>
          prevSnap
            ? garageService.upsertInsuranceClaim(re, garageCtx)
            : syncCoordinator
                .restoreRow('garage_insurance_claims', re.id, currentStaffId)
                .then(() => garageService.upsertInsuranceClaim(re, garageCtx)),
          { emitPillToast: true }
        );
      },
    });
    trackGarageWrite('garage_insurance_claims', scoped.id, scoped.claimNumber || scoped.id, () =>
      garageService.upsertInsuranceClaim(scoped, garageCtx),
      { opId, undoEntryId: undoEntry?.id }
    );
    return scoped;
  };

  const createInspectionPv = (pv: InspectionCenterPv) => {
    const scoped: InspectionCenterPv = { ...pv, branchId: pv.branchId || activeBranchId };
    const snap = cloneSnapshot(scoped);
    setInspectionPvs((prev) => [scoped, ...prev.filter((p) => p.id !== scoped.id)]);
    const opId = generateIdempotencyKey('gar');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'auto_garage',
      operationType: 'create',
      businessId: garageCtx.businessId,
      branchId: activeBranchId,
      entityLabel: scoped.pvNumber || scoped.id,
      summary: pickLocalizedText(language, {
        fr: `PV de contrôle ${scoped.pvNumber || scoped.id} créé`,
        en: `Inspection PV ${scoped.pvNumber || scoped.id} created`,
        ar: `تم إنشاء محضر المراقبة ${scoped.pvNumber || scoped.id}`,
      }),
      undo: () => {
        setInspectionPvs((prev) => prev.filter((p) => p.id !== snap.id));
        trackGarageWrite('garage_inspection_pvs', snap.id, snap.pvNumber || snap.id, () =>
          syncCoordinator.softDeleteRow('garage_inspection_pvs', snap.id, currentStaffId).then((r) => r.success),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setInspectionPvs((prev) => [re, ...prev.filter((p) => p.id !== re.id)]);
        trackGarageWrite('garage_inspection_pvs', re.id, re.pvNumber || re.id, () =>
          syncCoordinator
            .restoreRow('garage_inspection_pvs', re.id, currentStaffId)
            .then(() => garageService.upsertInspectionPv(re, garageCtx)),
          { emitPillToast: true }
        );
      },
    });
    trackGarageWrite('garage_inspection_pvs', scoped.id, scoped.pvNumber || scoped.id, () =>
      garageService.upsertInspectionPv(scoped, garageCtx),
      { opId, undoEntryId: undoEntry?.id }
    );
    return scoped;
  };

  const upsertTireStorageEntry = (entry: TireStorageEntry) => {
    const existing = latestRef.current.tireStorage.find((t) => t.id === entry.id);
    const prevSnap = existing ? cloneSnapshot(existing) : null;
    const scoped: TireStorageEntry = { ...entry, branchId: entry.branchId || activeBranchId };
    const nextSnap = cloneSnapshot(scoped);
    setTireStorage((prev) => {
      const idx = prev.findIndex((t) => t.id === scoped.id);
      return idx >= 0 ? prev.map((t) => (t.id === scoped.id ? scoped : t)) : [scoped, ...prev];
    });
    const opId = generateIdempotencyKey('gar');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'auto_garage',
      operationType: prevSnap ? 'edit' : 'create',
      businessId: garageCtx.businessId,
      branchId: activeBranchId,
      entityLabel: scoped.plateNumber || scoped.storageTag || scoped.id,
      summary: pickLocalizedText(language, prevSnap ? {
        fr: `Consigne pneus ${scoped.plateNumber || scoped.storageTag} modifiée`,
        en: `Tire storage ${scoped.plateNumber || scoped.storageTag} updated`,
        ar: `تم تعديل تخزين الإطارات ${scoped.plateNumber || scoped.storageTag}`,
      } : {
        fr: `Consigne pneus ${scoped.plateNumber || scoped.storageTag} ajoutée`,
        en: `Tire storage ${scoped.plateNumber || scoped.storageTag} added`,
        ar: `تمت إضافة تخزين الإطارات ${scoped.plateNumber || scoped.storageTag}`,
      }),
      undo: () => {
        if (prevSnap) {
          const prevCopy = cloneSnapshot(prevSnap);
          setTireStorage((prev) => prev.map((t) => (t.id === prevCopy.id ? prevCopy : t)));
          trackGarageWrite('garage_tire_storage', prevCopy.id, prevCopy.plateNumber || prevCopy.storageTag || prevCopy.id, () =>
            garageService.upsertTireStorage(prevCopy, garageCtx),
            { emitPillToast: true }
          );
        } else {
          setTireStorage((prev) => prev.filter((t) => t.id !== nextSnap.id));
          trackGarageWrite('garage_tire_storage', nextSnap.id, nextSnap.plateNumber || nextSnap.storageTag || nextSnap.id, () =>
            syncCoordinator.softDeleteRow('garage_tire_storage', nextSnap.id, currentStaffId).then((r) => r.success),
            { emitPillToast: true }
          );
        }
      },
      redo: () => {
        const re = cloneSnapshot(nextSnap);
        setTireStorage((prev) =>
          prev.some((t) => t.id === re.id) ? prev.map((t) => (t.id === re.id ? re : t)) : [re, ...prev]
        );
        trackGarageWrite('garage_tire_storage', re.id, re.plateNumber || re.storageTag || re.id, () =>
          prevSnap
            ? garageService.upsertTireStorage(re, garageCtx)
            : syncCoordinator
                .restoreRow('garage_tire_storage', re.id, currentStaffId)
                .then(() => garageService.upsertTireStorage(re, garageCtx)),
          { emitPillToast: true }
        );
      },
    });
    trackGarageWrite('garage_tire_storage', scoped.id, scoped.plateNumber || scoped.storageTag || scoped.id, () =>
      garageService.upsertTireStorage(scoped, garageCtx),
      { opId, undoEntryId: undoEntry?.id }
    );
    return scoped;
  };

  const reopenInvoicedWorkOrder = (params: {
    orderId: string;
    creditNoteId: string;
    creditNoteNumber: string;
    reason: string;
  }) => {
    const existing = latestRef.current.orders.find((o) => o.id === params.orderId);
    if (!existing) throw new Error('GARAGE_WORK_ORDER_NOT_FOUND');
    const prevSnap = cloneSnapshot(existing);
    const updated = withBranch(
      prepareWorkOrderReopenWithCreditNote({
        order: existing,
        creditNoteId: params.creditNoteId,
        creditNoteNumber: params.creditNoteNumber,
        reason: params.reason,
      })
    );
    setOrders((prev) => prev.map((o) => (o.id === existing.id ? updated : o)));
    trackGarageWrite('garage_work_orders', existing.id, updated.orderNumber, () =>
      garageService.reopenWorkOrderWithCreditNote(existing.id, params.creditNoteId, params.reason)
    );

    const opId = generateIdempotencyKey('gar');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'auto_garage',
      operationType: 'status',
      businessId: garageCtx.businessId,
      branchId: activeBranchId,
      entityLabel: updated.orderNumber,
      summary: pickLocalizedText(language, {
        fr: `OR ${updated.orderNumber} réouvert suite à Avoir ${params.creditNoteNumber}`,
        en: `Work order ${updated.orderNumber} reopened via Credit Note ${params.creditNoteNumber}`,
        ar: `إعادة فتح أمر الإصلاح ${updated.orderNumber} بإشعار دائن ${params.creditNoteNumber}`,
      }),
      undo: () => {
        setOrders((prev) => prev.map((o) => (o.id === existing.id ? prevSnap : o)));
        trackGarageWrite('garage_work_orders', existing.id, prevSnap.orderNumber, () =>
          garageService.upsertWorkOrder(withBranch(prevSnap), garageCtx),
          { emitPillToast: true }
        );
      },
      redo: () => {
        setOrders((prev) => prev.map((o) => (o.id === existing.id ? updated : o)));
        trackGarageWrite('garage_work_orders', existing.id, updated.orderNumber, () =>
          garageService.upsertWorkOrder(updated, garageCtx),
          { emitPillToast: true }
        );
      },
    });
    trackGarageWrite('garage_work_orders', updated.id, updated.orderNumber, () =>
      garageService.upsertWorkOrder(updated, garageCtx),
      { opId, undoEntryId: undoEntry?.id }
    );
    return updated;
  };

  // Reference Catalog Configuration CRUD (Bays, Flat-Rate Labor, Detailing Packages)
  const upsertGarageBay = (
    input: Omit<WorkshopBay, 'id' | 'branchId'> & { id?: string; branchId?: string }
  ): WorkshopBay => {
    const existing = input.id ? latestRef.current.bays.find((b) => b.id === input.id) : undefined;
    const prevSnap = existing ? cloneSnapshot(existing) : null;
    const nextBay: WorkshopBay = {
      ...(existing || {}),
      ...input,
      id:
        input.id ||
        (typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `bay_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`),
      branchId: input.branchId || activeBranchId,
      bayNumber: Number(input.bayNumber || latestRef.current.bays.length + 1),
      maxTonnage: Number(input.maxTonnage || 4),
      isOccupied: existing ? existing.isOccupied : Boolean(input.isOccupied),
    };
    const nextSnap = cloneSnapshot(nextBay);
    setBays((prev) => {
      const idx = prev.findIndex((b) => b.id === nextBay.id);
      return idx >= 0 ? prev.map((b) => (b.id === nextBay.id ? nextBay : b)) : [...prev, nextBay];
    });
    const opId = generateIdempotencyKey('gar');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'auto_garage',
      operationType: prevSnap ? 'edit' : 'create',
      businessId: garageCtx.businessId,
      branchId: activeBranchId,
      entityLabel: nextBay.name,
      summary: pickLocalizedText(language, prevSnap ? {
        fr: `Baie ${nextBay.name} modifiée`,
        en: `Workshop bay ${nextBay.name} updated`,
        ar: `تم تعديل منصة العمل ${nextBay.name}`,
      } : {
        fr: `Baie ${nextBay.name} ajoutée`,
        en: `Workshop bay ${nextBay.name} added`,
        ar: `تمت إضافة منصة العمل ${nextBay.name}`,
      }),
      undo: () => {
        if (prevSnap) {
          const prevCopy = cloneSnapshot(prevSnap);
          setBays((prev) => prev.map((b) => (b.id === prevCopy.id ? prevCopy : b)));
          trackGarageWrite('garage_bays', prevCopy.id, prevCopy.name, () =>
            garageService.upsertBay(prevCopy, garageCtx),
            { emitPillToast: true }
          );
        } else {
          setBays((prev) => prev.filter((b) => b.id !== nextSnap.id));
          trackGarageWrite('garage_bays', nextSnap.id, nextSnap.name, () =>
            syncCoordinator.softDeleteRow('garage_bays', nextSnap.id, currentStaffId).then((r) => r.success),
            { emitPillToast: true }
          );
        }
      },
      redo: () => {
        const re = cloneSnapshot(nextSnap);
        setBays((prev) =>
          prev.some((b) => b.id === re.id) ? prev.map((b) => (b.id === re.id ? re : b)) : [...prev, re]
        );
        trackGarageWrite('garage_bays', re.id, re.name, () =>
          prevSnap
            ? garageService.upsertBay(re, garageCtx)
            : syncCoordinator
                .restoreRow('garage_bays', re.id, currentStaffId)
                .then(() => garageService.upsertBay(re, garageCtx)),
          { emitPillToast: true }
        );
      },
    });
    trackGarageWrite('garage_bays', nextBay.id, nextBay.name, () => garageService.upsertBay(nextBay, garageCtx), {
      opId,
      undoEntryId: undoEntry?.id,
    });
    return nextBay;
  };

  const deleteGarageBay = (bayId: string) => {
    const idx = latestRef.current.bays.findIndex((b) => b.id === bayId);
    const existing = idx >= 0 ? cloneSnapshot(latestRef.current.bays[idx]) : null;
    setBays((prev) => prev.filter((b) => b.id !== bayId));
    const opId = generateIdempotencyKey('gar');
    let undoEntryId: string | undefined;
    if (existing) {
      const undoEntry = registerUndoEntry({
        opId,
        syncStatus: 'saving',
        vertical: 'auto_garage',
        operationType: 'delete',
        businessId: garageCtx.businessId,
        branchId: activeBranchId,
        entityLabel: existing.name,
        summary: pickLocalizedText(language, {
          fr: `Baie ${existing.name} supprimée`,
          en: `Workshop bay ${existing.name} deleted`,
          ar: `تم حذف منصة العمل ${existing.name}`,
        }),
        undo: () => {
          restoreAt(setBays, existing, idx);
          trackGarageWrite(
            'garage_bays',
            existing.id,
            existing.name,
            () =>
              syncCoordinator
                .restoreRow('garage_bays', existing.id, currentStaffId)
                .then(() => garageService.upsertBay(cloneSnapshot(existing), garageCtx)),
            { emitPillToast: true }
          );
        },
        redo: () => {
          setBays((prev) => prev.filter((b) => b.id !== existing.id));
          trackGarageWrite(
            'garage_bays',
            existing.id,
            existing.name,
            () => syncCoordinator.softDeleteRow('garage_bays', existing.id, currentStaffId).then((r) => r.success),
            { emitPillToast: true }
          );
        },
      });
      undoEntryId = undoEntry?.id;
    }
    trackGarageWrite(
      'garage_bays',
      bayId,
      existing?.name || bayId,
      () => syncCoordinator.softDeleteRow('garage_bays', bayId, currentStaffId).then((r) => r.success),
      { opId, undoEntryId, emitPillToast: !existing }
    );
  };

  const upsertFlatRateCatalogItem = (
    input: Omit<FlatRateLaborItem, 'id' | 'branchId'> & { id?: string; branchId?: string }
  ): FlatRateLaborItem => {
    const existing = input.id ? latestRef.current.flatRateCatalog.find((f) => f.id === input.id) : undefined;
    const prevSnap = existing ? cloneSnapshot(existing) : null;
    const nextItem: FlatRateLaborItem = {
      ...(existing || {}),
      ...input,
      id:
        input.id ||
        (typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `fr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`),
      branchId: input.branchId || activeBranchId,
      standardHours: Number(input.standardHours || 1),
      hourlyRateDzd: Number(input.hourlyRateDzd || 2500),
      isActive: input.isActive !== undefined ? Boolean(input.isActive) : true,
    };
    const nextSnap = cloneSnapshot(nextItem);
    setFlatRateCatalog((prev) => {
      const idx = prev.findIndex((f) => f.id === nextItem.id);
      return idx >= 0 ? prev.map((f) => (f.id === nextItem.id ? nextItem : f)) : [nextItem, ...prev];
    });
    const opId = generateIdempotencyKey('gar');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'auto_garage',
      operationType: prevSnap ? 'edit' : 'create',
      businessId: garageCtx.businessId,
      branchId: activeBranchId,
      entityLabel: nextItem.label,
      summary: pickLocalizedText(language, prevSnap ? {
        fr: `Barème ${nextItem.code} modifié`,
        en: `Flat-rate ${nextItem.code} updated`,
        ar: `تم تعديل تعريفة ${nextItem.code}`,
      } : {
        fr: `Barème ${nextItem.code} ajouté`,
        en: `Flat-rate ${nextItem.code} added`,
        ar: `تمت إضافة تعريفة ${nextItem.code}`,
      }),
      undo: () => {
        if (prevSnap) {
          const prevCopy = cloneSnapshot(prevSnap);
          setFlatRateCatalog((prev) => prev.map((f) => (f.id === prevCopy.id ? prevCopy : f)));
          trackGarageWrite('garage_flat_rate_labor', prevCopy.id, prevCopy.label, () =>
            garageService.upsertFlatRateLabor(prevCopy, garageCtx),
            { emitPillToast: true }
          );
        } else {
          setFlatRateCatalog((prev) => prev.filter((f) => f.id !== nextSnap.id));
          trackGarageWrite('garage_flat_rate_labor', nextSnap.id, nextSnap.label, () =>
            syncCoordinator.softDeleteRow('garage_flat_rate_labor', nextSnap.id, currentStaffId).then((r) => r.success),
            { emitPillToast: true }
          );
        }
      },
      redo: () => {
        const re = cloneSnapshot(nextSnap);
        setFlatRateCatalog((prev) =>
          prev.some((f) => f.id === re.id) ? prev.map((f) => (f.id === re.id ? re : f)) : [re, ...prev]
        );
        trackGarageWrite('garage_flat_rate_labor', re.id, re.label, () =>
          prevSnap
            ? garageService.upsertFlatRateLabor(re, garageCtx)
            : syncCoordinator
                .restoreRow('garage_flat_rate_labor', re.id, currentStaffId)
                .then(() => garageService.upsertFlatRateLabor(re, garageCtx)),
          { emitPillToast: true }
        );
      },
    });
    trackGarageWrite(
      'garage_flat_rate_labor',
      nextItem.id,
      nextItem.label,
      () => garageService.upsertFlatRateLabor(nextItem, garageCtx),
      { opId, undoEntryId: undoEntry?.id }
    );
    return nextItem;
  };

  const deleteFlatRateCatalogItem = (itemId: string) => {
    const idx = latestRef.current.flatRateCatalog.findIndex((f) => f.id === itemId);
    const existing = idx >= 0 ? cloneSnapshot(latestRef.current.flatRateCatalog[idx]) : null;
    setFlatRateCatalog((prev) => prev.filter((f) => f.id !== itemId));
    const opId = generateIdempotencyKey('gar');
    let undoEntryId: string | undefined;
    if (existing) {
      const undoEntry = registerUndoEntry({
        opId,
        syncStatus: 'saving',
        vertical: 'auto_garage',
        operationType: 'delete',
        businessId: garageCtx.businessId,
        branchId: activeBranchId,
        entityLabel: existing.label,
        summary: pickLocalizedText(language, {
          fr: `Barème ${existing.code} supprimé`,
          en: `Flat-rate ${existing.code} deleted`,
          ar: `تم حذف تعريفة ${existing.code}`,
        }),
        undo: () => {
          restoreAt(setFlatRateCatalog, existing, idx);
          trackGarageWrite(
            'garage_flat_rate_labor',
            existing.id,
            existing.label,
            () =>
              syncCoordinator
                .restoreRow('garage_flat_rate_labor', existing.id, currentStaffId)
                .then(() => garageService.upsertFlatRateLabor(cloneSnapshot(existing), garageCtx)),
            { emitPillToast: true }
          );
        },
        redo: () => {
          setFlatRateCatalog((prev) => prev.filter((f) => f.id !== existing.id));
          trackGarageWrite(
            'garage_flat_rate_labor',
            existing.id,
            existing.label,
            () =>
              syncCoordinator.softDeleteRow('garage_flat_rate_labor', existing.id, currentStaffId).then((r) => r.success),
            { emitPillToast: true }
          );
        },
      });
      undoEntryId = undoEntry?.id;
    }
    trackGarageWrite(
      'garage_flat_rate_labor',
      itemId,
      existing?.label || itemId,
      () => syncCoordinator.softDeleteRow('garage_flat_rate_labor', itemId, currentStaffId).then((r) => r.success),
      { opId, undoEntryId, emitPillToast: !existing }
    );
  };

  const upsertDetailingPackage = (
    input: Omit<DetailingPackage, 'id' | 'branchId'> & { id?: string; branchId?: string }
  ): DetailingPackage => {
    const existing = input.id ? latestRef.current.detailingPackages.find((p) => p.id === input.id) : undefined;
    const prevSnap = existing ? cloneSnapshot(existing) : null;
    const nextPkg: DetailingPackage = {
      ...(existing || {}),
      ...input,
      id:
        input.id ||
        (typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `det_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`),
      branchId: input.branchId || activeBranchId,
      durationMinutes: Number(input.durationMinutes || 120),
      priceDzd: Number(input.priceDzd || 0),
      includedSteps: Array.isArray(input.includedSteps) ? input.includedSteps : [],
      isActive: input.isActive !== undefined ? Boolean(input.isActive) : true,
    };
    const nextSnap = cloneSnapshot(nextPkg);
    setDetailingPackages((prev) => {
      const idx = prev.findIndex((p) => p.id === nextPkg.id);
      return idx >= 0 ? prev.map((p) => (p.id === nextPkg.id ? nextPkg : p)) : [nextPkg, ...prev];
    });
    const opId = generateIdempotencyKey('gar');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'auto_garage',
      operationType: prevSnap ? 'edit' : 'create',
      businessId: garageCtx.businessId,
      branchId: activeBranchId,
      entityLabel: nextPkg.name,
      summary: pickLocalizedText(language, prevSnap ? {
        fr: `Forfait detailing ${nextPkg.code} modifié`,
        en: `Detailing package ${nextPkg.code} updated`,
        ar: `تم تعديل باقة التلميع ${nextPkg.code}`,
      } : {
        fr: `Forfait detailing ${nextPkg.code} ajouté`,
        en: `Detailing package ${nextPkg.code} added`,
        ar: `تمت إضافة باقة التلميع ${nextPkg.code}`,
      }),
      undo: () => {
        if (prevSnap) {
          const prevCopy = cloneSnapshot(prevSnap);
          setDetailingPackages((prev) => prev.map((p) => (p.id === prevCopy.id ? prevCopy : p)));
          trackGarageWrite('garage_detailing_packages', prevCopy.id, prevCopy.name, () =>
            garageService.upsertDetailingPackage(prevCopy, garageCtx),
            { emitPillToast: true }
          );
        } else {
          setDetailingPackages((prev) => prev.filter((p) => p.id !== nextSnap.id));
          trackGarageWrite('garage_detailing_packages', nextSnap.id, nextSnap.name, () =>
            syncCoordinator.softDeleteRow('garage_detailing_packages', nextSnap.id, currentStaffId).then((r) => r.success),
            { emitPillToast: true }
          );
        }
      },
      redo: () => {
        const re = cloneSnapshot(nextSnap);
        setDetailingPackages((prev) =>
          prev.some((p) => p.id === re.id) ? prev.map((p) => (p.id === re.id ? re : p)) : [re, ...prev]
        );
        trackGarageWrite('garage_detailing_packages', re.id, re.name, () =>
          prevSnap
            ? garageService.upsertDetailingPackage(re, garageCtx)
            : syncCoordinator
                .restoreRow('garage_detailing_packages', re.id, currentStaffId)
                .then(() => garageService.upsertDetailingPackage(re, garageCtx)),
          { emitPillToast: true }
        );
      },
    });
    trackGarageWrite(
      'garage_detailing_packages',
      nextPkg.id,
      nextPkg.name,
      () => garageService.upsertDetailingPackage(nextPkg, garageCtx),
      { opId, undoEntryId: undoEntry?.id }
    );
    return nextPkg;
  };

  const deleteDetailingPackage = (pkgId: string) => {
    const idx = latestRef.current.detailingPackages.findIndex((p) => p.id === pkgId);
    const existing = idx >= 0 ? cloneSnapshot(latestRef.current.detailingPackages[idx]) : null;
    setDetailingPackages((prev) => prev.filter((p) => p.id !== pkgId));
    const opId = generateIdempotencyKey('gar');
    let undoEntryId: string | undefined;
    if (existing) {
      const undoEntry = registerUndoEntry({
        opId,
        syncStatus: 'saving',
        vertical: 'auto_garage',
        operationType: 'delete',
        businessId: garageCtx.businessId,
        branchId: activeBranchId,
        entityLabel: existing.name,
        summary: pickLocalizedText(language, {
          fr: `Forfait ${existing.name} supprimé`,
          en: `Detailing package ${existing.name} deleted`,
          ar: `تم حذف باقة التلميع ${existing.name}`,
        }),
        undo: () => {
          restoreAt(setDetailingPackages, existing, idx);
          trackGarageWrite(
            'garage_detailing_packages',
            existing.id,
            existing.name,
            () =>
              syncCoordinator
                .restoreRow('garage_detailing_packages', existing.id, currentStaffId)
                .then(() => garageService.upsertDetailingPackage(cloneSnapshot(existing), garageCtx)),
            { emitPillToast: true }
          );
        },
        redo: () => {
          setDetailingPackages((prev) => prev.filter((p) => p.id !== existing.id));
          trackGarageWrite(
            'garage_detailing_packages',
            existing.id,
            existing.name,
            () =>
              syncCoordinator
                .softDeleteRow('garage_detailing_packages', existing.id, currentStaffId)
                .then((r) => r.success),
            { emitPillToast: true }
          );
        },
      });
      undoEntryId = undoEntry?.id;
    }
    trackGarageWrite(
      'garage_detailing_packages',
      pkgId,
      existing?.name || pkgId,
      () => syncCoordinator.softDeleteRow('garage_detailing_packages', pkgId, currentStaffId).then((r) => r.success),
      { opId, undoEntryId, emitPillToast: !existing }
    );
  };

  const scopedOrders = useMemo(() => orders.filter(belongsToActiveBranch), [orders, belongsToActiveBranch]);
  const scopedVehicles = useMemo(() => vehicles.filter(belongsToActiveBranch), [vehicles, belongsToActiveBranch]);
  const scopedParts = useMemo(() => parts.filter(belongsToActiveBranch), [parts, belongsToActiveBranch]);
  const scopedBays = useMemo(() => bays.filter(belongsToActiveBranch), [bays, belongsToActiveBranch]);
  const scopedFleets = useMemo(() => fleets.filter(belongsToActiveBranch), [fleets, belongsToActiveBranch]);
  const scopedInvoices = useMemo(() => invoices.filter(belongsToActiveBranch), [invoices, belongsToActiveBranch]);
  const scopedCashClosures = useMemo(() => cashClosures.filter(belongsToActiveBranch), [cashClosures, belongsToActiveBranch]);
  const scopedSuppliers = useMemo(() => suppliers.filter(belongsToActiveBranch), [suppliers, belongsToActiveBranch]);
  const scopedPurchaseOrders = useMemo(() => purchaseOrders.filter(belongsToActiveBranch), [purchaseOrders, belongsToActiveBranch]);
  const scopedFlatRateCatalog = useMemo(() => flatRateCatalog.filter(belongsToActiveBranch), [flatRateCatalog, belongsToActiveBranch]);
  const scopedTimeLogs = useMemo(() => timeLogs.filter(belongsToActiveBranch), [timeLogs, belongsToActiveBranch]);
  const scopedClaims = useMemo(() => claims.filter(belongsToActiveBranch), [claims, belongsToActiveBranch]);
  const scopedInspectionPvs = useMemo(() => inspectionPvs.filter(belongsToActiveBranch), [inspectionPvs, belongsToActiveBranch]);
  const scopedDetailingPackages = useMemo(() => detailingPackages.filter(belongsToActiveBranch), [detailingPackages, belongsToActiveBranch]);
  const scopedTireStorage = useMemo(() => tireStorage.filter(belongsToActiveBranch), [tireStorage, belongsToActiveBranch]);
  const scopedTechCommissions = useMemo(
    () => (techCommissions || []).filter((c) => (c.branchId || 'branch_garage_main') === activeBranchId),
    [techCommissions, activeBranchId]
  );

  return guardCategoryHookApi({
    category: 'auto_garage',
    getPermissionState: () => buildPermissionStateFromAppState(getGlobalState()),
    onBlocked: () => {
      const st = getGlobalState();
      const msg = getAuditorBlockedMessage(st.language);
      atriumActions.showToast({ type: 'error', title: msg.title, message: msg.message, category: 'auto_garage' });
    },
    api: {
      orders: scopedOrders,
      vehicles: scopedVehicles,
      parts: scopedParts,
      bays: scopedBays,
      fleets: scopedFleets,
      invoices: scopedInvoices,
      cashClosures: scopedCashClosures,
      suppliers: scopedSuppliers,
      purchaseOrders: scopedPurchaseOrders,
      flatRateCatalog: scopedFlatRateCatalog,
      timeLogs: scopedTimeLogs,
      techCommissions: scopedTechCommissions,
      claims: scopedClaims,
      inspectionPvs: scopedInspectionPvs,
      detailingPackages: scopedDetailingPackages,
      tireStorage: scopedTireStorage,
      addOrder,
      updateOrder,
      deleteOrder,
      updateOrderStatus,
      assignBayToOrder,
      releaseBay,
      addVehicle,
      updateVehicle,
      deleteVehicle,
      transferVehicleOwner,
      addPart,
      updatePart,
      deletePart,
      requisitionPartToOrder,
      addSupplier,
      createPurchaseOrder,
      receivePurchaseOrderWithBl,
      approveWorkOrderEstimate,
      attachEstimatePhoto,
      removeEstimatePhoto,
      addFlatRateLaborLine,
      startWorkOrderTimer,
      stopWorkOrderTimer,
      applyDetailingPackage,
      upsertInsuranceClaim,
      createInspectionPv,
      upsertTireStorageEntry,
      reopenInvoicedWorkOrder,
      addFleet,
      updateFleet,
      deleteFleet,
      createInvoice,
      markInvoicePaid,
      closeCashRegisterZ,
      upsertGarageBay,
      deleteGarageBay,
      upsertFlatRateCatalogItem,
      deleteFlatRateCatalogItem,
      upsertDetailingPackage,
      deleteDetailingPackage,
      resetGarageDemoData,
    },
  });
};
