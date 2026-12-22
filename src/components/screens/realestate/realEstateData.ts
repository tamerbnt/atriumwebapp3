import { useMemo, useCallback, useEffect, useRef } from 'react';
import {
  RealEstateProperty,
  RealEstateLease,
  RealEstateInspection,
  RealEstateMandate,
  RentalQuittanceRecord,
  BonDeVisiteRecord,
  BuyerDemandProfile,
  RealEstateSaleDeal,
  RealEstateSaleStage,
  RealEstateOwnerLedgerEntry,
  RealEstateMaintenanceTicket,
  SyndicBuilding,
  SyndicFundCall,
  SyndicAssembly,
  DevProgram,
  DevLot,
  StudentHousingBed,
  VacationRentalStay,
} from '../../../types';
import { computeRentalTimbreFiscal, calculateMandateCommission } from '../../../utils/realEstateRules';
import {
  allocatePartialRentPayment,
  applyLeaseIndexation,
  checkVacationStayOverlap,
  createMaintenanceOwnerDebitEntry,
  formatRealEstateSequentialCode,
  renewLeaseContract,
  transitionSaleDealStage,
} from '../../../utils/realEstateDepth';
import { atriumActions, getGlobalState, selectCurrentBusinessConfigFromState, showToast, useAtriumSelector } from '../../../services/store';
import { buildPermissionStateFromAppState, getAuditorBlockedMessage, guardCategoryHookApi } from '../../../utils/auditorGuard';
import { dzdToCentimes } from '../../../utils/money';
import { emitGuideAction } from '../../../guide/guideStore';
import {
  cloneSnapshot,
  pickLocalizedText,
  registerUndoEntry,
} from '../../../services/undoEngine';
import {
  isSupabaseConfigured,
  realEstateService,
  realtimeService,
  syncCoordinator,
  subscribeConcurrencyResolutions,
  runWithConcurrency,
} from '../../../lib/supabase/index';
import { generateIdempotencyKey } from '../../../lib/supabase/offlineQueue';
import { isDemoModeEnabled, requireActorStaffId, requireTenantAccountId } from '../../../lib/supabase/tenantContext';
import { DEMO_SEED_ACCOUNT_ID, DEMO_SEED_STAFF_ID } from '../../../services/seedData';
import { createCollectionContract, runTrackedSyncWrite } from '../../../lib/dataAccessContract';
import {
  hydrateUnifiedSliceFromRemote,
  pruneUnifiedBranchSlice,
  registerUnifiedCategoryHydrator,
  useUnifiedBranchSlice,
} from '../../../lib/unifiedCategoryStore';
import { isPhase2_5TableQuarantined } from '../../../config/featureFlags';

export const INITIAL_PROPERTIES: RealEstateProperty[] = [];
export const INITIAL_MANDATES: RealEstateMandate[] = [];
export const INITIAL_LEASES: RealEstateLease[] = [];
export const INITIAL_QUITTANCES: RentalQuittanceRecord[] = [];
export const INITIAL_VISITS: BonDeVisiteRecord[] = [];
export const INITIAL_INSPECTIONS: RealEstateInspection[] = [];
export const INITIAL_BUYERS: BuyerDemandProfile[] = [];
export const INITIAL_SALE_DEALS: RealEstateSaleDeal[] = [];
export const INITIAL_MAINTENANCE_TICKETS: RealEstateMaintenanceTicket[] = [];
export const INITIAL_OWNER_LEDGER: RealEstateOwnerLedgerEntry[] = [];

export const INITIAL_SYNDIC_BUILDINGS: SyndicBuilding[] = [];
export const INITIAL_SYNDIC_FUND_CALLS: SyndicFundCall[] = [];
export const INITIAL_SYNDIC_ASSEMBLIES: SyndicAssembly[] = [];
export const INITIAL_DEV_PROGRAMS: DevProgram[] = [];
export const INITIAL_DEV_LOTS: DevLot[] = [];
export const INITIAL_STUDENT_BEDS: StudentHousingBed[] = [];
export const INITIAL_VACATION_STAYS: VacationRentalStay[] = [];

// Register real_estate with the central Two-Tier Unified Sync Coordinator
registerUnifiedCategoryHydrator('real_estate', ({ branchId, updatedAfter, onlyTables }) => {
  const tier1Tasks: Array<() => Promise<void>> = [];
  const tier2Tasks: Array<() => Promise<void>> = [];
  const should = (tbl: string) => !onlyTables || onlyTables.has(tbl);

  if (should('re_properties')) {
    tier1Tasks.push(async () => {
      const rows = await realEstateService.fetchProperties(branchId, updatedAfter);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'properties', rows as RealEstateProperty[], {
          legacyLocalStorageKey: 'atrium_realestate_props_v2',
        });
      }
    });
  }
  if (should('re_mandates')) {
    tier1Tasks.push(async () => {
      const rows = await realEstateService.fetchMandates(branchId, updatedAfter);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'mandates', rows as RealEstateMandate[], {
          legacyLocalStorageKey: 'atrium_realestate_mandates_v2',
        });
      }
    });
  }
  if (should('re_leases')) {
    tier1Tasks.push(async () => {
      const rows = await realEstateService.fetchLeases(branchId, updatedAfter);
      if (Array.isArray(rows) && rows.length > 0) {
        const next = hydrateUnifiedSliceFromRemote(branchId, 'leases', rows as RealEstateLease[], {
          legacyLocalStorageKey: 'atrium_realestate_leases_v2',
        });
        atriumActions.syncGroupBEntities({ reLeases: next }, branchId);
      }
    });
  }
  if (should('re_rent_schedules')) {
    tier1Tasks.push(async () => {
      const rows = await realEstateService.fetchQuittances(branchId, updatedAfter);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'quittances', rows as RentalQuittanceRecord[], {
          legacyLocalStorageKey: 'atrium_realestate_quittances_v2',
        });
      }
    });
  }
  if (should('re_visits')) {
    tier2Tasks.push(async () => {
      const rows = await realEstateService.fetchBonsDeVisite(branchId, updatedAfter);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'visits', rows as BonDeVisiteRecord[], {
          legacyLocalStorageKey: 'atrium_realestate_visits_v2',
        });
      }
    });
  }
  if (should('re_inspections')) {
    tier2Tasks.push(async () => {
      const rows = await realEstateService.fetchInspections(branchId, updatedAfter);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'inspections', rows as RealEstateInspection[], {
          legacyLocalStorageKey: 'atrium_realestate_inspections_v2',
        });
      }
    });
  }
  if (should('re_leads')) {
    tier2Tasks.push(async () => {
      const rows = await realEstateService.fetchBuyerDemands(branchId, updatedAfter);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'buyers', rows as BuyerDemandProfile[], {
          legacyLocalStorageKey: 'atrium_realestate_buyers_v2',
        });
      }
    });
  }
  if (should('re_sales')) {
    tier2Tasks.push(async () => {
      const rows = await realEstateService.fetchSaleDeals(branchId, updatedAfter);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'saleDeals', rows as RealEstateSaleDeal[], {
          legacyLocalStorageKey: 'atrium_realestate_sales_v2',
        });
      }
    });
  }
  if (should('re_owner_ledger')) {
    tier2Tasks.push(async () => {
      const rows = await realEstateService.fetchOwnerLedger(branchId, updatedAfter);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'ownerLedger', rows as RealEstateOwnerLedgerEntry[], {
          legacyLocalStorageKey: 'atrium_realestate_owner_ledger_v2',
        });
      }
    });
  }
  if (should('re_maintenance_tickets') && !isPhase2_5TableQuarantined('re_maintenance_tickets')) {
    tier2Tasks.push(async () => {
      const rows = await realEstateService.fetchMaintenanceTickets(branchId, updatedAfter);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'maintenanceTickets', rows as RealEstateMaintenanceTicket[], {
          legacyLocalStorageKey: 'atrium_realestate_maintenance_v2',
        });
      }
    });
  }
  if (should('re_syndic_buildings') && !isPhase2_5TableQuarantined('re_syndic_buildings')) {
    tier2Tasks.push(async () => {
      const rows = await realEstateService.fetchSyndicBuildings(branchId);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'syndicBuildings', rows as SyndicBuilding[], {
          legacyLocalStorageKey: 'atrium_realestate_syndic_buildings_v2',
        });
      }
    });
  }
  if (should('re_syndic_fund_calls') && !isPhase2_5TableQuarantined('re_syndic_fund_calls')) {
    tier2Tasks.push(async () => {
      const rows = await realEstateService.fetchSyndicFundCalls(branchId);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'syndicFundCalls', rows as SyndicFundCall[], {
          legacyLocalStorageKey: 'atrium_realestate_syndic_calls_v2',
        });
      }
    });
  }
  if (should('re_syndic_assemblies') && !isPhase2_5TableQuarantined('re_syndic_assemblies')) {
    tier2Tasks.push(async () => {
      const rows = await realEstateService.fetchSyndicAssemblies(branchId);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'syndicAssemblies', rows as SyndicAssembly[], {
          legacyLocalStorageKey: 'atrium_realestate_syndic_assemblies_v2',
        });
      }
    });
  }
  if (should('re_dev_programs') && !isPhase2_5TableQuarantined('re_dev_programs')) {
    tier2Tasks.push(async () => {
      const rows = await realEstateService.fetchDevPrograms(branchId);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'devPrograms', rows as DevProgram[], {
          legacyLocalStorageKey: 'atrium_realestate_dev_programs_v2',
        });
      }
    });
  }
  if (should('re_dev_lots') && !isPhase2_5TableQuarantined('re_dev_lots')) {
    tier2Tasks.push(async () => {
      const rows = await realEstateService.fetchDevLots(branchId);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'devLots', rows as DevLot[], {
          legacyLocalStorageKey: 'atrium_realestate_dev_lots_v2',
        });
      }
    });
  }
  if (should('re_student_beds') && !isPhase2_5TableQuarantined('re_student_beds')) {
    tier2Tasks.push(async () => {
      const rows = await realEstateService.fetchStudentBeds(branchId);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'studentBeds', rows as StudentHousingBed[], {
          legacyLocalStorageKey: 'atrium_realestate_student_beds_v2',
        });
      }
    });
  }
  if (should('re_vacation_stays') && !isPhase2_5TableQuarantined('re_vacation_stays')) {
    tier2Tasks.push(async () => {
      const rows = await realEstateService.fetchVacationStays(branchId);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'vacationStays', rows as VacationRentalStay[], {
          legacyLocalStorageKey: 'atrium_realestate_vacation_stays_v2',
        });
      }
    });
  }

  return { tier1Tasks, tier2Tasks };
});

export const useRealEstateData = () => {
  const currentBranchId = useAtriumSelector((s) => s.currentBranchId);
  const currentBusinessId = useAtriumSelector((s) => s.currentBusinessId);
  const currentAccountId = useAtriumSelector((s) => s.account.id);
  const currentStaffId = useAtriumSelector((s) => s.currentUser.id);
  const language = useAtriumSelector((s) => s.language);
  const activeBranchId = currentBranchId || 'branch_realestate_main';
  const activeBusinessId = currentBusinessId || 'biz_realestate';
  const belongsToActiveBranch = useCallback(
    (item: { branchId?: string; facilityId?: string }) =>
      (item.branchId || item.facilityId || 'branch_realestate_main') === activeBranchId,
    [activeBranchId]
  );
  const withBranch = <T extends object>(item: T): T =>
    ({
      ...item,
      branchId: (item as { branchId?: string }).branchId || activeBranchId,
      businessId: (item as { businessId?: string }).businessId || currentBusinessId || 'biz_realestate',
      accountId:
        (item as { accountId?: string }).accountId ||
        currentAccountId ||
        '',
    }) as T;

  const [properties, setProperties] = useUnifiedBranchSlice<RealEstateProperty[]>(
    'properties',
    activeBranchId,
    [],
    'atrium_realestate_props_v2'
  );
  const [mandates, setMandates] = useUnifiedBranchSlice<RealEstateMandate[]>(
    'mandates',
    activeBranchId,
    [],
    'atrium_realestate_mandates_v2'
  );
  const [leases, setLeases] = useUnifiedBranchSlice<RealEstateLease[]>(
    'leases',
    activeBranchId,
    [],
    'atrium_realestate_leases_v2'
  );
  const [quittances, setQuittances] = useUnifiedBranchSlice<RentalQuittanceRecord[]>(
    'quittances',
    activeBranchId,
    [],
    'atrium_realestate_quittances_v2'
  );
  const [visits, setVisits] = useUnifiedBranchSlice<BonDeVisiteRecord[]>(
    'visits',
    activeBranchId,
    [],
    'atrium_realestate_visits_v2'
  );
  const [inspections, setInspections] = useUnifiedBranchSlice<RealEstateInspection[]>(
    'inspections',
    activeBranchId,
    [],
    'atrium_realestate_inspections_v2'
  );
  const [buyers, setBuyers] = useUnifiedBranchSlice<BuyerDemandProfile[]>(
    'buyers',
    activeBranchId,
    [],
    'atrium_realestate_buyers_v2'
  );
  const [saleDeals, setSaleDeals] = useUnifiedBranchSlice<RealEstateSaleDeal[]>(
    'saleDeals',
    activeBranchId,
    [],
    'atrium_realestate_sales_v2'
  );
  const [ownerLedger, setOwnerLedger] = useUnifiedBranchSlice<RealEstateOwnerLedgerEntry[]>(
    'ownerLedger',
    activeBranchId,
    [],
    'atrium_realestate_owner_ledger_v2'
  );
  const [maintenanceTickets, setMaintenanceTickets] = useUnifiedBranchSlice<RealEstateMaintenanceTicket[]>(
    'maintenanceTickets',
    activeBranchId,
    [],
    'atrium_realestate_maintenance_v2'
  );
  const [syndicBuildings, setSyndicBuildings] = useUnifiedBranchSlice<SyndicBuilding[]>(
    'syndicBuildings',
    activeBranchId,
    [],
    'atrium_realestate_syndic_buildings_v2'
  );
  const [syndicFundCalls, setSyndicFundCalls] = useUnifiedBranchSlice<SyndicFundCall[]>(
    'syndicFundCalls',
    activeBranchId,
    [],
    'atrium_realestate_syndic_calls_v2'
  );
  const [syndicAssemblies, setSyndicAssemblies] = useUnifiedBranchSlice<SyndicAssembly[]>(
    'syndicAssemblies',
    activeBranchId,
    [],
    'atrium_realestate_syndic_assemblies_v2'
  );
  const [devPrograms, setDevPrograms] = useUnifiedBranchSlice<DevProgram[]>(
    'devPrograms',
    activeBranchId,
    [],
    'atrium_realestate_dev_programs_v2'
  );
  const [devLots, setDevLots] = useUnifiedBranchSlice<DevLot[]>(
    'devLots',
    activeBranchId,
    [],
    'atrium_realestate_dev_lots_v2'
  );
  const [studentBeds, setStudentBeds] = useUnifiedBranchSlice<StudentHousingBed[]>(
    'studentBeds',
    activeBranchId,
    [],
    'atrium_realestate_student_beds_v2'
  );
  const [vacationStays, setVacationStays] = useUnifiedBranchSlice<VacationRentalStay[]>(
    'vacationStays',
    activeBranchId,
    [],
    'atrium_realestate_vacation_stays_v2'
  );

  const trackRealEstateWrite = useCallback(
    <TResult,>(
      table: string,
      recordId: string,
      entityLabel: string,
      write: () => Promise<TResult>,
      opts?: { opId?: string; undoEntryId?: string; emitPillToast?: boolean; pillTitle?: string }
    ) =>
      runTrackedSyncWrite<TResult>({
        branchId: activeBranchId,
        category: 'real_estate',
        vertical: 'real_estate',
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
    atriumActions.syncGroupBEntities({ reLeases: leases }, activeBranchId);
  }, [leases, activeBranchId]);

  // Unified category hydration fallback (zero duplicate fetch when switchFacility already synced)
  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    void atriumActions.ensureCategoryHydrated(activeBranchId, 'real_estate');
  }, [activeBranchId]);

  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    let cancelled = false;
    const watchedTables = [
      're_properties',
      're_mandates',
      're_leases',
      're_rent_schedules',
      're_visits',
      're_inspections',
      're_leads',
      're_sales',
      're_owner_ledger',
      're_maintenance_tickets',
      're_syndic_buildings',
      're_syndic_fund_calls',
      're_syndic_assemblies',
      're_dev_programs',
      're_dev_lots',
      're_student_beds',
      're_vacation_stays',
      're_agent_commissions',
    ].filter((tbl) => !isPhase2_5TableQuarantined(tbl));

    return realtimeService.subscribeTableChanges(watchedTables, (changedTables, deletedIdsByTable) => {
      const prune = (table: string, sliceKey: string) => {
        const ids = deletedIdsByTable[table];
        if (!ids || ids.length === 0) return;
        pruneUnifiedBranchSlice(activeBranchId, sliceKey, ids);
      };

      prune('re_properties', 'properties');
      prune('re_mandates', 'mandates');
      prune('re_leases', 'leases');
      prune('re_rent_schedules', 'quittances');
      prune('re_visits', 'visits');
      prune('re_inspections', 'inspections');
      prune('re_leads', 'buyers');
      prune('re_sales', 'saleDeals');
      prune('re_owner_ledger', 'ownerLedger');
      prune('re_maintenance_tickets', 'maintenanceTickets');
      prune('re_syndic_buildings', 'syndicBuildings');
      prune('re_syndic_fund_calls', 'syndicFundCalls');
      prune('re_syndic_assemblies', 'syndicAssemblies');
      prune('re_dev_programs', 'devPrograms');
      prune('re_dev_lots', 'devLots');
      prune('re_student_beds', 'studentBeds');
      prune('re_vacation_stays', 'vacationStays');

      const changedSet = new Set(changedTables);
      const tasks: Array<() => Promise<void>> = [];

      const queueRefresh = <T extends { id: string }>(
        table: string,
        sliceKey: string,
        fetcher: (branchId: string) => Promise<T[]>
      ) => {
        if (!changedSet.has(table)) return;
        tasks.push(async () => {
          const rows = await fetcher(activeBranchId);
          if (!cancelled && Array.isArray(rows) && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, sliceKey, rows);
          }
        });
      };

      queueRefresh('re_properties', 'properties', realEstateService.fetchProperties);
      queueRefresh('re_mandates', 'mandates', realEstateService.fetchMandates);
      queueRefresh('re_leases', 'leases', realEstateService.fetchLeases);
      queueRefresh('re_rent_schedules', 'quittances', realEstateService.fetchQuittances);
      queueRefresh('re_visits', 'visits', realEstateService.fetchBonsDeVisite);
      queueRefresh('re_inspections', 'inspections', realEstateService.fetchInspections);
      queueRefresh('re_leads', 'buyers', realEstateService.fetchBuyerDemands);
      queueRefresh('re_sales', 'saleDeals', realEstateService.fetchSaleDeals);
      queueRefresh('re_owner_ledger', 'ownerLedger', realEstateService.fetchOwnerLedger);
      queueRefresh('re_maintenance_tickets', 'maintenanceTickets', realEstateService.fetchMaintenanceTickets);
      queueRefresh('re_syndic_buildings', 'syndicBuildings', realEstateService.fetchSyndicBuildings);
      queueRefresh('re_syndic_fund_calls', 'syndicFundCalls', realEstateService.fetchSyndicFundCalls);
      queueRefresh('re_syndic_assemblies', 'syndicAssemblies', realEstateService.fetchSyndicAssemblies);
      queueRefresh('re_dev_programs', 'devPrograms', realEstateService.fetchDevPrograms);
      queueRefresh('re_dev_lots', 'devLots', realEstateService.fetchDevLots);
      queueRefresh('re_student_beds', 'studentBeds', realEstateService.fetchStudentBeds);
      queueRefresh('re_vacation_stays', 'vacationStays', realEstateService.fetchVacationStays);
      if (changedSet.has('re_agent_commissions') || (deletedIdsByTable['re_agent_commissions']?.length || 0) > 0) {
        tasks.push(async () => {
          const rows = await realEstateService.fetchAgentCommissions(activeBranchId);
          if (!cancelled && Array.isArray(rows)) {
            atriumActions.syncRealEstateAgentCommissionsFromRemote(rows, activeBranchId);
          }
        });
      }

      if (tasks.length > 0) {
        void syncCoordinator.runSingleFlight(
          `realestate:rt:${activeBranchId}:${[...changedSet].sort().join(',')}`,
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
      const refreshOn = <T extends { id: string }>(
        table: string,
        sliceKey: string,
        fetcher: (branchId: string) => Promise<T[]>
      ) => {
        if (evt.table !== table) return;
        tasks.push(async () => {
          const rows = await fetcher(activeBranchId);
          if (!cancelled && Array.isArray(rows) && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, sliceKey, rows);
          }
        });
      };
      refreshOn('re_properties', 'properties', realEstateService.fetchProperties);
      refreshOn('re_mandates', 'mandates', realEstateService.fetchMandates);
      refreshOn('re_leases', 'leases', realEstateService.fetchLeases);
      refreshOn('re_rent_schedules', 'quittances', realEstateService.fetchQuittances);
      refreshOn('re_visits', 'visits', realEstateService.fetchBonsDeVisite);
      refreshOn('re_inspections', 'inspections', realEstateService.fetchInspections);
      refreshOn('re_leads', 'buyers', realEstateService.fetchBuyerDemands);
      refreshOn('re_sales', 'saleDeals', realEstateService.fetchSaleDeals);
      refreshOn('re_owner_ledger', 'ownerLedger', realEstateService.fetchOwnerLedger);
      refreshOn('re_maintenance_tickets', 'maintenanceTickets', realEstateService.fetchMaintenanceTickets);

      if (tasks.length > 0) {
        void syncCoordinator.runSingleFlight(
          `realestate:res:${activeBranchId}:${evt.table}`,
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
    properties,
    mandates,
    leases,
    quittances,
    visits,
    inspections,
    buyers,
    saleDeals,
    ownerLedger,
    maintenanceTickets,
    syndicBuildings,
    syndicFundCalls,
    syndicAssemblies,
    devPrograms,
    devLots,
    studentBeds,
    vacationStays,
  });
  latestRef.current = {
    properties,
    mandates,
    leases,
    quittances,
    visits,
    inspections,
    buyers,
    saleDeals,
    ownerLedger,
    maintenanceTickets,
    syndicBuildings,
    syndicFundCalls,
    syndicAssemblies,
    devPrograms,
    devLots,
    studentBeds,
    vacationStays,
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

  // Operations
  const propertiesContract = useMemo(
    () =>
      createCollectionContract<RealEstateProperty>({
        table: 're_properties',
        vertical: 'real_estate',
        getItems: () => latestRef.current.properties,
        setItems: setProperties,
        scope: {
          getBusinessId: () => activeBusinessId,
          getBranchId: () => activeBranchId,
          getLanguage: () => language,
          getActorStaffId: () => currentStaffId,
          scopeItem: (entry) => withBranch(entry),
        },
        remote: {
          upsert: (entry) => realEstateService.upsertProperty(entry),
          softDelete: (id, actorId) => realEstateService.deleteProperty(id, actorId),
        },
      }),
    [activeBusinessId, activeBranchId, currentStaffId, language]
  );

  const addProperty = (prop: RealEstateProperty) => {
    emitGuideAction('re_add_property');
    void propertiesContract.create(prop, {
      entityLabel: prop.title,
      summary: {
        fr: `Bien "${prop.title}" ajouté`,
        en: `Property "${prop.title}" added`,
        ar: `تمت إضافة العقار "${prop.title}"`,
      },
    });
  };

  const updateProperty = (prop: RealEstateProperty) => {
    void propertiesContract.update(prop.id, prop, {
      entityLabel: prop.title,
      summary: {
        fr: `Bien "${prop.title}" modifié`,
        en: `Property "${prop.title}" updated`,
        ar: `تم تعديل العقار "${prop.title}"`,
      },
    });
  };

  const deleteProperty = (id: string) => {
    const existing = latestRef.current.properties.find((p) => p.id === id);
    void propertiesContract.delete(id, {
      entityLabel: existing?.title || id,
      summary: existing
        ? {
            fr: `Bien "${existing.title}" supprimé`,
            en: `Property "${existing.title}" deleted`,
            ar: `تم حذف العقار "${existing.title}"`,
          }
        : undefined,
    });
  };

  const addMandate = (mandate: RealEstateMandate) => {
    const scoped = withBranch(mandate);
    const snap = cloneSnapshot(scoped);
    setMandates((prev) => [scoped, ...prev]);
    emitGuideAction('re_create_mandate');

    const opId = generateIdempotencyKey('re');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'real_estate',
      operationType: 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: scoped.mandateNumber,
      summary: pickLocalizedText(language, {
        fr: `Mandat ${scoped.mandateNumber} créé`,
        en: `Mandate ${scoped.mandateNumber} created`,
        ar: `تم إنشاء التفويض ${scoped.mandateNumber}`,
      }),
      undo: () => {
        setMandates((prev) => prev.filter((m) => m.id !== snap.id));
        trackRealEstateWrite('re_mandates', snap.id, snap.mandateNumber, () =>
          realEstateService.deleteMandate(snap.id, currentStaffId),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setMandates((prev) => (prev.some((m) => m.id === re.id) ? prev : [re, ...prev]));
        trackRealEstateWrite('re_mandates', re.id, re.mandateNumber, () =>
          syncCoordinator
            .restoreRow('re_mandates', re.id, currentStaffId)
            .then(() => realEstateService.upsertMandate(re)),
          { emitPillToast: true }
        );
      },
    });
    trackRealEstateWrite('re_mandates', scoped.id, scoped.mandateNumber, () =>
      realEstateService.upsertMandate(scoped),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const updateMandate = (mandate: RealEstateMandate) => {
    const scoped = withBranch(mandate);
    const existing = latestRef.current.mandates.find((m) => m.id === mandate.id);
    const prevSnap = existing ? cloneSnapshot(existing) : null;
    const nextSnap = cloneSnapshot(scoped);
    setMandates((prev) => prev.map((m) => (m.id === mandate.id ? scoped : m)));

    const opId = generateIdempotencyKey('re');
    let undoEntryId: string | undefined;
    if (prevSnap) {
      const undoEntry = registerUndoEntry({
        opId,
        syncStatus: 'saving',
        vertical: 'real_estate',
        operationType: 'edit',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: nextSnap.mandateNumber,
        summary: pickLocalizedText(language, {
          fr: `Mandat ${nextSnap.mandateNumber} modifié`,
          en: `Mandate ${nextSnap.mandateNumber} updated`,
          ar: `تم تعديل التفويض ${nextSnap.mandateNumber}`,
        }),
        undo: () => {
          const prevCopy = cloneSnapshot(prevSnap);
          setMandates((prev) => prev.map((m) => (m.id === prevCopy.id ? prevCopy : m)));
          trackRealEstateWrite('re_mandates', prevCopy.id, prevCopy.mandateNumber, () =>
            realEstateService.upsertMandate(withBranch(prevCopy)),
            { emitPillToast: true }
          );
        },
        redo: () => {
          const nextCopy = cloneSnapshot(nextSnap);
          setMandates((prev) => prev.map((m) => (m.id === nextCopy.id ? nextCopy : m)));
          trackRealEstateWrite('re_mandates', nextCopy.id, nextCopy.mandateNumber, () =>
            realEstateService.upsertMandate(nextCopy),
            { emitPillToast: true }
          );
        },
      });
      undoEntryId = undoEntry?.id;
    }
    trackRealEstateWrite('re_mandates', scoped.id, scoped.mandateNumber, () =>
      realEstateService.upsertMandate(scoped),
      prevSnap ? { opId, undoEntryId } : { emitPillToast: true }
    );
  };

  const deleteMandate = (id: string) => {
    const idx = latestRef.current.mandates.findIndex((m) => m.id === id);
    const existing = idx >= 0 ? cloneSnapshot(latestRef.current.mandates[idx]) : null;
    setMandates((prev) => prev.filter((m) => m.id !== id));

    const opId = generateIdempotencyKey('re');
    let undoEntryId: string | undefined;
    if (existing) {
      const undoEntry = registerUndoEntry({
        opId,
        syncStatus: 'saving',
        vertical: 'real_estate',
        operationType: 'delete',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: existing.mandateNumber,
        summary: pickLocalizedText(language, {
          fr: `Mandat ${existing.mandateNumber} supprimé`,
          en: `Mandate ${existing.mandateNumber} deleted`,
          ar: `تم حذف التفويض ${existing.mandateNumber}`,
        }),
        undo: () => {
          restoreAt(setMandates, existing, idx);
          trackRealEstateWrite('re_mandates', existing.id, existing.mandateNumber, () =>
            syncCoordinator
              .restoreRow('re_mandates', existing.id, currentStaffId)
              .then(() => realEstateService.upsertMandate(withBranch(cloneSnapshot(existing)))),
            { emitPillToast: true }
          );
        },
        redo: () => {
          setMandates((prev) => prev.filter((m) => m.id !== existing.id));
          trackRealEstateWrite('re_mandates', existing.id, existing.mandateNumber, () =>
            realEstateService.deleteMandate(existing.id, currentStaffId),
            { emitPillToast: true }
          );
        },
      });
      undoEntryId = undoEntry?.id;
    }
    trackRealEstateWrite('re_mandates', id, existing?.mandateNumber || id, () =>
      realEstateService.deleteMandate(id, currentStaffId),
      existing ? { opId, undoEntryId } : { emitPillToast: true }
    );
  };

  const syncPropertyStatus = (
    propertyId: string | undefined,
    nextStatus: RealEstateProperty['status'],
    onlyIfCurrent?: RealEstateProperty['status']
  ) => {
    if (!propertyId) return;
    const existingProp = latestRef.current.properties.find((p) => p.id === propertyId);
    if (!existingProp || existingProp.status === nextStatus) return;
    if (onlyIfCurrent && existingProp.status !== onlyIfCurrent) return;
    const nextProp: RealEstateProperty = withBranch({
      ...existingProp,
      status: nextStatus,
      updatedAt: new Date().toISOString(),
    });
    setProperties((prev) => prev.map((p) => (p.id === nextProp.id ? nextProp : p)));
    trackRealEstateWrite('re_properties', nextProp.id, nextProp.title || nextProp.id, () =>
      realEstateService.upsertProperty(nextProp),
      { emitPillToast: false }
    );
  };

  const mapRePaymentMethod = (method?: string): 'cash' | 'cheque' | 'bank_transfer' => {
    const normalized = String(method || '').toLowerCase();
    if (normalized === 'cheque' || normalized === 'chèque') return 'cheque';
    if (normalized === 'virement' || normalized === 'baridimob' || normalized === 'bank_transfer') return 'bank_transfer';
    return 'cash';
  };

  const addLease = (lease: RealEstateLease) => {
    const scoped = withBranch(lease);
    const snap = cloneSnapshot(scoped);
    setLeases((prev) => [scoped, ...prev]);
    if (scoped.status === 'Active') {
      syncPropertyStatus(scoped.propertyId, 'Rented');
    }
    emitGuideAction('re_add_lease');

    const opId = generateIdempotencyKey('re');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'real_estate',
      operationType: 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: scoped.leaseNumber,
      summary: pickLocalizedText(language, {
        fr: `Bail ${scoped.leaseNumber} créé`,
        en: `Lease ${scoped.leaseNumber} created`,
        ar: `تم إنشاء عقد الإيجار ${scoped.leaseNumber}`,
      }),
      undo: () => {
        setLeases((prev) => prev.filter((l) => l.id !== snap.id));
        trackRealEstateWrite('re_leases', snap.id, snap.leaseNumber || snap.id, () =>
          realEstateService.deleteLease(snap.id, currentStaffId),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setLeases((prev) => (prev.some((l) => l.id === re.id) ? prev : [re, ...prev]));
        trackRealEstateWrite('re_leases', re.id, re.leaseNumber || re.id, () =>
          syncCoordinator
            .restoreRow('re_leases', re.id, currentStaffId)
            .then(() => realEstateService.upsertLease(re)),
          { emitPillToast: true }
        );
      },
    });
    trackRealEstateWrite('re_leases', scoped.id, scoped.leaseNumber || scoped.id, () =>
      realEstateService.upsertLease(scoped),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const updateLease = (lease: RealEstateLease) => {
    const scoped = withBranch(lease);
    const existing = latestRef.current.leases.find((l) => l.id === lease.id);
    const prevSnap = existing ? cloneSnapshot(existing) : null;
    const nextSnap = cloneSnapshot(scoped);
    setLeases((prev) => prev.map((l) => (l.id === lease.id ? scoped : l)));
    if (scoped.status === 'Active' && existing?.status !== 'Active') {
      syncPropertyStatus(scoped.propertyId, 'Rented');
    } else if (scoped.status !== 'Active' && existing?.status === 'Active') {
      const hasOtherActiveLease = latestRef.current.leases.some(
        (l) => l.id !== scoped.id && l.propertyId === scoped.propertyId && l.status === 'Active'
      );
      if (!hasOtherActiveLease) {
        syncPropertyStatus(scoped.propertyId, 'Available', 'Rented');
      }
    }

    const opId = generateIdempotencyKey('re');
    let undoEntryId: string | undefined;
    if (prevSnap) {
      const undoEntry = registerUndoEntry({
        opId,
        syncStatus: 'saving',
        vertical: 'real_estate',
        operationType: 'edit',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: nextSnap.leaseNumber,
        summary: pickLocalizedText(language, {
          fr: `Bail ${nextSnap.leaseNumber} modifié`,
          en: `Lease ${nextSnap.leaseNumber} updated`,
          ar: `تم تعديل عقد الإيجار ${nextSnap.leaseNumber}`,
        }),
        undo: () => {
          const prevCopy = cloneSnapshot(prevSnap);
          setLeases((prev) => prev.map((l) => (l.id === prevCopy.id ? prevCopy : l)));
          trackRealEstateWrite('re_leases', prevCopy.id, prevCopy.leaseNumber || prevCopy.id, () =>
            realEstateService.upsertLease(withBranch(prevCopy)),
            { emitPillToast: true }
          );
        },
        redo: () => {
          const nextCopy = cloneSnapshot(nextSnap);
          setLeases((prev) => prev.map((l) => (l.id === nextCopy.id ? nextCopy : l)));
          trackRealEstateWrite('re_leases', nextCopy.id, nextCopy.leaseNumber || nextCopy.id, () =>
            realEstateService.upsertLease(nextCopy),
            { emitPillToast: true }
          );
        },
      });
      undoEntryId = undoEntry?.id;
    }
    trackRealEstateWrite('re_leases', scoped.id, scoped.leaseNumber || scoped.id, () =>
      realEstateService.upsertLease(scoped),
      prevSnap ? { opId, undoEntryId } : { emitPillToast: true }
    );
  };

  const deleteLease = (id: string) => {
    const idx = latestRef.current.leases.findIndex((l) => l.id === id);
    const existing = idx >= 0 ? cloneSnapshot(latestRef.current.leases[idx]) : null;
    setLeases((prev) => prev.filter((l) => l.id !== id));

    const opId = generateIdempotencyKey('re');
    let undoEntryId: string | undefined;
    if (existing) {
      const undoEntry = registerUndoEntry({
        opId,
        syncStatus: 'saving',
        vertical: 'real_estate',
        operationType: 'delete',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: existing.leaseNumber,
        summary: pickLocalizedText(language, {
          fr: `Bail ${existing.leaseNumber} supprimé`,
          en: `Lease ${existing.leaseNumber} deleted`,
          ar: `تم حذف عقد الإيجار ${existing.leaseNumber}`,
        }),
        undo: () => {
          restoreAt(setLeases, existing, idx);
          trackRealEstateWrite('re_leases', existing.id, existing.leaseNumber || existing.id, () =>
            syncCoordinator
              .restoreRow('re_leases', existing.id, currentStaffId)
              .then(() => realEstateService.upsertLease(withBranch(cloneSnapshot(existing)))),
            { emitPillToast: true }
          );
        },
        redo: () => {
          setLeases((prev) => prev.filter((l) => l.id !== existing.id));
          trackRealEstateWrite('re_leases', existing.id, existing.leaseNumber || existing.id, () =>
            realEstateService.deleteLease(existing.id, currentStaffId),
            { emitPillToast: true }
          );
        },
      });
      undoEntryId = undoEntry?.id;
    }
    trackRealEstateWrite('re_leases', id, existing?.leaseNumber || id, () =>
      realEstateService.deleteLease(id, currentStaffId),
      existing ? { opId, undoEntryId } : { emitPillToast: true }
    );
  };

  const addQuittance = (quittance: RentalQuittanceRecord) => {
    const scoped = withBranch(quittance);

    // Bridge rent receipt to Unified Finance & SCF
    const collectedDzd = Number(scoped.totalCollectedDzd || scoped.paidAmountDzd || 0);
    if (collectedDzd > 0 && activeBusinessId && activeBranchId) {
      try {
        const lease = latestRef.current.leases.find((l) => l.id === scoped.leaseId);
        const mappedMethod = mapRePaymentMethod(scoped.paymentMethod);
        const paymentDate = (scoped.paymentDate || scoped.createdAt || new Date().toISOString()).slice(0, 10);
        const partyRes = atriumActions.ensurePartyForEntity({
          businessId: activeBusinessId,
          branchId: activeBranchId,
          sourceVertical: 'real_estate',
          entityType: 're_client',
          entityId: scoped.leaseId || scoped.id,
          partyKind: 'person',
          displayName: scoped.tenantName || 'Locataire',
          phone: lease?.tenantPhone,
        });
        const partyId = partyRes.party.id;
        const baseDzd = Number(scoped.amountDueDzd ?? (Number(scoped.rentAmountDzd || 0) + Number(scoped.chargesDzd || 0)));
        if (!scoped.unifiedDocumentId && baseDzd > 0) {
          const createdDoc = atriumActions.createUnifiedDocument({
            docType: 'facture',
            sourceVertical: 'real_estate',
            partyId,
            partyName: scoped.tenantName || 'Locataire',
            partyPhone: lease?.tenantPhone,
            docDate: paymentDate,
            paymentMethod: mappedMethod,
            isCashFiscalStampEnabled: Number(scoped.timbreFiscalDzd || 0) > 0,
            sourceEntityType: 're_quittance',
            sourceEntityId: scoped.id,
            items: [
              {
                description: `Quittance ${scoped.quittanceNumber} · ${scoped.propertyTitle} (${scoped.periodMonth}/${scoped.periodYear})`,
                isService: true,
                quantity: 1,
                unit: 'mois',
                unitPriceHt: baseDzd,
                tvaPercent: 0,
              },
            ],
            issueImmediately: true,
          });
          scoped.unifiedDocumentId = createdDoc.id;
        }
        if (!scoped.unifiedPaymentId) {
          const pay = atriumActions.recordUnifiedPayment({
            sourceVertical: 'real_estate',
            partyId,
            partyName: scoped.tenantName || 'Locataire',
            method: mappedMethod,
            direction: 'inflow',
            amountDzd: collectedDzd,
            paymentDate,
            allocations: scoped.unifiedDocumentId
              ? [{ documentId: scoped.unifiedDocumentId, requestedDzd: collectedDzd }]
              : [],
            idempotencyKey: `re_qtc_pay_${scoped.id}`,
          });
          if (pay?.id) scoped.unifiedPaymentId = pay.id;
        }
        if (!scoped.journalEntryId) {
          const activeCurrency = selectCurrentBusinessConfigFromState(getGlobalState())?.currency || 'DZD';
          const debitCentimes = dzdToCentimes(collectedDzd);
          const timbreCentimes = Math.min(debitCentimes, Math.max(0, dzdToCentimes(Number(scoped.timbreFiscalDzd || 0))));
          const principalCentimes = Math.max(0, debitCentimes - timbreCentimes);
          const commHtCentimes = Math.max(0, dzdToCentimes(Number(scoped.agencyCommissionFeeDzd || 0)));
          const commTvaCentimes = Math.max(0, dzdToCentimes(Number(scoped.agencyCommissionTvaDzd || 0)));
          const lines: Array<{
            accountCode: string;
            accountLabel: string;
            partyName: string;
            debitCentimes: number;
            creditCentimes: number;
          }> = [
            {
              accountCode: mappedMethod === 'cash' ? '531000' : '512000',
              accountLabel: mappedMethod === 'cash' ? 'Caisse' : 'Banque / Virement',
              partyName: scoped.tenantName || 'Locataire',
              debitCentimes,
              creditCentimes: 0,
            },
          ];
          if ((commHtCentimes > 0 || commTvaCentimes > 0) && commHtCentimes + commTvaCentimes <= principalCentimes) {
            const ownerCentimes = principalCentimes - commHtCentimes - commTvaCentimes;
            if (ownerCentimes > 0) {
              lines.push({
                accountCode: '467000',
                accountLabel: 'Compte bailleur — loyers à reverser',
                partyName: scoped.ownerName || 'Bailleur',
                debitCentimes: 0,
                creditCentimes: ownerCentimes,
              });
            }
            if (commHtCentimes > 0) {
              lines.push({
                accountCode: '706000',
                accountLabel: 'Honoraires gestion locative',
                partyName: scoped.ownerName || 'Bailleur',
                debitCentimes: 0,
                creditCentimes: commHtCentimes,
              });
            }
            if (commTvaCentimes > 0) {
              lines.push({
                accountCode: '445710',
                accountLabel: 'TVA collectée',
                partyName: scoped.ownerName || 'Bailleur',
                debitCentimes: 0,
                creditCentimes: commTvaCentimes,
              });
            }
          } else if (principalCentimes > 0) {
            lines.push({
              accountCode: '467000',
              accountLabel: 'Loyers encaissés',
              partyName: scoped.ownerName || scoped.tenantName || 'Bailleur',
              debitCentimes: 0,
              creditCentimes: principalCentimes,
            });
          }
          if (timbreCentimes > 0) {
            lines.push({
              accountCode: '447000',
              accountLabel: 'Droits de timbre perçus',
              partyName: scoped.tenantName || 'Locataire',
              debitCentimes: 0,
              creditCentimes: timbreCentimes,
            });
          }
          const scfRes = atriumActions.postManualJournalEntry({
            journalCode: mappedMethod === 'cash' ? 'CA' : 'BQ',
            entryDate: paymentDate,
            pieceRef: scoped.quittanceNumber,
            libelle: `Quittance loyer ${scoped.quittanceNumber} · ${scoped.propertyTitle}`,
            sourceVertical: 'real_estate',
            sourceEventType: 'payment',
            sourceDocId: scoped.id,
            idempotencyKey: `re_qtc_scf_${scoped.id}`,
            currency: activeCurrency,
            fxRate: 1,
            lines,
            silentSuccessToast: true,
          });
          if (scfRes?.ok && scfRes.entry?.id) {
            scoped.journalEntryId = scfRes.entry.id;
          }
        }
      } catch {
        // Non-blocking in isolated/offline environments without initialized store org
      }
    }

    const snap = cloneSnapshot(scoped);
    setQuittances((prev) => [scoped, ...prev]);
    emitGuideAction('re_issue_receipt');

    const opId = generateIdempotencyKey('re');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'real_estate',
      operationType: 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: scoped.quittanceNumber,
      summary: pickLocalizedText(language, {
        fr: `Quittance ${scoped.quittanceNumber} émise`,
        en: `Rent receipt ${scoped.quittanceNumber} issued`,
        ar: `تم إصدار وصل الإيجار ${scoped.quittanceNumber}`,
      }),
      undo: () => {
        setQuittances((prev) => prev.filter((q) => q.id !== snap.id));
        trackRealEstateWrite('re_rent_schedules', snap.id, snap.quittanceNumber, () =>
          realEstateService.deleteQuittance(snap.id, currentStaffId),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setQuittances((prev) => (prev.some((q) => q.id === re.id) ? prev : [re, ...prev]));
        trackRealEstateWrite('re_rent_schedules', re.id, re.quittanceNumber, () =>
          syncCoordinator
            .restoreRow('re_rent_schedules', re.id, currentStaffId)
            .then(() => realEstateService.upsertQuittance(re)),
          { emitPillToast: true }
        );
      },
    });
    trackRealEstateWrite('re_rent_schedules', scoped.id, scoped.quittanceNumber, () =>
      realEstateService.upsertQuittance(scoped),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const addVisit = (visit: BonDeVisiteRecord) => {
    const scoped = withBranch(visit);
    const snap = cloneSnapshot(scoped);
    setVisits((prev) => [scoped, ...prev]);

    const opId = generateIdempotencyKey('re');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'real_estate',
      operationType: 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: scoped.clientFullName,
      summary: pickLocalizedText(language, {
        fr: `Bon de visite ${scoped.clientFullName} enregistré`,
        en: `Visit slip ${scoped.clientFullName} recorded`,
        ar: `تم تسجيل وصل الزيارة ${scoped.clientFullName}`,
      }),
      undo: () => {
        setVisits((prev) => prev.filter((v) => v.id !== snap.id));
        trackRealEstateWrite('re_visits', snap.id, snap.clientFullName, () =>
          realEstateService.deleteBonDeVisite(snap.id, currentStaffId),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setVisits((prev) => (prev.some((v) => v.id === re.id) ? prev : [re, ...prev]));
        trackRealEstateWrite('re_visits', re.id, re.clientFullName, () =>
          syncCoordinator
            .restoreRow('re_visits', re.id, currentStaffId)
            .then(() => realEstateService.upsertBonDeVisite(re)),
          { emitPillToast: true }
        );
      },
    });
    trackRealEstateWrite('re_visits', scoped.id, scoped.clientFullName, () =>
      realEstateService.upsertBonDeVisite(scoped),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const addInspection = (insp: RealEstateInspection) => {
    const scoped = withBranch(insp);
    const snap = cloneSnapshot(scoped);
    setInspections((prev) => [scoped, ...prev]);

    const opId = generateIdempotencyKey('re');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'real_estate',
      operationType: 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: scoped.propertyTitle,
      summary: pickLocalizedText(language, {
        fr: `État des lieux (${scoped.tenantName}) enregistré`,
        en: `Inspection (${scoped.tenantName}) recorded`,
        ar: `تم تسجيل معاينة العقار (${scoped.tenantName})`,
      }),
      undo: () => {
        setInspections((prev) => prev.filter((i) => i.id !== snap.id));
        trackRealEstateWrite('re_inspections', snap.id, snap.propertyTitle, () =>
          realEstateService.deleteInspection(snap.id, currentStaffId),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setInspections((prev) => (prev.some((i) => i.id === re.id) ? prev : [re, ...prev]));
        trackRealEstateWrite('re_inspections', re.id, re.propertyTitle, () =>
          syncCoordinator
            .restoreRow('re_inspections', re.id, currentStaffId)
            .then(() => realEstateService.upsertInspection(re)),
          { emitPillToast: true }
        );
      },
    });
    trackRealEstateWrite('re_inspections', scoped.id, scoped.propertyTitle, () =>
      realEstateService.upsertInspection(scoped),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const updateInspection = (insp: RealEstateInspection) => {
    const existing = latestRef.current.inspections.find((i) => i.id === insp.id);
    if (!existing) return { ok: false as const, reason: 'not_found' as const };
    if (existing.isLocked) {
      showToast({
        type: 'warning',
        title: pickLocalizedText(language, {
          fr: 'PV verrouillé',
          en: 'Inspection Locked',
          ar: 'محضر مقفل',
        }),
        message: pickLocalizedText(language, {
          fr: 'Un état des lieux validé et verrouillé ne peut plus être modifié.',
          en: 'A validated and locked inspection cannot be modified.',
          ar: 'لا يمكن تعديل محضر معاينة تمت مصادقته وقفله.',
        }),
      });
      return { ok: false as const, reason: 'locked' as const };
    }
    const prevSnap = cloneSnapshot(existing);
    const updated: RealEstateInspection = withBranch({
      ...existing,
      ...insp,
      isLocked: false,
      isSigned: false,
      validatedAt: undefined,
      validatedBy: undefined,
      version: existing.version,
    });
    const nextSnap = cloneSnapshot(updated);
    setInspections((prev) => prev.map((i) => (i.id === updated.id ? updated : i)));

    const opId = generateIdempotencyKey('re');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'real_estate',
      operationType: 'edit',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: updated.propertyTitle,
      summary: pickLocalizedText(language, {
        fr: `État des lieux (${updated.propertyTitle}) mis à jour`,
        en: `Inspection (${updated.propertyTitle}) updated`,
        ar: `تم تحديث محضر المعاينة (${updated.propertyTitle})`,
      }),
      undo: () => {
        const prevCopy = cloneSnapshot(prevSnap);
        setInspections((prev) => prev.map((i) => (i.id === prevCopy.id ? prevCopy : i)));
        trackRealEstateWrite('re_inspections', prevCopy.id, prevCopy.propertyTitle, () =>
          realEstateService.upsertInspection(prevCopy),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const nextCopy = cloneSnapshot(nextSnap);
        setInspections((prev) => prev.map((i) => (i.id === nextCopy.id ? nextCopy : i)));
        trackRealEstateWrite('re_inspections', nextCopy.id, nextCopy.propertyTitle, () =>
          realEstateService.upsertInspection(nextCopy),
          { emitPillToast: true }
        );
      },
    });
    trackRealEstateWrite('re_inspections', updated.id, updated.propertyTitle, () =>
      realEstateService.upsertInspection(updated),
      { opId, undoEntryId: undoEntry?.id }
    );
    return { ok: true as const };
  };

  const deleteInspection = (inspectionId: string) => {
    const idx = latestRef.current.inspections.findIndex((i) => i.id === inspectionId);
    if (idx < 0) return { ok: false as const, reason: 'not_found' as const };
    const existing = cloneSnapshot(latestRef.current.inspections[idx]);
    if (existing.isLocked) {
      showToast({
        type: 'warning',
        title: pickLocalizedText(language, {
          fr: 'Suppression impossible',
          en: 'Cannot Delete Locked Inspection',
          ar: 'تعذر حذف محضر مقفل',
        }),
        message: pickLocalizedText(language, {
          fr: 'Un état des lieux validé et verrouillé est immuable. Créez un constat correctif.',
          en: 'A validated and locked inspection is immutable. Create a corrective inspection.',
          ar: 'محضر المعاينة المصدق والمقفل غير قابل للحذف. أنشئ محضراً تصحيحياً.',
        }),
      });
      return { ok: false as const, reason: 'locked' as const };
    }
    setInspections((prev) => prev.filter((i) => i.id !== inspectionId));

    const opId = generateIdempotencyKey('re');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'real_estate',
      operationType: 'delete',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: existing.propertyTitle,
      summary: pickLocalizedText(language, {
        fr: `État des lieux (${existing.propertyTitle}) supprimé`,
        en: `Inspection (${existing.propertyTitle}) deleted`,
        ar: `تم حذف محضر المعاينة (${existing.propertyTitle})`,
      }),
      undo: () => {
        restoreAt(setInspections, existing, idx);
        trackRealEstateWrite('re_inspections', existing.id, existing.propertyTitle, () =>
          syncCoordinator
            .restoreRow('re_inspections', existing.id, currentStaffId)
            .then(() => realEstateService.upsertInspection(cloneSnapshot(existing))),
          { emitPillToast: true }
        );
      },
      redo: () => {
        setInspections((prev) => prev.filter((i) => i.id !== existing.id));
        trackRealEstateWrite('re_inspections', existing.id, existing.propertyTitle, () =>
          realEstateService.deleteInspection(existing.id, currentStaffId),
          { emitPillToast: true }
        );
      },
    });
    trackRealEstateWrite('re_inspections', existing.id, existing.propertyTitle, () =>
      realEstateService.deleteInspection(existing.id, currentStaffId),
      { opId, undoEntryId: undoEntry?.id }
    );
    return { ok: true as const };
  };

  // Irreversible lock matching DB immutability trigger (no unlock Undo entry).
  const validateInspection = (inspectionId: string) => {
    const existing = latestRef.current.inspections.find((i) => i.id === inspectionId);
    if (!existing || existing.isLocked) return { ok: false as const };
    const updated: RealEstateInspection = withBranch({
      ...existing,
      isSigned: true,
      isLocked: true,
      validatedAt: new Date().toISOString(),
      validatedBy: currentStaffId || existing.staffId,
    });
    setInspections((prev) => prev.map((i) => (i.id === inspectionId ? updated : i)));

    const opId = generateIdempotencyKey('re');
    trackRealEstateWrite('re_inspections', updated.id, updated.propertyTitle, () =>
      realEstateService.upsertInspection(updated),
      { opId }
    );
    showToast({
      type: 'success',
      title: pickLocalizedText(language, {
        fr: 'PV validé et verrouillé',
        en: 'Inspection Validated & Locked',
        ar: 'تمت مصادقة وقفل المحضر',
      }),
      message: pickLocalizedText(language, {
        fr: `${updated.propertyTitle} est désormais définitif et immuable.`,
        en: `${updated.propertyTitle} is now final and immutable.`,
        ar: `${updated.propertyTitle} أصبح نهائياً وغير قابل للتعديل.`,
      }),
    });
    return { ok: true as const };
  };

  const addBuyer = (buyer: BuyerDemandProfile) => {
    const scoped = withBranch(buyer);
    const snap = cloneSnapshot(scoped);
    setBuyers((prev) => [scoped, ...prev]);

    const opId = generateIdempotencyKey('re');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'real_estate',
      operationType: 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: scoped.clientFullName,
      summary: pickLocalizedText(language, {
        fr: `Acquéreur ${scoped.clientFullName} ajouté`,
        en: `Buyer demand ${scoped.clientFullName} added`,
        ar: `تمت إضافة طلب المشتري ${scoped.clientFullName}`,
      }),
      undo: () => {
        setBuyers((prev) => prev.filter((b) => b.id !== snap.id));
        trackRealEstateWrite('re_leads', snap.id, snap.clientFullName, () =>
          realEstateService.deleteBuyerDemand(snap.id, currentStaffId),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setBuyers((prev) => (prev.some((b) => b.id === re.id) ? prev : [re, ...prev]));
        trackRealEstateWrite('re_leads', re.id, re.clientFullName, () =>
          syncCoordinator
            .restoreRow('re_leads', re.id, currentStaffId)
            .then(() => realEstateService.upsertBuyerDemand(re)),
          { emitPillToast: true }
        );
      },
    });
    trackRealEstateWrite('re_leads', scoped.id, scoped.clientFullName, () =>
      realEstateService.upsertBuyerDemand(scoped),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const renewLease = (leaseId: string, additionalMonths = 12): RealEstateLease | null => {
    const existing = latestRef.current.leases.find((l) => l.id === leaseId);
    if (!existing) return null;
    const renewed = withBranch(renewLeaseContract(existing, additionalMonths));
    updateLease(renewed);
    return renewed;
  };

  const indexLeaseRent = (
    leaseId: string,
    ratePercent: number,
    asOfDate = new Date().toISOString().slice(0, 10),
    note?: string
  ): { ok: boolean; errorCode?: string; updatedLease?: RealEstateLease } => {
    const existing = latestRef.current.leases.find((l) => l.id === leaseId);
    if (!existing) return { ok: false, errorCode: 'RE_LEASE_NOT_FOUND' };
    const res = applyLeaseIndexation(existing, ratePercent, asOfDate, note);
    if (!res.ok || !res.updatedLease) return res;
    const scoped = withBranch(res.updatedLease);
    updateLease(scoped);
    trackRealEstateWrite('re_leases', scoped.id, scoped.leaseNumber || scoped.id, () =>
      realEstateService.applyLeaseIndexationRpc({
        leaseId: scoped.id,
        ratePercent,
        asOfDate,
        note,
      })
    );
    return { ok: true, updatedLease: scoped };
  };

  const recordPartialRentPayment = (params: {
    quittanceId: string;
    paymentAmountDzd: number;
    paymentMethod: RentalQuittanceRecord['paymentMethod'];
    quittanceNumber?: string;
  }) => {
    const existing = latestRef.current.quittances.find((q) => q.id === params.quittanceId);
    if (!existing) return { ok: false, errorCode: 'RE_QUITTANCE_NOT_FOUND' };
    const amountDue = existing.amountDueDzd ?? Number(existing.rentAmountDzd || 0) + Number(existing.chargesDzd || 0);
    const prevPaid = existing.paidAmountDzd ?? existing.totalCollectedDzd ?? 0;
    const calc = allocatePartialRentPayment({
      amountDueDzd: amountDue,
      previouslyPaidDzd: prevPaid,
      previousSeq: existing.partialPaymentSeq || 0,
      paymentAmountDzd: params.paymentAmountDzd,
      paymentMethod: params.paymentMethod,
    });
    if (!calc.ok) return calc;

    const updated: RentalQuittanceRecord = withBranch({
      ...existing,
      amountDueDzd: amountDue,
      paidAmountDzd: calc.totalPaidDzd,
      remainingDueDzd: calc.remainingDueDzd,
      isPartial: calc.isPartial,
      paymentStatus: calc.paymentStatus,
      partialPaymentSeq: calc.partialPaymentSeq,
      paymentMethod: params.paymentMethod,
      timbreFiscalDzd: Number(existing.timbreFiscalDzd || 0) + calc.timbreFiscalDzd,
      totalCollectedDzd: Number(existing.totalCollectedDzd || 0) + calc.totalCollectedWithTimbreDzd,
      paymentDate: new Date().toISOString().slice(0, 10),
    });
    const lease = latestRef.current.leases.find((l) => l.id === existing.leaseId);
    const partialCollectedDzd = Number(calc.totalCollectedWithTimbreDzd || calc.appliedPaymentDzd || 0);
    if (partialCollectedDzd > 0 && activeBusinessId && activeBranchId) {
      try {
        const mappedMethod = mapRePaymentMethod(params.paymentMethod);
        const paymentDate = updated.paymentDate || new Date().toISOString().slice(0, 10);
        const partyRes = atriumActions.ensurePartyForEntity({
          businessId: activeBusinessId,
          branchId: activeBranchId,
          sourceVertical: 'real_estate',
          entityType: 're_client',
          entityId: existing.leaseId || existing.id,
          partyKind: 'person',
          displayName: existing.tenantName || 'Locataire',
          phone: lease?.tenantPhone,
        });
        const partyId = partyRes.party.id;
        const pay = atriumActions.recordUnifiedPayment({
          sourceVertical: 'real_estate',
          partyId,
          partyName: existing.tenantName || 'Locataire',
          method: mappedMethod,
          direction: 'inflow',
          amountDzd: partialCollectedDzd,
          paymentDate,
          allocations: updated.unifiedDocumentId
            ? [{ documentId: updated.unifiedDocumentId, requestedDzd: partialCollectedDzd }]
            : [],
          idempotencyKey: `re_qtc_part_pay_${updated.id}_${calc.partialPaymentSeq}`,
        });
        updated.unifiedPaymentId = updated.unifiedPaymentId || pay?.id;

        const activeCurrency = selectCurrentBusinessConfigFromState(getGlobalState())?.currency || 'DZD';
        const debitCentimes = dzdToCentimes(partialCollectedDzd);
        const timbreCentimes = Math.min(debitCentimes, Math.max(0, dzdToCentimes(Number(calc.timbreFiscalDzd || 0))));
        const principalCentimes = Math.max(0, debitCentimes - timbreCentimes);
        const lines: Array<{
          accountCode: string;
          accountLabel: string;
          partyName: string;
          debitCentimes: number;
          creditCentimes: number;
        }> = [
          {
            accountCode: mappedMethod === 'cash' ? '531000' : '512000',
            accountLabel: mappedMethod === 'cash' ? 'Caisse' : 'Banque / Virement',
            partyName: existing.tenantName || 'Locataire',
            debitCentimes,
            creditCentimes: 0,
          },
          {
            accountCode: '467000',
            accountLabel: 'Encaissement partiel loyer',
            partyName: existing.ownerName || existing.tenantName || 'Bailleur',
            debitCentimes: 0,
            creditCentimes: principalCentimes,
          },
        ];
        if (timbreCentimes > 0) {
          lines.push({
            accountCode: '447000',
            accountLabel: 'Droits de timbre perçus',
            partyName: existing.tenantName || 'Locataire',
            debitCentimes: 0,
            creditCentimes: timbreCentimes,
          });
        }
        const scfRes = atriumActions.postManualJournalEntry({
          journalCode: mappedMethod === 'cash' ? 'CA' : 'BQ',
          entryDate: paymentDate,
          pieceRef: params.quittanceNumber || updated.quittanceNumber,
          libelle: `Versement partiel loyer #${calc.partialPaymentSeq} · ${existing.propertyTitle}`,
          sourceVertical: 'real_estate',
          sourceEventType: 'payment',
          sourceDocId: updated.id,
          idempotencyKey: `re_qtc_part_scf_${updated.id}_${calc.partialPaymentSeq}`,
          currency: activeCurrency,
          fxRate: 1,
          lines,
          silentSuccessToast: true,
        });
        if (scfRes?.ok && scfRes.entry?.id) {
          updated.journalEntryId = scfRes.entry.id;
        }
      } catch {
        // Non-blocking in isolated/offline environments without initialized store org
      }
    }
    setQuittances((prev) => prev.map((q) => (q.id === updated.id ? updated : q)));
    if (calc.appliedPaymentDzd > 0) {
      atriumActions.emitBusinessRewardEvent({
        eventType: 'lease_rent_paid',
        sourceVertical: 'real_estate',
        partyId: lease?.crmPartyId,
        customerLookup: {
          entityType: 're_client',
          entityId: existing.leaseId || existing.id,
          displayName: existing.tenantName,
          phone: lease?.tenantPhone,
        },
        amountCentimes: dzdToCentimes(calc.appliedPaymentDzd),
        items: [
          {
            itemId: existing.propertyId || existing.leaseId || existing.id,
            name: existing.propertyTitle || 'Rent Payment',
            quantity: 1,
            amountCentimes: dzdToCentimes(calc.appliedPaymentDzd),
          },
        ],
        sourceRecordType: 're_quittance',
        sourceRecordId: `${updated.id}_${calc.partialPaymentSeq}`,
        idempotencyKey: `evt_re_${updated.id}_${calc.partialPaymentSeq}`,
        businessId: activeBusinessId,
        branchId: activeBranchId,
      });
    }
    trackRealEstateWrite('re_rent_schedules', updated.id, params.quittanceNumber || updated.quittanceNumber, () =>
      realEstateService
        .recordPartialRentPaymentRpc({
          scheduleId: updated.id,
          paymentDzd: calc.appliedPaymentDzd,
          paymentMethod: params.paymentMethod,
          timbreFiscalDzd: calc.timbreFiscalDzd,
          quittanceNumber: params.quittanceNumber || updated.quittanceNumber,
        })
        .then((ok) => (ok ? true : realEstateService.upsertQuittance(updated)))
        .catch(() => realEstateService.upsertQuittance(updated)),
      { emitPillToast: true }
    );
    return { ...calc, updatedQuittance: updated };
  };

  const addSaleDeal = (deal: RealEstateSaleDeal) => {
    const scoped = withBranch(deal);
    const snap = cloneSnapshot(scoped);
    setSaleDeals((prev) => [scoped, ...prev]);
    const opId = generateIdempotencyKey('re');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'real_estate',
      operationType: 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: scoped.dealNumber || scoped.propertyTitle,
      summary: pickLocalizedText(language, {
        fr: `Transaction ${scoped.dealNumber || scoped.propertyTitle} ajoutée`,
        en: `Sale deal ${scoped.dealNumber || scoped.propertyTitle} created`,
        ar: `تمت إضافة صفقة البيع ${scoped.dealNumber || scoped.propertyTitle}`,
      }),
      undo: () => {
        setSaleDeals((prev) => prev.filter((d) => d.id !== snap.id));
        trackRealEstateWrite('re_sales', snap.id, snap.dealNumber || snap.propertyTitle, () =>
          syncCoordinator.softDeleteRow('re_sales', snap.id, currentStaffId).then((r) => r.success),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setSaleDeals((prev) => (prev.some((d) => d.id === re.id) ? prev : [re, ...prev]));
        trackRealEstateWrite('re_sales', re.id, re.dealNumber || re.propertyTitle, () =>
          syncCoordinator.restoreRow('re_sales', re.id, currentStaffId).then(() => realEstateService.upsertSaleDeal(re)),
          { emitPillToast: true }
        );
      },
    });
    trackRealEstateWrite('re_sales', scoped.id, scoped.dealNumber || scoped.propertyTitle, () =>
      realEstateService.upsertSaleDeal(scoped),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const updateSaleDeal = (deal: RealEstateSaleDeal) => {
    const existing = latestRef.current.saleDeals.find((d) => d.id === deal.id);
    const prevSnap = existing ? cloneSnapshot(existing) : null;
    const scoped = withBranch(deal);
    const nextSnap = cloneSnapshot(scoped);
    setSaleDeals((prev) => prev.map((d) => (d.id === scoped.id ? scoped : d)));
    const opId = generateIdempotencyKey('re');
    let undoEntryId: string | undefined;
    if (prevSnap) {
      const undoEntry = registerUndoEntry({
        opId,
        syncStatus: 'saving',
        vertical: 'real_estate',
        operationType: 'edit',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: scoped.dealNumber || scoped.propertyTitle,
        summary: pickLocalizedText(language, {
          fr: `Transaction ${scoped.dealNumber || scoped.propertyTitle} modifiée`,
          en: `Sale deal ${scoped.dealNumber || scoped.propertyTitle} updated`,
          ar: `تم تعديل صفقة البيع ${scoped.dealNumber || scoped.propertyTitle}`,
        }),
        undo: () => {
          const prevCopy = cloneSnapshot(prevSnap);
          setSaleDeals((prev) => prev.map((d) => (d.id === prevCopy.id ? prevCopy : d)));
          trackRealEstateWrite('re_sales', prevCopy.id, prevCopy.dealNumber || prevCopy.propertyTitle, () =>
            realEstateService.upsertSaleDeal(prevCopy),
            { emitPillToast: true }
          );
        },
        redo: () => {
          const nextCopy = cloneSnapshot(nextSnap);
          setSaleDeals((prev) => prev.map((d) => (d.id === nextCopy.id ? nextCopy : d)));
          trackRealEstateWrite('re_sales', nextCopy.id, nextCopy.dealNumber || nextCopy.propertyTitle, () =>
            realEstateService.upsertSaleDeal(nextCopy),
            { emitPillToast: true }
          );
        },
      });
      undoEntryId = undoEntry?.id;
    }
    trackRealEstateWrite('re_sales', scoped.id, scoped.dealNumber || scoped.propertyTitle, () =>
      realEstateService.upsertSaleDeal(scoped),
      { opId, undoEntryId, emitPillToast: !prevSnap }
    );
  };

  const advanceSaleDealStage = (dealId: string, nextStage: RealEstateSaleStage) => {
    const existing = latestRef.current.saleDeals.find((d) => d.id === dealId);
    if (!existing) return { ok: false, errorCode: 'RE_SALE_DEAL_NOT_FOUND' };
    const prevDeal = cloneSnapshot(existing);
    const prevProp = latestRef.current.properties.find((p) => p.id === existing.propertyId);
    const prevPropStatus = prevProp?.status;
    const res = transitionSaleDealStage(existing, nextStage);
    if (!res.ok || !res.updatedDeal) return res;
    const scoped = withBranch(res.updatedDeal);
    const nextDeal = cloneSnapshot(scoped);
    setSaleDeals((prev) => prev.map((d) => (d.id === scoped.id ? scoped : d)));
    if (nextStage === 'Finalisé') {
      syncPropertyStatus(scoped.propertyId, 'Sold');
    }
    const opId = generateIdempotencyKey('re');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'real_estate',
      operationType: 'status',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: scoped.dealNumber || scoped.propertyTitle,
      summary: pickLocalizedText(language, {
        fr: `Transaction ${scoped.dealNumber || scoped.propertyTitle} → ${nextStage}`,
        en: `Sale deal ${scoped.dealNumber || scoped.propertyTitle} → ${nextStage}`,
        ar: `صفقة البيع ${scoped.dealNumber || scoped.propertyTitle} ← ${nextStage}`,
      }),
      undo: () => {
        const prevCopy = cloneSnapshot(prevDeal);
        setSaleDeals((prev) => prev.map((d) => (d.id === prevCopy.id ? prevCopy : d)));
        if (nextStage === 'Finalisé' && prevPropStatus) {
          syncPropertyStatus(prevCopy.propertyId, prevPropStatus);
        }
        trackRealEstateWrite('re_sales', prevCopy.id, prevCopy.dealNumber || prevCopy.propertyTitle, () =>
          realEstateService.upsertSaleDeal(prevCopy),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const nextCopy = cloneSnapshot(nextDeal);
        setSaleDeals((prev) => prev.map((d) => (d.id === nextCopy.id ? nextCopy : d)));
        if (nextStage === 'Finalisé') {
          syncPropertyStatus(nextCopy.propertyId, 'Sold');
        }
        trackRealEstateWrite('re_sales', nextCopy.id, nextCopy.dealNumber || nextCopy.propertyTitle, () =>
          realEstateService.upsertSaleDeal(nextCopy),
          { emitPillToast: true }
        );
      },
    });
    trackRealEstateWrite('re_sales', scoped.id, scoped.dealNumber || scoped.propertyTitle, () =>
      realEstateService.upsertSaleDeal(scoped),
      { opId, undoEntryId: undoEntry?.id }
    );
    return { ok: true, updatedDeal: scoped };
  };

  const addOwnerLedgerEntry = (entry: RealEstateOwnerLedgerEntry) => {
    const scoped = withBranch(entry);
    const snap = cloneSnapshot(scoped);
    setOwnerLedger((prev) => [scoped, ...prev]);
    const opId = generateIdempotencyKey('re');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'real_estate',
      operationType: 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: scoped.reference || scoped.ownerName,
      summary: pickLocalizedText(language, {
        fr: `Écriture propriétaire ${scoped.reference || scoped.ownerName} ajoutée`,
        en: `Owner ledger entry ${scoped.reference || scoped.ownerName} added`,
        ar: `تمت إضافة قيد المالك ${scoped.reference || scoped.ownerName}`,
      }),
      undo: () => {
        setOwnerLedger((prev) => prev.filter((l) => l.id !== snap.id));
        trackRealEstateWrite('re_owner_ledger', snap.id, snap.reference || snap.ownerName, () =>
          syncCoordinator.softDeleteRow('re_owner_ledger', snap.id, currentStaffId).then((r) => r.success),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setOwnerLedger((prev) => (prev.some((l) => l.id === re.id) ? prev : [re, ...prev]));
        trackRealEstateWrite('re_owner_ledger', re.id, re.reference || re.ownerName, () =>
          syncCoordinator.restoreRow('re_owner_ledger', re.id, currentStaffId).then(() => realEstateService.upsertOwnerLedgerEntry(re)),
          { emitPillToast: true }
        );
      },
    });
    trackRealEstateWrite('re_owner_ledger', scoped.id, scoped.reference || scoped.ownerName, () =>
      realEstateService.upsertOwnerLedgerEntry(scoped),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const recordOwnerPayout = (params: {
    ownerName: string;
    propertyTitle: string;
    propertyId?: string;
    leaseId?: string;
    amountDzd: number;
    reference?: string;
    unifiedPaymentId?: string;
    journalEntryId?: string;
    notes?: string;
  }) => {
    const nowIso = new Date().toISOString();
    const entry: RealEstateOwnerLedgerEntry = withBranch({
      id: `led_${Date.now()}_${ownerLedger.length + 1}`,
      accountId: requireTenantAccountId(currentAccountId),
      businessId: activeBusinessId,
      branchId: activeBranchId,
      staffId: requireActorStaffId(currentStaffId),
      leaseId: params.leaseId,
      propertyId: params.propertyId,
      ownerName: params.ownerName,
      propertyTitle: params.propertyTitle,
      entryType: 'Payout',
      amountDzd: Math.max(0, Number(params.amountDzd) || 0),
      entryDate: nowIso.slice(0, 10),
      reference: params.reference || formatRealEstateSequentialCode('QTC', ownerLedger.map((e) => e.reference)),
      unifiedPaymentId: params.unifiedPaymentId,
      journalEntryId: params.journalEntryId,
      notes: params.notes,
      createdAt: nowIso,
    });
    addOwnerLedgerEntry(entry);
    return entry;
  };

  const addMaintenanceTicket = (ticket: RealEstateMaintenanceTicket) => {
    const scoped = withBranch(ticket);
    let finalTicket = scoped;
    let createdDebit: RealEstateOwnerLedgerEntry | null = null;
    const debitEntry = createMaintenanceOwnerDebitEntry(scoped);
    if (debitEntry) {
      const scopedLedger = withBranch(debitEntry);
      createdDebit = cloneSnapshot(scopedLedger);
      finalTicket = { ...scoped, ownerLedgerEntryId: scopedLedger.id };
      setOwnerLedger((prev) => [scopedLedger, ...prev]);
      trackRealEstateWrite('re_owner_ledger', scopedLedger.id, scopedLedger.reference || scopedLedger.ownerName, () =>
        realEstateService.upsertOwnerLedgerEntry(scopedLedger)
      );
    }
    const ticketSnap = cloneSnapshot(finalTicket);
    setMaintenanceTickets((prev) => [finalTicket, ...prev]);
    const opId = generateIdempotencyKey('re');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'real_estate',
      operationType: 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: finalTicket.ticketNumber || finalTicket.title,
      summary: pickLocalizedText(language, {
        fr: `Ticket maintenance ${finalTicket.ticketNumber || finalTicket.title} créé`,
        en: `Maintenance ticket ${finalTicket.ticketNumber || finalTicket.title} created`,
        ar: `تم إنشاء تذكرة الصيانة ${finalTicket.ticketNumber || finalTicket.title}`,
      }),
      undo: () => {
        setMaintenanceTickets((prev) => prev.filter((t) => t.id !== ticketSnap.id));
        trackRealEstateWrite('re_maintenance_tickets', ticketSnap.id, ticketSnap.ticketNumber || ticketSnap.title, () =>
          syncCoordinator.softDeleteRow('re_maintenance_tickets', ticketSnap.id, currentStaffId).then((r) => r.success),
          { emitPillToast: true }
        );
        if (createdDebit) {
          setOwnerLedger((prev) => prev.filter((l) => l.id !== createdDebit!.id));
          trackRealEstateWrite('re_owner_ledger', createdDebit.id, createdDebit.reference || createdDebit.ownerName, () =>
            syncCoordinator.softDeleteRow('re_owner_ledger', createdDebit!.id, currentStaffId).then((r) => r.success)
          );
        }
      },
      redo: () => {
        const re = cloneSnapshot(ticketSnap);
        setMaintenanceTickets((prev) => (prev.some((t) => t.id === re.id) ? prev : [re, ...prev]));
        trackRealEstateWrite('re_maintenance_tickets', re.id, re.ticketNumber || re.title, () =>
          syncCoordinator.restoreRow('re_maintenance_tickets', re.id, currentStaffId).then(() => realEstateService.upsertMaintenanceTicket(re)),
          { emitPillToast: true }
        );
        if (createdDebit) {
          const reDebit = cloneSnapshot(createdDebit);
          setOwnerLedger((prev) => (prev.some((l) => l.id === reDebit.id) ? prev : [reDebit, ...prev]));
          trackRealEstateWrite('re_owner_ledger', reDebit.id, reDebit.reference || reDebit.ownerName, () =>
            syncCoordinator.restoreRow('re_owner_ledger', reDebit.id, currentStaffId).then(() => realEstateService.upsertOwnerLedgerEntry(reDebit))
          );
        }
      },
    });
    trackRealEstateWrite('re_maintenance_tickets', finalTicket.id, finalTicket.ticketNumber || finalTicket.title, () =>
      realEstateService.upsertMaintenanceTicket(finalTicket),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const updateMaintenanceTicket = (ticket: RealEstateMaintenanceTicket) => {
    const existing = latestRef.current.maintenanceTickets.find((t) => t.id === ticket.id);
    const prevSnap = existing ? cloneSnapshot(existing) : null;
    let scoped = withBranch(ticket);
    if (scoped.chargeTarget === 'Owner' && !scoped.ownerLedgerEntryId && (scoped.actualCostDzd > 0 || scoped.estimatedCostDzd > 0)) {
      const debitEntry = createMaintenanceOwnerDebitEntry(scoped);
      if (debitEntry) {
        const scopedLedger = withBranch(debitEntry);
        scoped = { ...scoped, ownerLedgerEntryId: scopedLedger.id };
        setOwnerLedger((prev) => [scopedLedger, ...prev.filter((l) => l.id !== scopedLedger.id)]);
        trackRealEstateWrite('re_owner_ledger', scopedLedger.id, scopedLedger.reference || scopedLedger.ownerName, () =>
          realEstateService.upsertOwnerLedgerEntry(scopedLedger)
        );
      }
    }
    const nextSnap = cloneSnapshot(scoped);
    setMaintenanceTickets((prev) => prev.map((t) => (t.id === scoped.id ? scoped : t)));
    const opId = generateIdempotencyKey('re');
    let undoEntryId: string | undefined;
    if (prevSnap) {
      const undoEntry = registerUndoEntry({
        opId,
        syncStatus: 'saving',
        vertical: 'real_estate',
        operationType: 'edit',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: scoped.ticketNumber || scoped.title,
        summary: pickLocalizedText(language, {
          fr: `Ticket maintenance ${scoped.ticketNumber || scoped.title} modifié`,
          en: `Maintenance ticket ${scoped.ticketNumber || scoped.title} updated`,
          ar: `تم تعديل تذكرة الصيانة ${scoped.ticketNumber || scoped.title}`,
        }),
        undo: () => {
          const prevCopy = cloneSnapshot(prevSnap);
          setMaintenanceTickets((prev) => prev.map((t) => (t.id === prevCopy.id ? prevCopy : t)));
          trackRealEstateWrite('re_maintenance_tickets', prevCopy.id, prevCopy.ticketNumber || prevCopy.title, () =>
            realEstateService.upsertMaintenanceTicket(prevCopy),
            { emitPillToast: true }
          );
        },
        redo: () => {
          const nextCopy = cloneSnapshot(nextSnap);
          setMaintenanceTickets((prev) => prev.map((t) => (t.id === nextCopy.id ? nextCopy : t)));
          trackRealEstateWrite('re_maintenance_tickets', nextCopy.id, nextCopy.ticketNumber || nextCopy.title, () =>
            realEstateService.upsertMaintenanceTicket(nextCopy),
            { emitPillToast: true }
          );
        },
      });
      undoEntryId = undoEntry?.id;
    }
    trackRealEstateWrite('re_maintenance_tickets', scoped.id, scoped.ticketNumber || scoped.title, () =>
      realEstateService.upsertMaintenanceTicket(scoped),
      { opId, undoEntryId, emitPillToast: !prevSnap }
    );
  };

  const addSyndicBuilding = (b: SyndicBuilding) => {
    const scoped = withBranch(b);
    const snap = cloneSnapshot(scoped);
    setSyndicBuildings((prev) => [scoped, ...prev.filter((x) => x.id !== scoped.id)]);
    const opId = generateIdempotencyKey('re');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'real_estate',
      operationType: 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: scoped.name || scoped.buildingCode || scoped.id,
      summary: pickLocalizedText(language, {
        fr: `Immeuble syndic ${scoped.name || scoped.buildingCode} ajouté`,
        en: `Syndic building ${scoped.name || scoped.buildingCode} added`,
        ar: `تمت إضافة المبنى ${scoped.name || scoped.buildingCode}`,
      }),
      undo: () => {
        setSyndicBuildings((prev) => prev.filter((x) => x.id !== snap.id));
        trackRealEstateWrite('re_syndic_buildings', snap.id, snap.name || snap.buildingCode || snap.id, () =>
          syncCoordinator.softDeleteRow('re_syndic_buildings', snap.id, currentStaffId).then((r) => r.success),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setSyndicBuildings((prev) => [re, ...prev.filter((x) => x.id !== re.id)]);
        trackRealEstateWrite('re_syndic_buildings', re.id, re.name || re.buildingCode || re.id, () =>
          syncCoordinator.restoreRow('re_syndic_buildings', re.id, currentStaffId).then(() => realEstateService.upsertSyndicBuilding(re)),
          { emitPillToast: true }
        );
      },
    });
    trackRealEstateWrite('re_syndic_buildings', scoped.id, scoped.name || scoped.buildingCode || scoped.id, () =>
      realEstateService.upsertSyndicBuilding(scoped),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const issueSyndicFundCall = (call: SyndicFundCall) => {
    const scoped = withBranch(call);
    const snap = cloneSnapshot(scoped);
    setSyndicFundCalls((prev) => [scoped, ...prev.filter((x) => x.id !== scoped.id)]);
    const opId = generateIdempotencyKey('re');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'real_estate',
      operationType: 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: scoped.callNumber || scoped.id,
      summary: pickLocalizedText(language, {
        fr: `Appel de fonds ${scoped.callNumber || scoped.id} émis`,
        en: `Fund call ${scoped.callNumber || scoped.id} issued`,
        ar: `تم إصدار طلب التمويل ${scoped.callNumber || scoped.id}`,
      }),
      undo: () => {
        setSyndicFundCalls((prev) => prev.filter((x) => x.id !== snap.id));
        trackRealEstateWrite('re_syndic_fund_calls', snap.id, snap.callNumber || snap.id, () =>
          syncCoordinator.softDeleteRow('re_syndic_fund_calls', snap.id, currentStaffId).then((r) => r.success),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setSyndicFundCalls((prev) => [re, ...prev.filter((x) => x.id !== re.id)]);
        trackRealEstateWrite('re_syndic_fund_calls', re.id, re.callNumber || re.id, () =>
          syncCoordinator.restoreRow('re_syndic_fund_calls', re.id, currentStaffId).then(() => realEstateService.upsertSyndicFundCall(re)),
          { emitPillToast: true }
        );
      },
    });
    trackRealEstateWrite('re_syndic_fund_calls', scoped.id, scoped.callNumber || scoped.id, () =>
      realEstateService.upsertSyndicFundCall(scoped),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const recordSyndicAssembly = (a: SyndicAssembly) => {
    const scoped = withBranch(a);
    const snap = cloneSnapshot(scoped);
    setSyndicAssemblies((prev) => [scoped, ...prev.filter((x) => x.id !== scoped.id)]);
    const opId = generateIdempotencyKey('re');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'real_estate',
      operationType: 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: scoped.title || scoped.id,
      summary: pickLocalizedText(language, {
        fr: `AG syndic ${scoped.title || scoped.id} enregistrée`,
        en: `Syndic assembly ${scoped.title || scoped.id} recorded`,
        ar: `تم تسجيل الجمعية العامة ${scoped.title || scoped.id}`,
      }),
      undo: () => {
        setSyndicAssemblies((prev) => prev.filter((x) => x.id !== snap.id));
        trackRealEstateWrite('re_syndic_assemblies', snap.id, snap.title || snap.id, () =>
          syncCoordinator.softDeleteRow('re_syndic_assemblies', snap.id, currentStaffId).then((r) => r.success),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setSyndicAssemblies((prev) => [re, ...prev.filter((x) => x.id !== re.id)]);
        trackRealEstateWrite('re_syndic_assemblies', re.id, re.title || re.id, () =>
          syncCoordinator.restoreRow('re_syndic_assemblies', re.id, currentStaffId).then(() => realEstateService.upsertSyndicAssembly(re)),
          { emitPillToast: true }
        );
      },
    });
    trackRealEstateWrite('re_syndic_assemblies', scoped.id, scoped.title || scoped.id, () =>
      realEstateService.upsertSyndicAssembly(scoped),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const addDevProgram = (p: DevProgram) => {
    const scoped = withBranch(p);
    const snap = cloneSnapshot(scoped);
    setDevPrograms((prev) => [scoped, ...prev.filter((x) => x.id !== scoped.id)]);
    const opId = generateIdempotencyKey('re');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'real_estate',
      operationType: 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: scoped.name || scoped.programCode || scoped.id,
      summary: pickLocalizedText(language, {
        fr: `Programme immobilier ${scoped.name || scoped.programCode} ajouté`,
        en: `Development program ${scoped.name || scoped.programCode} added`,
        ar: `تمت إضافة المشروع العقاري ${scoped.name || scoped.programCode}`,
      }),
      undo: () => {
        setDevPrograms((prev) => prev.filter((x) => x.id !== snap.id));
        trackRealEstateWrite('re_dev_programs', snap.id, snap.name || snap.programCode || snap.id, () =>
          syncCoordinator.softDeleteRow('re_dev_programs', snap.id, currentStaffId).then((r) => r.success),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setDevPrograms((prev) => [re, ...prev.filter((x) => x.id !== re.id)]);
        trackRealEstateWrite('re_dev_programs', re.id, re.name || re.programCode || re.id, () =>
          syncCoordinator.restoreRow('re_dev_programs', re.id, currentStaffId).then(() => realEstateService.upsertDevProgram(re)),
          { emitPillToast: true }
        );
      },
    });
    trackRealEstateWrite('re_dev_programs', scoped.id, scoped.name || scoped.programCode || scoped.id, () =>
      realEstateService.upsertDevProgram(scoped),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const saveDevLot = (lot: DevLot) => {
    const existing = latestRef.current.devLots.find((x) => x.id === lot.id);
    const prevSnap = existing ? cloneSnapshot(existing) : null;
    const scoped = withBranch(lot);
    const nextSnap = cloneSnapshot(scoped);
    setDevLots((prev) => {
      const exists = prev.some((x) => x.id === scoped.id);
      return exists ? prev.map((x) => (x.id === scoped.id ? scoped : x)) : [scoped, ...prev];
    });
    const opId = generateIdempotencyKey('re');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'real_estate',
      operationType: prevSnap ? 'edit' : 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: scoped.lotCode || scoped.id,
      summary: pickLocalizedText(language, prevSnap ? {
        fr: `Lot ${scoped.lotCode || scoped.id} modifié`,
        en: `Lot ${scoped.lotCode || scoped.id} updated`,
        ar: `تم تعديل الوحدة ${scoped.lotCode || scoped.id}`,
      } : {
        fr: `Lot ${scoped.lotCode || scoped.id} ajouté`,
        en: `Lot ${scoped.lotCode || scoped.id} added`,
        ar: `تمت إضافة الوحدة ${scoped.lotCode || scoped.id}`,
      }),
      undo: () => {
        if (prevSnap) {
          const prevCopy = cloneSnapshot(prevSnap);
          setDevLots((prev) => prev.map((x) => (x.id === prevCopy.id ? prevCopy : x)));
          trackRealEstateWrite('re_dev_lots', prevCopy.id, prevCopy.lotCode || prevCopy.id, () =>
            realEstateService.upsertDevLot(prevCopy),
            { emitPillToast: true }
          );
        } else {
          setDevLots((prev) => prev.filter((x) => x.id !== nextSnap.id));
          trackRealEstateWrite('re_dev_lots', nextSnap.id, nextSnap.lotCode || nextSnap.id, () =>
            syncCoordinator.softDeleteRow('re_dev_lots', nextSnap.id, currentStaffId).then((r) => r.success),
            { emitPillToast: true }
          );
        }
      },
      redo: () => {
        const re = cloneSnapshot(nextSnap);
        setDevLots((prev) => (prev.some((x) => x.id === re.id) ? prev.map((x) => (x.id === re.id ? re : x)) : [re, ...prev]));
        trackRealEstateWrite('re_dev_lots', re.id, re.lotCode || re.id, () =>
          prevSnap
            ? realEstateService.upsertDevLot(re)
            : syncCoordinator.restoreRow('re_dev_lots', re.id, currentStaffId).then(() => realEstateService.upsertDevLot(re)),
          { emitPillToast: true }
        );
      },
    });
    trackRealEstateWrite('re_dev_lots', scoped.id, scoped.lotCode || scoped.id, () =>
      realEstateService.upsertDevLot(scoped),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const saveStudentBed = (bed: StudentHousingBed) => {
    const existing = latestRef.current.studentBeds.find((x) => x.id === bed.id);
    const prevSnap = existing ? cloneSnapshot(existing) : null;
    const scoped = withBranch(bed);
    const nextSnap = cloneSnapshot(scoped);
    setStudentBeds((prev) => {
      const exists = prev.some((x) => x.id === scoped.id);
      return exists ? prev.map((x) => (x.id === scoped.id ? scoped : x)) : [scoped, ...prev];
    });
    const opId = generateIdempotencyKey('re');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'real_estate',
      operationType: prevSnap ? 'edit' : 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: scoped.bedCode || scoped.id,
      summary: pickLocalizedText(language, prevSnap ? {
        fr: `Lit étudiant ${scoped.bedCode || scoped.id} modifié`,
        en: `Student bed ${scoped.bedCode || scoped.id} updated`,
        ar: `تم تعديل سرير الطالب ${scoped.bedCode || scoped.id}`,
      } : {
        fr: `Lit étudiant ${scoped.bedCode || scoped.id} ajouté`,
        en: `Student bed ${scoped.bedCode || scoped.id} added`,
        ar: `تمت إضافة سرير الطالب ${scoped.bedCode || scoped.id}`,
      }),
      undo: () => {
        if (prevSnap) {
          const prevCopy = cloneSnapshot(prevSnap);
          setStudentBeds((prev) => prev.map((x) => (x.id === prevCopy.id ? prevCopy : x)));
          trackRealEstateWrite('re_student_beds', prevCopy.id, prevCopy.bedCode || prevCopy.id, () =>
            realEstateService.upsertStudentBed(prevCopy),
            { emitPillToast: true }
          );
        } else {
          setStudentBeds((prev) => prev.filter((x) => x.id !== nextSnap.id));
          trackRealEstateWrite('re_student_beds', nextSnap.id, nextSnap.bedCode || nextSnap.id, () =>
            syncCoordinator.softDeleteRow('re_student_beds', nextSnap.id, currentStaffId).then((r) => r.success),
            { emitPillToast: true }
          );
        }
      },
      redo: () => {
        const re = cloneSnapshot(nextSnap);
        setStudentBeds((prev) => (prev.some((x) => x.id === re.id) ? prev.map((x) => (x.id === re.id ? re : x)) : [re, ...prev]));
        trackRealEstateWrite('re_student_beds', re.id, re.bedCode || re.id, () =>
          prevSnap
            ? realEstateService.upsertStudentBed(re)
            : syncCoordinator.restoreRow('re_student_beds', re.id, currentStaffId).then(() => realEstateService.upsertStudentBed(re)),
          { emitPillToast: true }
        );
      },
    });
    trackRealEstateWrite('re_student_beds', scoped.id, scoped.bedCode || scoped.id, () =>
      realEstateService.upsertStudentBed(scoped),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const saveVacationStay = (stay: VacationRentalStay): { ok: boolean; errorCode?: string; stay?: VacationRentalStay } => {
    const overlap = checkVacationStayOverlap(latestRef.current.vacationStays, {
      id: stay.id,
      propertyId: stay.propertyId,
      checkInDate: stay.checkInDate,
      checkOutDate: stay.checkOutDate,
      status: stay.status,
    });
    if (!overlap.ok) return overlap;
    const existing = latestRef.current.vacationStays.find((x) => x.id === stay.id);
    const prevSnap = existing ? cloneSnapshot(existing) : null;
    const scoped = withBranch({ ...stay, nightsCount: overlap.nightsCount });
    const nextSnap = cloneSnapshot(scoped);
    setVacationStays((prev) => {
      const exists = prev.some((x) => x.id === scoped.id);
      return exists ? prev.map((x) => (x.id === scoped.id ? scoped : x)) : [scoped, ...prev];
    });
    const opId = generateIdempotencyKey('re');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'real_estate',
      operationType: prevSnap ? 'edit' : 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: scoped.guestName || scoped.id,
      summary: pickLocalizedText(language, prevSnap ? {
        fr: `Séjour ${scoped.guestName || scoped.id} modifié`,
        en: `Stay ${scoped.guestName || scoped.id} updated`,
        ar: `تم تعديل الإقامة ${scoped.guestName || scoped.id}`,
      } : {
        fr: `Séjour ${scoped.guestName || scoped.id} ajouté`,
        en: `Stay ${scoped.guestName || scoped.id} added`,
        ar: `تمت إضافة الإقامة ${scoped.guestName || scoped.id}`,
      }),
      undo: () => {
        if (prevSnap) {
          const prevCopy = cloneSnapshot(prevSnap);
          setVacationStays((prev) => prev.map((x) => (x.id === prevCopy.id ? prevCopy : x)));
          trackRealEstateWrite('re_vacation_stays', prevCopy.id, prevCopy.guestName || prevCopy.id, () =>
            realEstateService.upsertVacationStay(prevCopy),
            { emitPillToast: true }
          );
        } else {
          setVacationStays((prev) => prev.filter((x) => x.id !== nextSnap.id));
          trackRealEstateWrite('re_vacation_stays', nextSnap.id, nextSnap.guestName || nextSnap.id, () =>
            syncCoordinator.softDeleteRow('re_vacation_stays', nextSnap.id, currentStaffId).then((r) => r.success),
            { emitPillToast: true }
          );
        }
      },
      redo: () => {
        const re = cloneSnapshot(nextSnap);
        setVacationStays((prev) => (prev.some((x) => x.id === re.id) ? prev.map((x) => (x.id === re.id ? re : x)) : [re, ...prev]));
        trackRealEstateWrite('re_vacation_stays', re.id, re.guestName || re.id, () =>
          prevSnap
            ? realEstateService.upsertVacationStay(re)
            : syncCoordinator.restoreRow('re_vacation_stays', re.id, currentStaffId).then(() => realEstateService.upsertVacationStay(re)),
          { emitPillToast: true }
        );
      },
    });
    trackRealEstateWrite('re_vacation_stays', scoped.id, scoped.guestName || scoped.id, () =>
      realEstateService.upsertVacationStay(scoped),
      { opId, undoEntryId: undoEntry?.id }
    );
    return { ok: true, stay: scoped };
  };

  // Reset active branch to empty state
  const resetToDemoSeeds = () => {
    const snap = cloneSnapshot(latestRef.current);
    setProperties((prev) => prev.filter((p) => !belongsToActiveBranch(p)));
    setMandates((prev) => prev.filter((m) => !belongsToActiveBranch(m)));
    setLeases((prev) => prev.filter((l) => !belongsToActiveBranch(l)));
    setQuittances((prev) => prev.filter((q) => !belongsToActiveBranch(q)));
    setVisits((prev) => prev.filter((v) => !belongsToActiveBranch(v)));
    setInspections((prev) => prev.filter((i) => !belongsToActiveBranch(i)));
    setBuyers((prev) => prev.filter((b) => !belongsToActiveBranch(b)));
    setSaleDeals((prev) => prev.filter((d) => !belongsToActiveBranch(d)));
    setOwnerLedger((prev) => prev.filter((l) => !belongsToActiveBranch(l)));
    setMaintenanceTickets((prev) => prev.filter((t) => !belongsToActiveBranch(t)));
    setSyndicBuildings((prev) => prev.filter((b) => !belongsToActiveBranch(b)));
    setSyndicFundCalls((prev) => prev.filter((c) => !belongsToActiveBranch(c)));
    setSyndicAssemblies((prev) => prev.filter((a) => !belongsToActiveBranch(a)));
    setDevPrograms((prev) => prev.filter((p) => !belongsToActiveBranch(p)));
    setDevLots((prev) => prev.filter((l) => !belongsToActiveBranch(l)));
    setStudentBeds((prev) => prev.filter((b) => !belongsToActiveBranch(b)));
    setVacationStays((prev) => prev.filter((s) => !belongsToActiveBranch(s)));

    registerUndoEntry({
      vertical: 'real_estate',
      operationType: 'bulk',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      summary: pickLocalizedText(language, {
        fr: 'Données immobilières réinitialisées',
        en: 'Real estate data reset',
        ar: 'تمت إعادة ضبط بيانات العقارات',
      }),
      undo: () => {
        const s = cloneSnapshot(snap);
        setProperties(s.properties);
        setMandates(s.mandates);
        setLeases(s.leases);
        setQuittances(s.quittances);
        setVisits(s.visits);
        setInspections(s.inspections);
        setBuyers(s.buyers);
        setSaleDeals(s.saleDeals);
        setOwnerLedger(s.ownerLedger);
        setMaintenanceTickets(s.maintenanceTickets);
        setSyndicBuildings(s.syndicBuildings);
        setSyndicFundCalls(s.syndicFundCalls);
        setSyndicAssemblies(s.syndicAssemblies);
        setDevPrograms(s.devPrograms);
        setDevLots(s.devLots);
        setStudentBeds(s.studentBeds);
        setVacationStays(s.vacationStays);
      },
    });
  };

  const scopedProperties = useMemo(() => properties.filter(belongsToActiveBranch), [properties, belongsToActiveBranch]);
  const scopedMandates = useMemo(() => mandates.filter(belongsToActiveBranch), [mandates, belongsToActiveBranch]);
  const scopedLeases = useMemo(() => leases.filter(belongsToActiveBranch), [leases, belongsToActiveBranch]);
  const scopedQuittances = useMemo(() => quittances.filter(belongsToActiveBranch), [quittances, belongsToActiveBranch]);
  const scopedVisits = useMemo(() => visits.filter(belongsToActiveBranch), [visits, belongsToActiveBranch]);
  const scopedInspections = useMemo(() => inspections.filter(belongsToActiveBranch), [inspections, belongsToActiveBranch]);
  const scopedBuyers = useMemo(() => buyers.filter(belongsToActiveBranch), [buyers, belongsToActiveBranch]);
  const scopedSaleDeals = useMemo(() => saleDeals.filter(belongsToActiveBranch), [saleDeals, belongsToActiveBranch]);
  const scopedOwnerLedger = useMemo(() => ownerLedger.filter(belongsToActiveBranch), [ownerLedger, belongsToActiveBranch]);
  const scopedMaintenanceTickets = useMemo(() => maintenanceTickets.filter(belongsToActiveBranch), [maintenanceTickets, belongsToActiveBranch]);
  const scopedSyndicBuildings = useMemo(() => syndicBuildings.filter(belongsToActiveBranch), [syndicBuildings, belongsToActiveBranch]);
  const scopedSyndicFundCalls = useMemo(() => syndicFundCalls.filter(belongsToActiveBranch), [syndicFundCalls, belongsToActiveBranch]);
  const scopedSyndicAssemblies = useMemo(() => syndicAssemblies.filter(belongsToActiveBranch), [syndicAssemblies, belongsToActiveBranch]);
  const scopedDevPrograms = useMemo(() => devPrograms.filter(belongsToActiveBranch), [devPrograms, belongsToActiveBranch]);
  const scopedDevLots = useMemo(() => devLots.filter(belongsToActiveBranch), [devLots, belongsToActiveBranch]);
  const scopedStudentBeds = useMemo(() => studentBeds.filter(belongsToActiveBranch), [studentBeds, belongsToActiveBranch]);
  const scopedVacationStays = useMemo(() => vacationStays.filter(belongsToActiveBranch), [vacationStays, belongsToActiveBranch]);

  return guardCategoryHookApi({
    category: 'real_estate',
    getPermissionState: () => buildPermissionStateFromAppState(getGlobalState()),
    onBlocked: () => {
      const st = getGlobalState();
      const msg = getAuditorBlockedMessage(st.language);
      atriumActions.showToast({ type: 'error', title: msg.title, message: msg.message, category: 'real_estate' });
    },
    api: {
      properties: scopedProperties,
      mandates: scopedMandates,
      leases: scopedLeases,
      quittances: scopedQuittances,
      visits: scopedVisits,
      inspections: scopedInspections,
      buyers: scopedBuyers,
      saleDeals: scopedSaleDeals,
      ownerLedger: scopedOwnerLedger,
      maintenanceTickets: scopedMaintenanceTickets,
      syndicBuildings: scopedSyndicBuildings,
      syndicFundCalls: scopedSyndicFundCalls,
      syndicAssemblies: scopedSyndicAssemblies,
      devPrograms: scopedDevPrograms,
      devLots: scopedDevLots,
      studentBeds: scopedStudentBeds,
      vacationStays: scopedVacationStays,
      addProperty,
      updateProperty,
      deleteProperty,
      addMandate,
      updateMandate,
      deleteMandate,
      addLease,
      updateLease,
      deleteLease,
      renewLease,
      indexLeaseRent,
      addQuittance,
      recordPartialRentPayment,
      addVisit,
      addInspection,
      updateInspection,
      deleteInspection,
      validateInspection,
      addBuyer,
      addSaleDeal,
      updateSaleDeal,
      advanceSaleDealStage,
      addOwnerLedgerEntry,
      recordOwnerPayout,
      addMaintenanceTicket,
      updateMaintenanceTicket,
      addSyndicBuilding,
      issueSyndicFundCall,
      recordSyndicAssembly,
      addDevProgram,
      saveDevLot,
      saveStudentBed,
      saveVacationStay,
      resetToDemoSeeds,
    },
  });
};
