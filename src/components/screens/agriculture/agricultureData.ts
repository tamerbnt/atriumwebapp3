import { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import {
  AgriParcel,
  AgriCropCycle,
  AgriTreatmentLog,
  AgriWorker,
  AgriDailyPointage,
  AgriDairyCow,
  AgriMilkingRecord,
  AgriWeighbridgeTicket,
  AgriColdStorageChamber,
  AgriStockItem,
  AgriStockMovement,
  AgriHerdHealthEvent,
  AgriIrrigationSchedule,
  AgriTradeBatch,
  AgriTradeGapMode,
} from '../../../types/index';
import { atriumActions, getGlobalState, selectCurrentBusinessConfigFromState, showToast, useAtriumSelector } from '../../../services/store';
import { buildPermissionStateFromAppState, getAuditorBlockedMessage, guardCategoryHookApi } from '../../../utils/auditorGuard';
import { dzdToCentimes } from '../../../utils/money';
import { emitGuideAction } from '../../../guide/guideStore';
import {
  cloneSnapshot,
  isApplyingUndo,
  pickLocalizedText,
  registerUndoEntry,
} from '../../../services/undoEngine';
import { isSupabaseConfigured, agricultureService, realtimeService, syncCoordinator, subscribeConcurrencyResolutions, runWithConcurrency } from '../../../lib/supabase';
import { generateIdempotencyKey } from '../../../lib/supabase/syncStatusStore';
import { isDemoModeEnabled } from '../../../lib/supabase/tenantContext';
import { DEMO_SEED_ACCOUNT_ID, DEMO_SEED_STAFF_ID } from '../../../services/seedData';
import { createCollectionContract, runTrackedSyncWrite } from '../../../lib/dataAccessContract';
import {
  hydrateUnifiedSliceFromRemote,
  pruneUnifiedBranchSlice,
  registerUnifiedCategoryHydrator,
  useUnifiedBranchSlice,
} from '../../../lib/unifiedCategoryStore';
import { isPhase2_5TableQuarantined } from '../../../config/featureFlags';
import {
  assertHarvestAllowedForParcel,
  computeCropCycleProfitability,
  computeParcelProfitability,
  computeStockConsumption,
  evaluateAnrhIrrigationRequest,
  evaluateColdStorageChamber,
  evaluateDarTreatmentOnCycle,
  evaluateMilkingBatchCompliance,
  recalculateWeighbridgeTicket,
  validateWorkerPointageAdvance,
} from '../../../utils/agricultureDepth';

export const INITIAL_PARCELS: AgriParcel[] = [];
export const INITIAL_CYCLES: AgriCropCycle[] = [];
export const INITIAL_TREATMENTS: AgriTreatmentLog[] = [];
export const INITIAL_WORKERS: AgriWorker[] = [];
export const INITIAL_POINTAGES: AgriDailyPointage[] = [];
export const INITIAL_DAIRY_COWS: AgriDairyCow[] = [];
export const INITIAL_MILKING_RECORDS: AgriMilkingRecord[] = [];
export const INITIAL_WEIGHBRIDGE_TICKETS: AgriWeighbridgeTicket[] = [];
export const INITIAL_COLD_STORAGE: AgriColdStorageChamber[] = [];
export const INITIAL_STOCK_ITEMS: AgriStockItem[] = [];
export const INITIAL_STOCK_MOVEMENTS: AgriStockMovement[] = [];
export const INITIAL_HERD_HEALTH: AgriHerdHealthEvent[] = [];
export const INITIAL_IRRIGATION_SCHEDULES: AgriIrrigationSchedule[] = [];
export const INITIAL_TRADE_BATCHES: AgriTradeBatch[] = [];

const agriDemoSeed = <T,>(items: T[]): (() => T[]) => () => (isDemoModeEnabled() ? items : []);

registerUnifiedCategoryHydrator('agriculture_farming', ({ branchId, onlyTables }) => {
  const should = (table: string) => (!onlyTables || onlyTables.has(table)) && !isPhase2_5TableQuarantined(table);
  const tier1Tasks: Array<() => Promise<void>> = [];
  const tier2Tasks: Array<() => Promise<void>> = [];

  if (should('agri_parcels')) {
    tier1Tasks.push(async () => {
      const rows = await agricultureService.fetchParcels(branchId);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'agri_parcels', rows as AgriParcel[], {
          defaultValue: isDemoModeEnabled() ? INITIAL_PARCELS : [],
          legacyLocalStorageKey: 'atrium_agri_parcels_v2',
        });
      }
    });
  }
  if (should('agri_crop_cycles')) {
    tier1Tasks.push(async () => {
      const rows = await agricultureService.fetchCropCycles(branchId);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'agri_crop_cycles', rows as AgriCropCycle[], {
          defaultValue: isDemoModeEnabled() ? INITIAL_CYCLES : [],
          legacyLocalStorageKey: 'atrium_agri_cycles_v2',
        });
      }
    });
  }
  if (should('agri_treatments')) {
    tier1Tasks.push(async () => {
      const rows = await agricultureService.fetchTreatments(branchId);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'agri_treatments', rows as AgriTreatmentLog[], {
          defaultValue: isDemoModeEnabled() ? INITIAL_TREATMENTS : [],
          legacyLocalStorageKey: 'atrium_agri_treatments_v2',
        });
      }
    });
  }
  if (should('agri_staff')) {
    tier1Tasks.push(async () => {
      const rows = await agricultureService.fetchWorkers(branchId);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'agri_workers', rows as AgriWorker[], {
          defaultValue: isDemoModeEnabled() ? INITIAL_WORKERS : [],
          legacyLocalStorageKey: 'atrium_agri_workers_v2',
        });
      }
    });
  }
  if (should('agri_sales')) {
    tier1Tasks.push(async () => {
      const rows = await agricultureService.fetchPointages(branchId);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'agri_pointages', rows as AgriDailyPointage[], {
          defaultValue: isDemoModeEnabled() ? INITIAL_POINTAGES : [],
          legacyLocalStorageKey: 'atrium_agri_pointages_v2',
        });
      }
    });
  }
  if (should('agri_harvests')) {
    tier1Tasks.push(async () => {
      const rows = await agricultureService.fetchHarvestTickets(branchId);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'agri_weighbridge', rows as AgriWeighbridgeTicket[], {
          defaultValue: isDemoModeEnabled() ? INITIAL_WEIGHBRIDGE_TICKETS : [],
          legacyLocalStorageKey: 'atrium_agri_weighbridge_v2',
        });
      }
    });
  }
  if (should('agri_livestock')) {
    tier2Tasks.push(async () => {
      const rows = await agricultureService.fetchLivestock(branchId);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'agri_dairy_cows', rows as AgriDairyCow[], {
          defaultValue: isDemoModeEnabled() ? INITIAL_DAIRY_COWS : [],
          legacyLocalStorageKey: 'atrium_agri_dairy_cows_v2',
        });
      }
    });
  }
  if (should('agri_milking_logs')) {
    tier2Tasks.push(async () => {
      const rows = await agricultureService.fetchMilkingLogs(branchId);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'agri_milking_logs', rows as AgriMilkingRecord[], {
          defaultValue: isDemoModeEnabled() ? INITIAL_MILKING_RECORDS : [],
          legacyLocalStorageKey: 'atrium_agri_milking_v2',
        });
      }
    });
  }
  if (should('agri_cold_storage')) {
    tier2Tasks.push(async () => {
      const rows = await agricultureService.fetchColdStorage(branchId);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'agri_cold_storage', rows as AgriColdStorageChamber[], {
          defaultValue: isDemoModeEnabled() ? INITIAL_COLD_STORAGE : [],
          legacyLocalStorageKey: 'atrium_agri_cold_storage_v2',
        });
      }
    });
  }
  if (should('agri_stock_items')) {
    tier2Tasks.push(async () => {
      const rows = await agricultureService.fetchStockItems(branchId);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'agri_stock_items', rows as AgriStockItem[], {
          defaultValue: isDemoModeEnabled() ? INITIAL_STOCK_ITEMS : [],
          legacyLocalStorageKey: 'atrium_agri_stock_items_v2',
        });
      }
    });
  }
  if (should('agri_stock_movements')) {
    tier2Tasks.push(async () => {
      const rows = await agricultureService.fetchStockMovements(branchId);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'agri_stock_movements', rows as AgriStockMovement[], {
          defaultValue: isDemoModeEnabled() ? INITIAL_STOCK_MOVEMENTS : [],
          legacyLocalStorageKey: 'atrium_agri_stock_movements_v2',
        });
      }
    });
  }
  if (should('agri_herd_health_events')) {
    tier2Tasks.push(async () => {
      const rows = await agricultureService.fetchHerdHealthEvents(branchId);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'agri_herd_health', rows as AgriHerdHealthEvent[], {
          defaultValue: isDemoModeEnabled() ? INITIAL_HERD_HEALTH : [],
          legacyLocalStorageKey: 'atrium_agri_herd_health_v2',
        });
      }
    });
  }
  if (should('agri_irrigation_schedules')) {
    tier2Tasks.push(async () => {
      const rows = await agricultureService.fetchIrrigationSchedules(branchId);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'agri_irrigation_schedules', rows as AgriIrrigationSchedule[], {
          defaultValue: isDemoModeEnabled() ? INITIAL_IRRIGATION_SCHEDULES : [],
          legacyLocalStorageKey: 'atrium_agri_irrigation_schedules_v2',
        });
      }
    });
  }
  if (should('agri_trade_batches')) {
    tier2Tasks.push(async () => {
      const rows = await agricultureService.fetchTradeBatches(branchId);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'agri_trade_batches', rows as AgriTradeBatch[], {
          defaultValue: isDemoModeEnabled() ? INITIAL_TRADE_BATCHES : [],
          legacyLocalStorageKey: 'atrium_agri_trade_batches_v2',
        });
      }
    });
  }

  return { tier1Tasks, tier2Tasks };
});

export const useAgricultureData = () => {
  const currentBranchId = useAtriumSelector((s) => s.currentBranchId);
  const currentBusinessId = useAtriumSelector((s) => s.currentBusinessId);
  const currentAccountId = useAtriumSelector((s) => s.account.id);
  const currentStaffId = useAtriumSelector((s) => s.currentUser.id);
  const language = useAtriumSelector((s) => s.language);
  const activeBranchId = currentBranchId || 'branch_agri_main';
  const activeBusinessId = currentBusinessId || 'biz_agri';
  const belongsToActiveBranch = useCallback(
    (item: { branchId?: string; facilityId?: string }) =>
      (item.branchId || item.facilityId || 'branch_agri_main') === activeBranchId,
    [activeBranchId]
  );
  const withBranch = <T extends object>(item: T): T =>
    ({
      ...item,
      accountId:
        (item as { accountId?: string }).accountId ||
        currentAccountId ||
        '',
      businessId: (item as { businessId?: string }).businessId || currentBusinessId || 'biz_agri',
      branchId: (item as { branchId?: string }).branchId || activeBranchId,
      staffId: (item as { staffId?: string }).staffId || currentStaffId || '',
    }) as T;

  const pendingAgriOpRef = useRef<{ opId: string; undoEntryId?: string } | null>(null);
  const getOrCreateAgriOp = useCallback(() => {
    if (pendingAgriOpRef.current) return pendingAgriOpRef.current;
    const slot = { opId: generateIdempotencyKey('agri'), undoEntryId: undefined as string | undefined };
    pendingAgriOpRef.current = slot;
    queueMicrotask(() => {
      if (pendingAgriOpRef.current === slot) {
        pendingAgriOpRef.current = null;
      }
    });
    return slot;
  }, []);

  const registerAgriUndoEntry = useCallback(
    (params: Parameters<typeof registerUndoEntry>[0]) => {
      const slot = getOrCreateAgriOp();
      const entry = registerUndoEntry({
        ...params,
        opId: params.opId || slot.opId,
        syncStatus: params.syncStatus || 'saving',
      });
      if (entry?.id && !slot.undoEntryId) {
        slot.undoEntryId = entry.id;
      }
      return entry;
    },
    [getOrCreateAgriOp]
  );

  const trackAgriWrite = useCallback(
    <TResult,>(
      table: string,
      recordId: string,
      entityLabel: string,
      write: () => Promise<TResult>,
      opts?: { opId?: string; undoEntryId?: string; emitPillToast?: boolean; pillTitle?: string }
    ) => {
      const slot = !opts?.opId && !isApplyingUndo() ? getOrCreateAgriOp() : null;
      void runTrackedSyncWrite<TResult>({
        branchId: activeBranchId,
        category: 'agriculture_farming',
        vertical: 'agriculture_farming',
        table,
        recordId,
        entityLabel,
        opId: opts?.opId ?? slot?.opId,
        undoEntryId: opts?.undoEntryId ?? slot?.undoEntryId,
        emitPillToast: opts?.emitPillToast,
        pillTitle: opts?.pillTitle,
        write,
      });
    },
    [activeBranchId, getOrCreateAgriOp]
  );

  const [parcels, setParcels] = useUnifiedBranchSlice<AgriParcel[]>(
    'agri_parcels',
    activeBranchId,
    agriDemoSeed(INITIAL_PARCELS),
    'atrium_agri_parcels_v2'
  );
  const [cropCycles, setCropCycles] = useUnifiedBranchSlice<AgriCropCycle[]>(
    'agri_crop_cycles',
    activeBranchId,
    agriDemoSeed(INITIAL_CYCLES),
    'atrium_agri_cycles_v2'
  );
  const [treatmentLogs, setTreatmentLogs] = useUnifiedBranchSlice<AgriTreatmentLog[]>(
    'agri_treatments',
    activeBranchId,
    agriDemoSeed(INITIAL_TREATMENTS),
    'atrium_agri_treatments_v2'
  );
  const [workers, setWorkers] = useUnifiedBranchSlice<AgriWorker[]>(
    'agri_workers',
    activeBranchId,
    agriDemoSeed(INITIAL_WORKERS),
    'atrium_agri_workers_v2'
  );
  const [pointages, setPointages] = useUnifiedBranchSlice<AgriDailyPointage[]>(
    'agri_pointages',
    activeBranchId,
    agriDemoSeed(INITIAL_POINTAGES),
    'atrium_agri_pointages_v2'
  );
  const [dairyCows, setDairyCows] = useUnifiedBranchSlice<AgriDairyCow[]>(
    'agri_dairy_cows',
    activeBranchId,
    agriDemoSeed(INITIAL_DAIRY_COWS),
    'atrium_agri_dairy_cows_v2'
  );
  const [milkingRecords, setMilkingRecords] = useUnifiedBranchSlice<AgriMilkingRecord[]>(
    'agri_milking_logs',
    activeBranchId,
    agriDemoSeed(INITIAL_MILKING_RECORDS),
    'atrium_agri_milking_v2'
  );
  const [weighbridgeTickets, setWeighbridgeTickets] = useUnifiedBranchSlice<AgriWeighbridgeTicket[]>(
    'agri_weighbridge',
    activeBranchId,
    agriDemoSeed(INITIAL_WEIGHBRIDGE_TICKETS),
    'atrium_agri_weighbridge_v2'
  );
  const [coldStorageChambers, setColdStorageChambers] = useUnifiedBranchSlice<AgriColdStorageChamber[]>(
    'agri_cold_storage',
    activeBranchId,
    agriDemoSeed(INITIAL_COLD_STORAGE),
    'atrium_agri_cold_storage_v2'
  );
  const [stockItems, setStockItems] = useUnifiedBranchSlice<AgriStockItem[]>(
    'agri_stock_items',
    activeBranchId,
    agriDemoSeed(INITIAL_STOCK_ITEMS),
    'atrium_agri_stock_items_v2'
  );
  const [stockMovements, setStockMovements] = useUnifiedBranchSlice<AgriStockMovement[]>(
    'agri_stock_movements',
    activeBranchId,
    agriDemoSeed(INITIAL_STOCK_MOVEMENTS),
    'atrium_agri_stock_movements_v2'
  );
  const [herdHealthEvents, setHerdHealthEvents] = useUnifiedBranchSlice<AgriHerdHealthEvent[]>(
    'agri_herd_health',
    activeBranchId,
    agriDemoSeed(INITIAL_HERD_HEALTH),
    'atrium_agri_herd_health_v2'
  );
  const [irrigationSchedules, setIrrigationSchedules] = useUnifiedBranchSlice<AgriIrrigationSchedule[]>(
    'agri_irrigation_schedules',
    activeBranchId,
    agriDemoSeed(INITIAL_IRRIGATION_SCHEDULES),
    'atrium_agri_irrigation_schedules_v2'
  );
  const [tradeBatches, setTradeBatches] = useUnifiedBranchSlice<AgriTradeBatch[]>(
    'agri_trade_batches',
    activeBranchId,
    agriDemoSeed(INITIAL_TRADE_BATCHES),
    'atrium_agri_trade_batches_v2'
  );
  const [activeTradeMode, setActiveTradeMode] = useUnifiedBranchSlice<AgriTradeGapMode>(
    'agri_trade_mode',
    activeBranchId,
    'poultry',
    'atrium_agri_trade_mode_v2'
  );

  const [selectedParcelId, setSelectedParcelId] = useState<string>('');

  useEffect(() => {
    atriumActions.syncGroupBEntities({ agriTickets: weighbridgeTickets }, activeBranchId);
  }, [weighbridgeTickets, activeBranchId]);

  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    void atriumActions.ensureCategoryHydrated(activeBranchId, 'agriculture_farming');
  }, [activeBranchId]);

  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    let cancelled = false;
    const watchedTables = [
      'agri_parcels',
      'agri_crop_cycles',
      'agri_treatments',
      'agri_staff',
      'agri_sales',
      'agri_livestock',
      'agri_milking_logs',
      'agri_harvests',
      'agri_cold_storage',
      'agri_stock_items',
      'agri_stock_movements',
      'agri_herd_health_events',
      'agri_irrigation_schedules',
      'agri_trade_batches',
    ].filter((tbl) => !isPhase2_5TableQuarantined(tbl));

    return realtimeService.subscribeTableChanges(watchedTables, (changedTables, deletedIdsByTable) => {
      const prune = (table: string, sliceKey: string) => {
        const ids = deletedIdsByTable[table];
        if (!ids || ids.length === 0) return;
        pruneUnifiedBranchSlice(activeBranchId, sliceKey, ids);
      };

      prune('agri_parcels', 'agri_parcels');
      prune('agri_crop_cycles', 'agri_crop_cycles');
      prune('agri_treatments', 'agri_treatments');
      prune('agri_staff', 'agri_workers');
      prune('agri_sales', 'agri_pointages');
      prune('agri_livestock', 'agri_dairy_cows');
      prune('agri_milking_logs', 'agri_milking_logs');
      prune('agri_harvests', 'agri_weighbridge');
      prune('agri_cold_storage', 'agri_cold_storage');
      prune('agri_stock_items', 'agri_stock_items');
      prune('agri_stock_movements', 'agri_stock_movements');
      prune('agri_herd_health_events', 'agri_herd_health');
      prune('agri_irrigation_schedules', 'agri_irrigation_schedules');
      prune('agri_trade_batches', 'agri_trade_batches');

      const changedSet = new Set(changedTables);
      const tasks: Array<() => Promise<void>> = [];

      if (changedSet.has('agri_parcels')) {
        tasks.push(async () => {
          const rows = await agricultureService.fetchParcels(activeBranchId);
          if (!cancelled && rows.length > 0) hydrateUnifiedSliceFromRemote(activeBranchId, 'agri_parcels', rows as AgriParcel[]);
        });
      }
      if (changedSet.has('agri_crop_cycles')) {
        tasks.push(async () => {
          const rows = await agricultureService.fetchCropCycles(activeBranchId);
          if (!cancelled && rows.length > 0) hydrateUnifiedSliceFromRemote(activeBranchId, 'agri_crop_cycles', rows as AgriCropCycle[]);
        });
      }
      if (changedSet.has('agri_treatments')) {
        tasks.push(async () => {
          const rows = await agricultureService.fetchTreatments(activeBranchId);
          if (!cancelled && rows.length > 0) hydrateUnifiedSliceFromRemote(activeBranchId, 'agri_treatments', rows as AgriTreatmentLog[]);
        });
      }
      if (changedSet.has('agri_staff')) {
        tasks.push(async () => {
          const rows = await agricultureService.fetchWorkers(activeBranchId);
          if (!cancelled && rows.length > 0) hydrateUnifiedSliceFromRemote(activeBranchId, 'agri_workers', rows as AgriWorker[]);
        });
      }
      if (changedSet.has('agri_sales')) {
        tasks.push(async () => {
          const rows = await agricultureService.fetchPointages(activeBranchId);
          if (!cancelled && rows.length > 0) hydrateUnifiedSliceFromRemote(activeBranchId, 'agri_pointages', rows as AgriDailyPointage[]);
        });
      }
      if (changedSet.has('agri_livestock')) {
        tasks.push(async () => {
          const rows = await agricultureService.fetchLivestock(activeBranchId);
          if (!cancelled && rows.length > 0) hydrateUnifiedSliceFromRemote(activeBranchId, 'agri_dairy_cows', rows as AgriDairyCow[]);
        });
      }
      if (changedSet.has('agri_milking_logs')) {
        tasks.push(async () => {
          const rows = await agricultureService.fetchMilkingLogs(activeBranchId);
          if (!cancelled && rows.length > 0) hydrateUnifiedSliceFromRemote(activeBranchId, 'agri_milking_logs', rows as AgriMilkingRecord[]);
        });
      }
      if (changedSet.has('agri_harvests')) {
        tasks.push(async () => {
          const rows = await agricultureService.fetchHarvestTickets(activeBranchId);
          if (!cancelled && rows.length > 0) hydrateUnifiedSliceFromRemote(activeBranchId, 'agri_weighbridge', rows as AgriWeighbridgeTicket[]);
        });
      }
      if (changedSet.has('agri_cold_storage')) {
        tasks.push(async () => {
          const rows = await agricultureService.fetchColdStorage(activeBranchId);
          if (!cancelled && rows.length > 0) hydrateUnifiedSliceFromRemote(activeBranchId, 'agri_cold_storage', rows as AgriColdStorageChamber[]);
        });
      }
      if (changedSet.has('agri_stock_items')) {
        tasks.push(async () => {
          const rows = await agricultureService.fetchStockItems(activeBranchId);
          if (!cancelled && rows.length > 0) hydrateUnifiedSliceFromRemote(activeBranchId, 'agri_stock_items', rows as AgriStockItem[]);
        });
      }
      if (changedSet.has('agri_stock_movements')) {
        tasks.push(async () => {
          const rows = await agricultureService.fetchStockMovements(activeBranchId);
          if (!cancelled && rows.length > 0) hydrateUnifiedSliceFromRemote(activeBranchId, 'agri_stock_movements', rows as AgriStockMovement[]);
        });
      }
      if (changedSet.has('agri_herd_health_events')) {
        tasks.push(async () => {
          const rows = await agricultureService.fetchHerdHealthEvents(activeBranchId);
          if (!cancelled && rows.length > 0) hydrateUnifiedSliceFromRemote(activeBranchId, 'agri_herd_health', rows as AgriHerdHealthEvent[]);
        });
      }
      if (changedSet.has('agri_irrigation_schedules')) {
        tasks.push(async () => {
          const rows = await agricultureService.fetchIrrigationSchedules(activeBranchId);
          if (!cancelled && rows.length > 0) hydrateUnifiedSliceFromRemote(activeBranchId, 'agri_irrigation_schedules', rows as AgriIrrigationSchedule[]);
        });
      }
      if (changedSet.has('agri_trade_batches')) {
        tasks.push(async () => {
          const rows = await agricultureService.fetchTradeBatches(activeBranchId);
          if (!cancelled && rows.length > 0) hydrateUnifiedSliceFromRemote(activeBranchId, 'agri_trade_batches', rows as AgriTradeBatch[]);
        });
      }

      if (tasks.length > 0) {
        void syncCoordinator.runSingleFlight(
          `agriculture:rt:${activeBranchId}:${[...changedSet].sort().join(',')}`,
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
      if (evt.table === 'agri_parcels') {
        tasks.push(async () => {
          const rows = await agricultureService.fetchParcels(activeBranchId);
          if (!cancelled && rows.length > 0) hydrateUnifiedSliceFromRemote(activeBranchId, 'agri_parcels', rows as AgriParcel[]);
        });
      } else if (evt.table === 'agri_crop_cycles') {
        tasks.push(async () => {
          const rows = await agricultureService.fetchCropCycles(activeBranchId);
          if (!cancelled && rows.length > 0) hydrateUnifiedSliceFromRemote(activeBranchId, 'agri_crop_cycles', rows as AgriCropCycle[]);
        });
      } else if (evt.table === 'agri_treatments') {
        tasks.push(async () => {
          const rows = await agricultureService.fetchTreatments(activeBranchId);
          if (!cancelled && rows.length > 0) hydrateUnifiedSliceFromRemote(activeBranchId, 'agri_treatments', rows as AgriTreatmentLog[]);
        });
      } else if (evt.table === 'agri_staff') {
        tasks.push(async () => {
          const rows = await agricultureService.fetchWorkers(activeBranchId);
          if (!cancelled && rows.length > 0) hydrateUnifiedSliceFromRemote(activeBranchId, 'agri_workers', rows as AgriWorker[]);
        });
      } else if (evt.table === 'agri_sales') {
        tasks.push(async () => {
          const rows = await agricultureService.fetchPointages(activeBranchId);
          if (!cancelled && rows.length > 0) hydrateUnifiedSliceFromRemote(activeBranchId, 'agri_pointages', rows as AgriDailyPointage[]);
        });
      } else if (evt.table === 'agri_livestock') {
        tasks.push(async () => {
          const rows = await agricultureService.fetchLivestock(activeBranchId);
          if (!cancelled && rows.length > 0) hydrateUnifiedSliceFromRemote(activeBranchId, 'agri_dairy_cows', rows as AgriDairyCow[]);
        });
      } else if (evt.table === 'agri_milking_logs') {
        tasks.push(async () => {
          const rows = await agricultureService.fetchMilkingLogs(activeBranchId);
          if (!cancelled && rows.length > 0) hydrateUnifiedSliceFromRemote(activeBranchId, 'agri_milking_logs', rows as AgriMilkingRecord[]);
        });
      } else if (evt.table === 'agri_harvests') {
        tasks.push(async () => {
          const rows = await agricultureService.fetchHarvestTickets(activeBranchId);
          if (!cancelled && rows.length > 0) hydrateUnifiedSliceFromRemote(activeBranchId, 'agri_weighbridge', rows as AgriWeighbridgeTicket[]);
        });
      } else if (evt.table === 'agri_cold_storage') {
        tasks.push(async () => {
          const rows = await agricultureService.fetchColdStorage(activeBranchId);
          if (!cancelled && rows.length > 0) hydrateUnifiedSliceFromRemote(activeBranchId, 'agri_cold_storage', rows as AgriColdStorageChamber[]);
        });
      } else if (evt.table === 'agri_stock_items') {
        tasks.push(async () => {
          const rows = await agricultureService.fetchStockItems(activeBranchId);
          if (!cancelled && rows.length > 0) hydrateUnifiedSliceFromRemote(activeBranchId, 'agri_stock_items', rows as AgriStockItem[]);
        });
      } else if (evt.table === 'agri_stock_movements') {
        tasks.push(async () => {
          const rows = await agricultureService.fetchStockMovements(activeBranchId);
          if (!cancelled && rows.length > 0) hydrateUnifiedSliceFromRemote(activeBranchId, 'agri_stock_movements', rows as AgriStockMovement[]);
        });
      } else if (evt.table === 'agri_herd_health_events') {
        tasks.push(async () => {
          const rows = await agricultureService.fetchHerdHealthEvents(activeBranchId);
          if (!cancelled && rows.length > 0) hydrateUnifiedSliceFromRemote(activeBranchId, 'agri_herd_health', rows as AgriHerdHealthEvent[]);
        });
      } else if (evt.table === 'agri_irrigation_schedules') {
        tasks.push(async () => {
          const rows = await agricultureService.fetchIrrigationSchedules(activeBranchId);
          if (!cancelled && rows.length > 0) hydrateUnifiedSliceFromRemote(activeBranchId, 'agri_irrigation_schedules', rows as AgriIrrigationSchedule[]);
        });
      } else if (evt.table === 'agri_trade_batches') {
        tasks.push(async () => {
          const rows = await agricultureService.fetchTradeBatches(activeBranchId);
          if (!cancelled && rows.length > 0) hydrateUnifiedSliceFromRemote(activeBranchId, 'agri_trade_batches', rows as AgriTradeBatch[]);
        });
      }

      if (tasks.length > 0) {
        void syncCoordinator.runSingleFlight(
          `agriculture:res:${activeBranchId}:${evt.table}`,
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
    parcels,
    cropCycles,
    treatmentLogs,
    workers,
    pointages,
    dairyCows,
    milkingRecords,
    weighbridgeTickets,
    coldStorageChambers,
    stockItems,
    stockMovements,
    herdHealthEvents,
    irrigationSchedules,
    tradeBatches,
  });
  latestRef.current = {
    parcels,
    cropCycles,
    treatmentLogs,
    workers,
    pointages,
    dairyCows,
    milkingRecords,
    weighbridgeTickets,
    coldStorageChambers,
    stockItems,
    stockMovements,
    herdHealthEvents,
    irrigationSchedules,
    tradeBatches,
  };

  const restoreAt = <T extends { id: string }>(
    setter: (updater: T[] | ((prev: T[]) => T[])) => void,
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

  const allocAgriDocNumber = (docType: string, prefix: string, dateIso?: string): string => {
    const d = (dateIso || new Date().toISOString().split('T')[0]).slice(0, 10);
    try {
      const res = atriumActions.allocateDocumentNumber(docType as never, d, prefix);
      if (res?.formattedNumber) return res.formattedNumber;
    } catch {
      // Fallback below
    }
    return `${prefix}-${d.replace(/-/g, '')}-${String(Math.floor(Date.now() % 10000)).padStart(4, '0')}`;
  };

  const postWeighbridgeFinancials = (ticket: AgriWeighbridgeTicket, paidAmount: number, refKey: string) => {
    if (paidAmount <= 0) return;
    const activeCurrency = (selectCurrentBusinessConfigFromState(getGlobalState())?.currency || 'DZD') as 'DZD';
    const paymentDate = (ticket.date || ticket.harvestDate || new Date().toISOString().slice(0, 10)).slice(0, 10);
    const isBank = ticket.paymentMethod === 'bank_transfer' || ticket.paymentMethod === 'check' || ticket.paymentMethod === 'baridimob';
    const treasuryCode = isBank ? '512000' : '531000';
    const treasuryLabel = isBank ? 'Banque Domaine' : 'Caisse Domaine';
    const paidC = dzdToCentimes(paidAmount);
    try {
      atriumActions.recordUnifiedPayment({
        sourceVertical: 'agriculture_farming',
        partyId: ticket.crmPartyId,
        partyName: ticket.buyerName || ticket.destinationWholesaleMarket || 'Mandataire Gros',
        method: isBank ? 'transfer' : 'cash',
        direction: 'inflow',
        amountDzd: paidAmount,
        currency: activeCurrency,
        paymentDate,
        notes: `Vente gros ${ticket.ticketNumber} · ${ticket.cropDesignation}`,
        idempotencyKey: `agri_wb_pay_${ticket.id}_${refKey}`,
        skipRewardEvent: true,
        skipScfPosting: true,
      });
      atriumActions.postManualJournalEntry({
        journalCode: isBank ? 'BQ' : 'CA',
        entryDate: paymentDate,
        pieceRef: ticket.ticketNumber || `PES-${ticket.id.slice(0, 8)}`,
        libelle: `Encaissement vente gros ${ticket.cropDesignation} — ${ticket.buyerName || ticket.destinationWholesaleMarket}`,
        sourceVertical: 'agriculture_farming',
        sourceEventType: 'sale_invoice',
        sourceDocId: ticket.id,
        idempotencyKey: `agri_wb_scf_${ticket.id}_${refKey}`,
        currency: activeCurrency,
        fxRate: 1,
        lines: [
          { accountCode: treasuryCode, accountLabel: treasuryLabel, debitCentimes: paidC, creditCentimes: 0 },
          { accountCode: '701000', accountLabel: `Ventes produits agricoles — ${ticket.cropDesignation}`, debitCentimes: 0, creditCentimes: paidC },
        ],
        silentSuccessToast: true,
      });
    } catch {
      // Non-blocking finance hook
    }
  };

  const postPointagePayrollFinancials = (pointage: AgriDailyPointage, paidAmount: number, suffix: string) => {
    if (paidAmount <= 0) return;
    const activeCurrency = (selectCurrentBusinessConfigFromState(getGlobalState())?.currency || 'DZD') as 'DZD';
    const payDate = (pointage.date || new Date().toISOString().slice(0, 10)).slice(0, 10);
    const amountC = dzdToCentimes(paidAmount);
    try {
      atriumActions.recordUnifiedPayment({
        sourceVertical: 'agriculture_farming',
        partyName: pointage.workerName,
        method: 'cash',
        direction: 'outflow',
        amountDzd: paidAmount,
        currency: activeCurrency,
        paymentDate: payDate,
        notes: `Paie tâcheron ${pointage.workerName} (${pointage.cratesCollected} caisses)`,
        idempotencyKey: `agri_pnt_pay_${pointage.id}_${suffix}`,
        skipRewardEvent: true,
        skipScfPosting: true,
      });
      atriumActions.postManualJournalEntry({
        journalCode: 'CA',
        entryDate: payDate,
        pieceRef: `PNT-${pointage.id.slice(0, 8)}`,
        libelle: `Règlement main-d'œuvre récolte — ${pointage.workerName}`,
        sourceVertical: 'agriculture_farming',
        sourceEventType: 'payroll_run',
        sourceDocId: pointage.id,
        idempotencyKey: `agri_pnt_scf_${pointage.id}_${suffix}`,
        currency: activeCurrency,
        fxRate: 1,
        lines: [
          { accountCode: '631000', accountLabel: `Rémunération tâcherons — ${pointage.workerName}`, debitCentimes: amountC, creditCentimes: 0 },
          { accountCode: '531000', accountLabel: `Caisse exploitation — ${pointage.workerName}`, debitCentimes: 0, creditCentimes: amountC },
        ],
        silentSuccessToast: true,
      });
    } catch {
      // Non-blocking finance hook
    }
  };

  // Parcel handlers
  const parcelsContract = useMemo(
    () =>
      createCollectionContract<AgriParcel>({
        table: 'agri_parcels',
        vertical: 'agriculture_farming',
        getItems: () => latestRef.current.parcels,
        setItems: setParcels,
        scope: {
          getBusinessId: () => activeBusinessId,
          getBranchId: () => activeBranchId,
          getLanguage: () => language,
          getActorStaffId: () => currentStaffId,
          scopeItem: (entry) => withBranch(entry),
        },
        remote: {
          upsert: (entry) => agricultureService.upsertParcel(entry),
          softDelete: (id, actorId) => agricultureService.deleteParcel(id, actorId),
        },
      }),
    [activeBusinessId, activeBranchId, currentStaffId, language]
  );

  const addParcel = (parcel: AgriParcel) => {
    emitGuideAction('agri_add_parcel');
    void parcelsContract.create(parcel, {
      entityLabel: parcel.code || parcel.name,
      summary: {
        fr: `Parcelle ${parcel.name} ajoutée`,
        en: `Parcel ${parcel.name} added`,
        ar: `تمت إضافة القطعة ${parcel.name}`,
      },
    });
  };

  const updateParcel = (parcel: AgriParcel) => {
    void parcelsContract.update(parcel.id, parcel, {
      entityLabel: parcel.code || parcel.name,
      summary: {
        fr: `Parcelle ${parcel.name} modifiée`,
        en: `Parcel ${parcel.name} updated`,
        ar: `تم تعديل القطعة ${parcel.name}`,
      },
    });
  };

  const deleteParcel = (id: string) => {
    const existing = latestRef.current.parcels.find((p) => p.id === id);
    void parcelsContract.delete(id, {
      entityLabel: existing?.code || existing?.name || id,
      summary: existing
        ? {
            fr: `Parcelle ${existing.name} supprimée`,
            en: `Parcel ${existing.name} deleted`,
            ar: `تم حذف القطعة ${existing.name}`,
          }
        : undefined,
    });
  };

  // Crop cycle handlers
  const addCropCycle = (cycle: AgriCropCycle) => {
    const scoped = withBranch(cycle);
    const snap = cloneSnapshot(scoped);
    const parcelName = latestRef.current.parcels.find((p) => p.id === scoped.parcelId)?.name;
    setCropCycles((prev) => [scoped, ...prev]);
    emitGuideAction('agri_add_crop');
    trackAgriWrite('agri_crop_cycles', scoped.id, scoped.cropName, () =>
      agricultureService.upsertCropCycle(scoped, parcelName)
    );

    registerAgriUndoEntry({
      vertical: 'agriculture_farming',
      operationType: 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: scoped.cropName,
      summary: pickLocalizedText(language, {
        fr: `Cycle cultural ${scoped.cropName} créé`,
        en: `Crop cycle ${scoped.cropName} created`,
        ar: `تم إنشاء الدورة الزراعية ${scoped.cropName}`,
      }),
      undo: () => {
        setCropCycles((prev) => prev.filter((c) => c.id !== snap.id));
        trackAgriWrite('agri_crop_cycles', snap.id, snap.cropName, () =>
          agricultureService.deleteCropCycle(snap.id, currentStaffId)
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setCropCycles((prev) => (prev.some((c) => c.id === re.id) ? prev : [re, ...prev]));
        trackAgriWrite('agri_crop_cycles', re.id, re.cropName, () =>
          syncCoordinator
            .restoreRow('agri_crop_cycles', re.id, currentStaffId)
            .then(() => agricultureService.upsertCropCycle(re, parcelName))
        );
      },
    });
  };

  const updateCropCycle = (cycle: AgriCropCycle) => {
    const scoped = withBranch(cycle);
    const existing = latestRef.current.cropCycles.find((c) => c.id === scoped.id);
    const prevSnap = existing ? cloneSnapshot(existing) : null;
    const nextSnap = cloneSnapshot(scoped);
    const parcelName = latestRef.current.parcels.find((p) => p.id === scoped.parcelId)?.name;
    setCropCycles((prev) => prev.map((c) => (c.id === scoped.id ? scoped : c)));
    trackAgriWrite('agri_crop_cycles', scoped.id, scoped.cropName, () =>
      agricultureService.upsertCropCycle(scoped, parcelName)
    );

    if (prevSnap) {
      registerAgriUndoEntry({
        vertical: 'agriculture_farming',
        operationType: 'edit',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: nextSnap.cropName,
        summary: pickLocalizedText(language, {
          fr: `Cycle cultural ${nextSnap.cropName} modifié`,
          en: `Crop cycle ${nextSnap.cropName} updated`,
          ar: `تم تعديل الدورة الزراعية ${nextSnap.cropName}`,
        }),
        undo: () => {
          const prevCopy = cloneSnapshot(prevSnap);
          setCropCycles((prev) => prev.map((c) => (c.id === prevCopy.id ? prevCopy : c)));
          trackAgriWrite('agri_crop_cycles', prevCopy.id, prevCopy.cropName, () =>
            agricultureService.upsertCropCycle(withBranch(prevCopy), parcelName)
          );
        },
        redo: () => {
          const nextCopy = cloneSnapshot(nextSnap);
          setCropCycles((prev) => prev.map((c) => (c.id === nextCopy.id ? nextCopy : c)));
          trackAgriWrite('agri_crop_cycles', nextCopy.id, nextCopy.cropName, () =>
            agricultureService.upsertCropCycle(nextCopy, parcelName)
          );
        },
      });
    }
  };

  const deleteCropCycle = (id: string) => {
    const idx = latestRef.current.cropCycles.findIndex((c) => c.id === id);
    const existing = idx >= 0 ? cloneSnapshot(latestRef.current.cropCycles[idx]) : null;
    const parcelName = existing ? latestRef.current.parcels.find((p) => p.id === existing.parcelId)?.name : undefined;
    setCropCycles((prev) => prev.filter((c) => c.id !== id));
    trackAgriWrite('agri_crop_cycles', id, existing?.cropName || id, () =>
      agricultureService.deleteCropCycle(id, currentStaffId)
    );

    if (existing) {
      registerAgriUndoEntry({
        vertical: 'agriculture_farming',
        operationType: 'delete',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: existing.cropName,
        summary: pickLocalizedText(language, {
          fr: `Cycle cultural ${existing.cropName} supprimé`,
          en: `Crop cycle ${existing.cropName} deleted`,
          ar: `تم حذف الدورة الزراعية ${existing.cropName}`,
        }),
        undo: () => {
          restoreAt(setCropCycles, existing, idx);
          trackAgriWrite('agri_crop_cycles', existing.id, existing.cropName, () =>
            syncCoordinator
              .restoreRow('agri_crop_cycles', existing.id, currentStaffId)
              .then(() => agricultureService.upsertCropCycle(withBranch(cloneSnapshot(existing)), parcelName))
          );
        },
        redo: () => {
          setCropCycles((prev) => prev.filter((c) => c.id !== existing.id));
          trackAgriWrite('agri_crop_cycles', existing.id, existing.cropName, () =>
            agricultureService.deleteCropCycle(existing.id, currentStaffId)
          );
        },
      });
    }
  };

  // Treatment handlers (with DAR lockout transition from ready_harvest / Harvesting)
  const addTreatmentLog = (treatment: AgriTreatmentLog): { ok: boolean; code?: string } => {
    const scopedTreatment = withBranch(treatment);
    const snapTreatment = cloneSnapshot(scopedTreatment);
    const targetParcel = latestRef.current.parcels.find((p) => p.id === scopedTreatment.parcelId);
    const existingCycle =
      scopedTreatment.cropCycleId
        ? latestRef.current.cropCycles.find((c) => c.id === scopedTreatment.cropCycleId)
        : latestRef.current.cropCycles.find(
            (c) => c.parcelId === scopedTreatment.parcelId && c.currentPhase !== 'closed'
          );
    const guard = evaluateDarTreatmentOnCycle({
      parcel: targetParcel,
      cropCycle: existingCycle,
      treatmentDate: scopedTreatment.treatmentDate,
      darDays: scopedTreatment.darDays,
    });
    scopedTreatment.harvestAllowedDate = guard.harvestAllowedDate;

    const prevCycleSnap = existingCycle ? cloneSnapshot(existingCycle) : null;
    const prevParcelSnap = targetParcel ? cloneSnapshot(targetParcel) : null;

    const updatedCycle: AgriCropCycle | null =
      existingCycle && guard.requiresDarLockout
        ? {
            ...existingCycle,
            currentPhase: 'treatment_locked',
            activeDarLockoutUntil: guard.harvestAllowedDate,
            activePestWarning: `DAR Actif: ${scopedTreatment.commercialProductName} (${scopedTreatment.darDays}j)`,
          }
        : null;
    const updatedParcel: AgriParcel | null =
      targetParcel && guard.updatedParcelStatus && guard.updatedParcelStatus !== targetParcel.status
        ? { ...targetParcel, status: guard.updatedParcelStatus }
        : null;

    const nextCycleSnap = updatedCycle ? cloneSnapshot(updatedCycle) : null;
    const nextParcelSnap = updatedParcel ? cloneSnapshot(updatedParcel) : null;

    setTreatmentLogs((prev) => [scopedTreatment, ...prev]);
    emitGuideAction('agri_add_crop');
    trackAgriWrite('agri_treatments', scopedTreatment.id, scopedTreatment.commercialProductName, () =>
      agricultureService.upsertTreatment(scopedTreatment)
    );

    if (updatedCycle) {
      setCropCycles((prev) => prev.map((c) => (c.id === updatedCycle.id ? updatedCycle : c)));
      trackAgriWrite('agri_crop_cycles', updatedCycle.id, updatedCycle.cropName, () =>
        agricultureService.upsertCropCycle(updatedCycle, targetParcel?.name)
      );
    }
    if (updatedParcel) {
      setParcels((prev) => prev.map((p) => (p.id === updatedParcel.id ? updatedParcel : p)));
      trackAgriWrite('agri_parcels', updatedParcel.id, updatedParcel.name, () =>
        agricultureService.upsertParcel(updatedParcel)
      );
    }

    if (guard.triggeredLockoutOnReadyHarvest) {
      showToast({
        type: 'warning',
        title: pickLocalizedText(language, {
          fr: 'Verrouillage DAR automatique',
          en: 'Automatic DAR Lockout',
          ar: 'حظر الجني التلقائي (DAR)',
        }),
        message: pickLocalizedText(language, {
          fr: `Cycle passé de Prêt à Récolter à Verrouillé DAR jusqu'au ${guard.harvestAllowedDate}.`,
          en: `Cycle transitioned from Ready to Harvest to DAR Locked until ${guard.harvestAllowedDate}.`,
          ar: `تم قفل المحصول بسبب فترة الأمان حتى ${guard.harvestAllowedDate}.`,
        }),
      });
    }

    registerAgriUndoEntry({
      vertical: 'agriculture_farming',
      operationType: 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: scopedTreatment.commercialProductName,
      summary: pickLocalizedText(language, {
        fr: `Traitement ${scopedTreatment.commercialProductName} enregistré`,
        en: `Treatment ${scopedTreatment.commercialProductName} recorded`,
        ar: `تم تسجيل المعالجة ${scopedTreatment.commercialProductName}`,
      }),
      undo: () => {
        setTreatmentLogs((prev) => prev.filter((t) => t.id !== snapTreatment.id));
        trackAgriWrite('agri_treatments', snapTreatment.id, snapTreatment.commercialProductName, () =>
          agricultureService.deleteTreatment(snapTreatment.id, currentStaffId)
        );
        if (prevCycleSnap) {
          const prevCycleCopy = cloneSnapshot(prevCycleSnap);
          setCropCycles((prev) => prev.map((c) => (c.id === prevCycleCopy.id ? prevCycleCopy : c)));
          trackAgriWrite('agri_crop_cycles', prevCycleCopy.id, prevCycleCopy.cropName, () =>
            agricultureService.upsertCropCycle(withBranch(prevCycleCopy), targetParcel?.name)
          );
        }
        if (prevParcelSnap) {
          const prevParcelCopy = cloneSnapshot(prevParcelSnap);
          setParcels((prev) => prev.map((p) => (p.id === prevParcelCopy.id ? prevParcelCopy : p)));
          trackAgriWrite('agri_parcels', prevParcelCopy.id, prevParcelCopy.name, () =>
            agricultureService.upsertParcel(withBranch(prevParcelCopy))
          );
        }
      },
      redo: () => {
        const re = cloneSnapshot(snapTreatment);
        setTreatmentLogs((prev) => (prev.some((t) => t.id === re.id) ? prev : [re, ...prev]));
        trackAgriWrite('agri_treatments', re.id, re.commercialProductName, () =>
          syncCoordinator
            .restoreRow('agri_treatments', re.id, currentStaffId)
            .then(() => agricultureService.upsertTreatment(re))
        );
        if (nextCycleSnap) {
          const nextCycleCopy = cloneSnapshot(nextCycleSnap);
          setCropCycles((prev) => prev.map((c) => (c.id === nextCycleCopy.id ? nextCycleCopy : c)));
          trackAgriWrite('agri_crop_cycles', nextCycleCopy.id, nextCycleCopy.cropName, () =>
            agricultureService.upsertCropCycle(withBranch(nextCycleCopy), targetParcel?.name)
          );
        }
        if (nextParcelSnap) {
          const nextParcelCopy = cloneSnapshot(nextParcelSnap);
          setParcels((prev) => prev.map((p) => (p.id === nextParcelCopy.id ? nextParcelCopy : p)));
          trackAgriWrite('agri_parcels', nextParcelCopy.id, nextParcelCopy.name, () =>
            agricultureService.upsertParcel(withBranch(nextParcelCopy))
          );
        }
      },
    });
    return { ok: true, code: guard.warningCode };
  };

  const updateTreatmentLog = (treatment: AgriTreatmentLog): { ok: boolean } => {
    const scoped = withBranch(treatment);
    const targetParcel = latestRef.current.parcels.find((p) => p.id === scoped.parcelId);
    const targetCycle = scoped.cropCycleId
      ? latestRef.current.cropCycles.find((c) => c.id === scoped.cropCycleId)
      : undefined;
    const guard = evaluateDarTreatmentOnCycle({
      parcel: targetParcel,
      cropCycle: targetCycle,
      treatmentDate: scoped.treatmentDate,
      darDays: scoped.darDays,
    });
    scoped.harvestAllowedDate = guard.harvestAllowedDate;

    const existing = latestRef.current.treatmentLogs.find((t) => t.id === scoped.id);
    const prevSnap = existing ? cloneSnapshot(existing) : null;
    const nextSnap = cloneSnapshot(scoped);
    setTreatmentLogs((prev) => prev.map((t) => (t.id === scoped.id ? scoped : t)));
    trackAgriWrite('agri_treatments', scoped.id, scoped.commercialProductName, () =>
      agricultureService.upsertTreatment(scoped)
    );

    if (targetCycle && guard.requiresDarLockout) {
      const lockedCycle: AgriCropCycle = {
        ...targetCycle,
        currentPhase: 'treatment_locked',
        activeDarLockoutUntil: guard.harvestAllowedDate,
        activePestWarning: `DAR Actif: ${scoped.commercialProductName} (${scoped.darDays}j)`,
      };
      setCropCycles((prev) => prev.map((c) => (c.id === lockedCycle.id ? lockedCycle : c)));
      trackAgriWrite('agri_crop_cycles', lockedCycle.id, lockedCycle.cropName, () =>
        agricultureService.upsertCropCycle(lockedCycle, targetParcel?.name)
      );
    }

    if (prevSnap) {
      registerAgriUndoEntry({
        vertical: 'agriculture_farming',
        operationType: 'edit',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: nextSnap.commercialProductName,
        summary: pickLocalizedText(language, {
          fr: `Traitement ${nextSnap.commercialProductName} modifié`,
          en: `Treatment ${nextSnap.commercialProductName} updated`,
          ar: `تم تعديل المعالجة ${nextSnap.commercialProductName}`,
        }),
        undo: () => {
          const prevCopy = cloneSnapshot(prevSnap);
          setTreatmentLogs((prev) => prev.map((t) => (t.id === prevCopy.id ? prevCopy : t)));
          trackAgriWrite('agri_treatments', prevCopy.id, prevCopy.commercialProductName, () =>
            agricultureService.upsertTreatment(withBranch(prevCopy))
          );
        },
        redo: () => {
          const nextCopy = cloneSnapshot(nextSnap);
          setTreatmentLogs((prev) => prev.map((t) => (t.id === nextCopy.id ? nextCopy : t)));
          trackAgriWrite('agri_treatments', nextCopy.id, nextCopy.commercialProductName, () =>
            agricultureService.upsertTreatment(nextCopy)
          );
        },
      });
    }
    return { ok: true };
  };

  const deleteTreatmentLog = (id: string) => {
    const idx = latestRef.current.treatmentLogs.findIndex((t) => t.id === id);
    const existing = idx >= 0 ? cloneSnapshot(latestRef.current.treatmentLogs[idx]) : null;
    setTreatmentLogs((prev) => prev.filter((t) => t.id !== id));
    trackAgriWrite('agri_treatments', id, existing?.commercialProductName || id, () =>
      agricultureService.deleteTreatment(id, currentStaffId)
    );

    if (existing) {
      registerAgriUndoEntry({
        vertical: 'agriculture_farming',
        operationType: 'delete',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: existing.commercialProductName,
        summary: pickLocalizedText(language, {
          fr: `Traitement ${existing.commercialProductName} supprimé`,
          en: `Treatment ${existing.commercialProductName} deleted`,
          ar: `تم حذف المعالجة ${existing.commercialProductName}`,
        }),
        undo: () => {
          restoreAt(setTreatmentLogs, existing, idx);
          trackAgriWrite('agri_treatments', existing.id, existing.commercialProductName, () =>
            syncCoordinator
              .restoreRow('agri_treatments', existing.id, currentStaffId)
              .then(() => agricultureService.upsertTreatment(withBranch(cloneSnapshot(existing))))
          );
        },
        redo: () => {
          setTreatmentLogs((prev) => prev.filter((t) => t.id !== existing.id));
          trackAgriWrite('agri_treatments', existing.id, existing.commercialProductName, () =>
            agricultureService.deleteTreatment(existing.id, currentStaffId)
          );
        },
      });
    }
  };

  // Worker handlers
  const addWorker = (worker: AgriWorker) => {
    const scoped = withBranch(worker);
    const snap = cloneSnapshot(scoped);
    setWorkers((prev) => [scoped, ...prev]);
    trackAgriWrite('agri_staff', scoped.id, scoped.fullName, () =>
      agricultureService.upsertWorker(scoped)
    );

    registerAgriUndoEntry({
      vertical: 'agriculture_farming',
      operationType: 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: scoped.fullName,
      summary: pickLocalizedText(language, {
        fr: `Ouvrier ${scoped.fullName} ajouté`,
        en: `Worker ${scoped.fullName} added`,
        ar: `تمت إضافة العامل ${scoped.fullName}`,
      }),
      undo: () => {
        setWorkers((prev) => prev.filter((w) => w.id !== snap.id));
        trackAgriWrite('agri_staff', snap.id, snap.fullName, () =>
          agricultureService.deleteWorker(snap.id, currentStaffId)
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setWorkers((prev) => (prev.some((w) => w.id === re.id) ? prev : [re, ...prev]));
        trackAgriWrite('agri_staff', re.id, re.fullName, () =>
          syncCoordinator
            .restoreRow('agri_staff', re.id, currentStaffId)
            .then(() => agricultureService.upsertWorker(re))
        );
      },
    });
  };

  const updateWorker = (worker: AgriWorker) => {
    const scoped = withBranch(worker);
    const existing = latestRef.current.workers.find((w) => w.id === scoped.id);
    const prevSnap = existing ? cloneSnapshot(existing) : null;
    const nextSnap = cloneSnapshot(scoped);
    setWorkers((prev) => prev.map((w) => (w.id === scoped.id ? scoped : w)));
    trackAgriWrite('agri_staff', scoped.id, scoped.fullName, () =>
      agricultureService.upsertWorker(scoped)
    );

    if (prevSnap) {
      registerAgriUndoEntry({
        vertical: 'agriculture_farming',
        operationType: 'edit',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: nextSnap.fullName,
        summary: pickLocalizedText(language, {
          fr: `Ouvrier ${nextSnap.fullName} modifié`,
          en: `Worker ${nextSnap.fullName} updated`,
          ar: `تم تعديل العامل ${nextSnap.fullName}`,
        }),
        undo: () => {
          const prevCopy = cloneSnapshot(prevSnap);
          setWorkers((prev) => prev.map((w) => (w.id === prevCopy.id ? prevCopy : w)));
          trackAgriWrite('agri_staff', prevCopy.id, prevCopy.fullName, () =>
            agricultureService.upsertWorker(withBranch(prevCopy))
          );
        },
        redo: () => {
          const nextCopy = cloneSnapshot(nextSnap);
          setWorkers((prev) => prev.map((w) => (w.id === nextCopy.id ? nextCopy : w)));
          trackAgriWrite('agri_staff', nextCopy.id, nextCopy.fullName, () =>
            agricultureService.upsertWorker(nextCopy)
          );
        },
      });
    }
  };

  const deleteWorker = (id: string) => {
    const idx = latestRef.current.workers.findIndex((w) => w.id === id);
    const existing = idx >= 0 ? cloneSnapshot(latestRef.current.workers[idx]) : null;
    setWorkers((prev) => prev.filter((w) => w.id !== id));
    trackAgriWrite('agri_staff', id, existing?.fullName || id, () =>
      agricultureService.deleteWorker(id, currentStaffId)
    );

    if (existing) {
      registerAgriUndoEntry({
        vertical: 'agriculture_farming',
        operationType: 'delete',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: existing.fullName,
        summary: pickLocalizedText(language, {
          fr: `Ouvrier ${existing.fullName} supprimé`,
          en: `Worker ${existing.fullName} deleted`,
          ar: `تم حذف العامل ${existing.fullName}`,
        }),
        undo: () => {
          restoreAt(setWorkers, existing, idx);
          trackAgriWrite('agri_staff', existing.id, existing.fullName, () =>
            syncCoordinator
              .restoreRow('agri_staff', existing.id, currentStaffId)
              .then(() => agricultureService.upsertWorker(withBranch(cloneSnapshot(existing))))
          );
        },
        redo: () => {
          setWorkers((prev) => prev.filter((w) => w.id !== existing.id));
          trackAgriWrite('agri_staff', existing.id, existing.fullName, () =>
            agricultureService.deleteWorker(existing.id, currentStaffId)
          );
        },
      });
    }
  };

  // Pointage handlers (write-time guard: cashAdvancePaidDzd <= earned grossWageDzd)
  const addPointage = (pointage: AgriDailyPointage): { ok: boolean; code?: string } => {
    const scoped = withBranch(pointage);
    const worker = latestRef.current.workers.find((w) => w.id === scoped.workerId);
    const pieceRate = worker?.workerType === 'seasonal_piecework' ? (worker.defaultPieceRateDzd ?? 40) : undefined;
    const pointageCurrency = selectCurrentBusinessConfigFromState(getGlobalState())?.currency || 'DZD';
    if (pieceRate !== undefined) {
      const check = validateWorkerPointageAdvance({
        cratesCollected: scoped.cratesCollected,
        ratePerCrateDzd: pieceRate,
        cashAdvancePaidDzd: scoped.cashAdvancePaidDzd,
      });
      if (!check.valid) {
        showToast({
          type: 'error',
          title: pickLocalizedText(language, {
            fr: 'Avance bloquée',
            en: 'Advance Rejected',
            ar: 'تم رفض التسبيق',
          }),
          message: pickLocalizedText(language, {
            fr: `L'avance (${scoped.cashAdvancePaidDzd} ${pointageCurrency}) dépasse le gain journalier (${check.grossWageDzd} ${pointageCurrency}).`,
            en: `Cash advance (${scoped.cashAdvancePaidDzd} ${pointageCurrency}) exceeds daily earnings (${check.grossWageDzd} ${pointageCurrency}).`,
            ar: `التسبيق (${scoped.cashAdvancePaidDzd} ${pointageCurrency}) يتجاوز الأجر المستحق (${check.grossWageDzd} ${pointageCurrency}).`,
          }),
        });
        return { ok: false, code: check.code };
      }
      scoped.calculatedWageDzd = check.grossWageDzd;
      scoped.netDueDzd = check.netDueDzd;
    } else if (scoped.cashAdvancePaidDzd > scoped.calculatedWageDzd) {
      showToast({
        type: 'error',
        title: pickLocalizedText(language, {
          fr: 'Avance bloquée',
          en: 'Advance Rejected',
          ar: 'تم رفض التسبيق',
        }),
        message: pickLocalizedText(language, {
          fr: `L'avance (${scoped.cashAdvancePaidDzd} ${pointageCurrency}) dépasse le salaire (${scoped.calculatedWageDzd} ${pointageCurrency}).`,
          en: `Cash advance (${scoped.cashAdvancePaidDzd} ${pointageCurrency}) exceeds wage (${scoped.calculatedWageDzd} ${pointageCurrency}).`,
          ar: `التسبيق (${scoped.cashAdvancePaidDzd} ${pointageCurrency}) يتجاوز الأجر (${scoped.calculatedWageDzd} ${pointageCurrency}).`,
        }),
      });
      return { ok: false, code: 'ADVANCE_EXCEEDS_EARNINGS' };
    }

    const snap = cloneSnapshot(scoped);
    setPointages((prev) => [scoped, ...prev]);
    emitGuideAction('agri_record_pointage');
    trackAgriWrite('agri_sales', `ptg_${scoped.id}`, scoped.workerName, () =>
      agricultureService.upsertPointage(scoped, pieceRate)
    );

    const initialOutflow = scoped.isPaid
      ? Math.max(0, Number(scoped.calculatedWageDzd || 0))
      : Math.max(0, Number(scoped.cashAdvancePaidDzd || 0));
    if (initialOutflow > 0) {
      postPointagePayrollFinancials(scoped, initialOutflow, `init_${Math.round(initialOutflow)}`);
    }

    registerAgriUndoEntry({
      vertical: 'agriculture_farming',
      operationType: 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: scoped.workerName,
      summary: pickLocalizedText(language, {
        fr: `Pointage ${scoped.workerName} (${scoped.date}) enregistré`,
        en: `Attendance ${scoped.workerName} (${scoped.date}) recorded`,
        ar: `تم تسجيل حضور ${scoped.workerName}`,
      }),
      undo: () => {
        setPointages((prev) => prev.filter((p) => p.id !== snap.id));
        trackAgriWrite('agri_sales', `ptg_${snap.id}`, snap.workerName, () =>
          agricultureService.deletePointage(snap.id, currentStaffId)
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setPointages((prev) => (prev.some((p) => p.id === re.id) ? prev : [re, ...prev]));
        trackAgriWrite('agri_sales', `ptg_${re.id}`, re.workerName, () =>
          syncCoordinator
            .restoreRow('agri_sales', `ptg_${re.id}`, currentStaffId)
            .then(() => agricultureService.upsertPointage(re, pieceRate))
        );
      },
    });
    return { ok: true };
  };

  const updatePointage = (pointage: AgriDailyPointage): { ok: boolean; code?: string } => {
    const scoped = withBranch(pointage);
    const worker = latestRef.current.workers.find((w) => w.id === scoped.workerId);
    const pieceRate = worker?.workerType === 'seasonal_piecework' ? (worker.defaultPieceRateDzd ?? 40) : undefined;
    const pointageCurrency = selectCurrentBusinessConfigFromState(getGlobalState())?.currency || 'DZD';
    if (pieceRate !== undefined) {
      const check = validateWorkerPointageAdvance({
        cratesCollected: scoped.cratesCollected,
        ratePerCrateDzd: pieceRate,
        cashAdvancePaidDzd: scoped.cashAdvancePaidDzd,
      });
      if (!check.valid) {
        showToast({
          type: 'error',
          title: pickLocalizedText(language, {
            fr: 'Avance bloquée',
            en: 'Advance Rejected',
            ar: 'تم رفض التسبيق',
          }),
          message: pickLocalizedText(language, {
            fr: `L'avance (${scoped.cashAdvancePaidDzd} ${pointageCurrency}) dépasse le gain journalier (${check.grossWageDzd} ${pointageCurrency}).`,
            en: `Cash advance (${scoped.cashAdvancePaidDzd} ${pointageCurrency}) exceeds daily earnings (${check.grossWageDzd} ${pointageCurrency}).`,
            ar: `التسبيق (${scoped.cashAdvancePaidDzd} ${pointageCurrency}) يتجاوز الأجر المستحق (${check.grossWageDzd} ${pointageCurrency}).`,
          }),
        });
        return { ok: false, code: check.code };
      }
      scoped.calculatedWageDzd = check.grossWageDzd;
      scoped.netDueDzd = check.netDueDzd;
    } else if (scoped.cashAdvancePaidDzd > scoped.calculatedWageDzd) {
      showToast({
        type: 'error',
        title: pickLocalizedText(language, {
          fr: 'Avance bloquée',
          en: 'Advance Rejected',
          ar: 'تم رفض التسبيق',
        }),
        message: pickLocalizedText(language, {
          fr: `L'avance (${scoped.cashAdvancePaidDzd} ${pointageCurrency}) dépasse le salaire (${scoped.calculatedWageDzd} ${pointageCurrency}).`,
          en: `Cash advance (${scoped.cashAdvancePaidDzd} ${pointageCurrency}) exceeds wage (${scoped.calculatedWageDzd} ${pointageCurrency}).`,
          ar: `التسبيق (${scoped.cashAdvancePaidDzd} ${pointageCurrency}) يتجاوز الأجر (${scoped.calculatedWageDzd} ${pointageCurrency}).`,
        }),
      });
      return { ok: false, code: 'ADVANCE_EXCEEDS_EARNINGS' };
    }

    const existing = latestRef.current.pointages.find((p) => p.id === scoped.id);
    const prevSnap = existing ? cloneSnapshot(existing) : null;
    const nextSnap = cloneSnapshot(scoped);
    setPointages((prev) => prev.map((p) => (p.id === scoped.id ? scoped : p)));
    trackAgriWrite('agri_sales', `ptg_${scoped.id}`, scoped.workerName, () =>
      agricultureService.upsertPointage(scoped, pieceRate)
    );

    const deltaAdvance = Math.max(0, Number(scoped.cashAdvancePaidDzd || 0) - Number(existing?.cashAdvancePaidDzd || 0));
    if (scoped.isPaid && !existing?.isPaid) {
      const balancePaid = Math.max(0, Number(scoped.netDueDzd ?? (scoped.calculatedWageDzd - scoped.cashAdvancePaidDzd)));
      postPointagePayrollFinancials(scoped, balancePaid + deltaAdvance, `settled_${Math.round(balancePaid + deltaAdvance)}`);
    } else if (deltaAdvance > 0) {
      postPointagePayrollFinancials(scoped, deltaAdvance, `adv_${Math.round(Number(scoped.cashAdvancePaidDzd || 0))}`);
    }

    if (prevSnap) {
      registerAgriUndoEntry({
        vertical: 'agriculture_farming',
        operationType: 'edit',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: nextSnap.workerName,
        summary: pickLocalizedText(language, {
          fr: `Pointage ${nextSnap.workerName} modifié`,
          en: `Attendance ${nextSnap.workerName} updated`,
          ar: `تم تعديل حضور ${nextSnap.workerName}`,
        }),
        undo: () => {
          const prevCopy = cloneSnapshot(prevSnap);
          setPointages((prev) => prev.map((p) => (p.id === prevCopy.id ? prevCopy : p)));
          trackAgriWrite('agri_sales', `ptg_${prevCopy.id}`, prevCopy.workerName, () =>
            agricultureService.upsertPointage(withBranch(prevCopy), pieceRate)
          );
        },
        redo: () => {
          const nextCopy = cloneSnapshot(nextSnap);
          setPointages((prev) => prev.map((p) => (p.id === nextCopy.id ? nextCopy : p)));
          trackAgriWrite('agri_sales', `ptg_${nextCopy.id}`, nextCopy.workerName, () =>
            agricultureService.upsertPointage(nextCopy, pieceRate)
          );
        },
      });
    }
    return { ok: true };
  };

  const deletePointage = (id: string) => {
    const idx = latestRef.current.pointages.findIndex((p) => p.id === id);
    const existing = idx >= 0 ? cloneSnapshot(latestRef.current.pointages[idx]) : null;
    setPointages((prev) => prev.filter((p) => p.id !== id));
    trackAgriWrite('agri_sales', `ptg_${id}`, existing?.workerName || id, () =>
      agricultureService.deletePointage(id, currentStaffId)
    );

    if (existing) {
      registerAgriUndoEntry({
        vertical: 'agriculture_farming',
        operationType: 'delete',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: existing.workerName,
        summary: pickLocalizedText(language, {
          fr: `Pointage ${existing.workerName} supprimé`,
          en: `Attendance ${existing.workerName} deleted`,
          ar: `تم حذف حضور ${existing.workerName}`,
        }),
        undo: () => {
          restoreAt(setPointages, existing, idx);
          trackAgriWrite('agri_sales', `ptg_${existing.id}`, existing.workerName, () =>
            syncCoordinator
              .restoreRow('agri_sales', `ptg_${existing.id}`, currentStaffId)
              .then(() => agricultureService.upsertPointage(withBranch(cloneSnapshot(existing))))
          );
        },
        redo: () => {
          setPointages((prev) => prev.filter((p) => p.id !== existing.id));
          trackAgriWrite('agri_sales', `ptg_${existing.id}`, existing.workerName, () =>
            agricultureService.deletePointage(existing.id, currentStaffId)
          );
        },
      });
    }
  };

  // Dairy herd handlers
  const addDairyCow = (cow: AgriDairyCow) => {
    const scoped = withBranch(cow);
    const snap = cloneSnapshot(scoped);
    setDairyCows((prev) => [scoped, ...prev]);
    emitGuideAction('agri_add_livestock');
    trackAgriWrite('agri_livestock', scoped.id, scoped.earTagNumber, () =>
      agricultureService.upsertLivestock(scoped)
    );

    registerAgriUndoEntry({
      vertical: 'agriculture_farming',
      operationType: 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: scoped.earTagNumber,
      summary: pickLocalizedText(language, {
        fr: `Bovin ${scoped.earTagNumber} ajouté`,
        en: `Livestock ${scoped.earTagNumber} added`,
        ar: `تمت إضافة الماشية ${scoped.earTagNumber}`,
      }),
      undo: () => {
        setDairyCows((prev) => prev.filter((c) => c.id !== snap.id));
        trackAgriWrite('agri_livestock', snap.id, snap.earTagNumber, () =>
          agricultureService.deleteLivestock(snap.id, currentStaffId)
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setDairyCows((prev) => (prev.some((c) => c.id === re.id) ? prev : [re, ...prev]));
        trackAgriWrite('agri_livestock', re.id, re.earTagNumber, () =>
          syncCoordinator
            .restoreRow('agri_livestock', re.id, currentStaffId)
            .then(() => agricultureService.upsertLivestock(re))
        );
      },
    });
  };

  const updateDairyCow = (cow: AgriDairyCow) => {
    const scoped = withBranch(cow);
    const existing = latestRef.current.dairyCows.find((c) => c.id === scoped.id);
    const prevSnap = existing ? cloneSnapshot(existing) : null;
    const nextSnap = cloneSnapshot(scoped);
    setDairyCows((prev) => prev.map((c) => (c.id === scoped.id ? scoped : c)));
    trackAgriWrite('agri_livestock', scoped.id, scoped.earTagNumber, () =>
      agricultureService.upsertLivestock(scoped)
    );

    if (prevSnap) {
      registerAgriUndoEntry({
        vertical: 'agriculture_farming',
        operationType: 'edit',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: nextSnap.earTagNumber,
        summary: pickLocalizedText(language, {
          fr: `Bovin ${nextSnap.earTagNumber} modifié`,
          en: `Livestock ${nextSnap.earTagNumber} updated`,
          ar: `تم تعديل الماشية ${nextSnap.earTagNumber}`,
        }),
        undo: () => {
          const prevCopy = cloneSnapshot(prevSnap);
          setDairyCows((prev) => prev.map((c) => (c.id === prevCopy.id ? prevCopy : c)));
          trackAgriWrite('agri_livestock', prevCopy.id, prevCopy.earTagNumber, () =>
            agricultureService.upsertLivestock(withBranch(prevCopy))
          );
        },
        redo: () => {
          const nextCopy = cloneSnapshot(nextSnap);
          setDairyCows((prev) => prev.map((c) => (c.id === nextCopy.id ? nextCopy : c)));
          trackAgriWrite('agri_livestock', nextCopy.id, nextCopy.earTagNumber, () =>
            agricultureService.upsertLivestock(nextCopy)
          );
        },
      });
    }
  };

  const deleteDairyCow = (id: string) => {
    const idx = latestRef.current.dairyCows.findIndex((c) => c.id === id);
    const existing = idx >= 0 ? cloneSnapshot(latestRef.current.dairyCows[idx]) : null;
    setDairyCows((prev) => prev.filter((c) => c.id !== id));
    trackAgriWrite('agri_livestock', id, existing?.earTagNumber || id, () =>
      agricultureService.deleteLivestock(id, currentStaffId)
    );

    if (existing) {
      registerAgriUndoEntry({
        vertical: 'agriculture_farming',
        operationType: 'delete',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: existing.earTagNumber,
        summary: pickLocalizedText(language, {
          fr: `Bovin ${existing.earTagNumber} supprimé`,
          en: `Livestock ${existing.earTagNumber} deleted`,
          ar: `تم حذف الماشية ${existing.earTagNumber}`,
        }),
        undo: () => {
          restoreAt(setDairyCows, existing, idx);
          trackAgriWrite('agri_livestock', existing.id, existing.earTagNumber, () =>
            syncCoordinator
              .restoreRow('agri_livestock', existing.id, currentStaffId)
              .then(() => agricultureService.upsertLivestock(withBranch(cloneSnapshot(existing))))
          );
        },
        redo: () => {
          setDairyCows((prev) => prev.filter((c) => c.id !== existing.id));
          trackAgriWrite('agri_livestock', existing.id, existing.earTagNumber, () =>
            agricultureService.deleteLivestock(existing.id, currentStaffId)
          );
        },
      });
    }
  };

  // Milking record handlers (enforces tank temperature [2..6°C] & antibiotic withholding exclusion)
  const addMilkingRecord = (record: AgriMilkingRecord): { ok: boolean; code?: string } => {
    const cows = latestRef.current.dairyCows;
    const compliance = evaluateMilkingBatchCompliance({
      sessionDate: record.sessionDate,
      sessionPeriod: record.sessionPeriod,
      totalTankLiters: record.totalTankLiters,
      tankTemperatureCelsius: record.tankTemperatureCelsius,
      manualRejectedLiters: record.rejectedWithholdingLiters,
      dairyCows: cows,
      subsidyRateDzd: record.onilSubsidyRateDzd,
    });

    if (!compliance.approved) {
      const errMsg =
        compliance.rejectionReason === 'TANK_TEMP_OUT_OF_RANGE'
          ? pickLocalizedText(language, {
              fr: `Température tank hors plage [2.0°C – 6.0°C] (${record.tankTemperatureCelsius}°C). Lot rejeté.`,
              en: `Tank temperature out of [2.0°C – 6.0°C] (${record.tankTemperatureCelsius}°C). Batch rejected.`,
              ar: `درجة حرارة الخزان خارج النطاق المسموح [2.0 – 6.0°م] (${record.tankTemperatureCelsius}°م).`,
            })
          : compliance.rejectionReason === 'ANTIBIOTIC_WITHHOLDING_UNEXCLUDED'
          ? pickLocalizedText(language, {
              fr: `Lait sous délai d'attente antibiotique (${compliance.lockedCowIds.length} vache(s)) non écarté.`,
              en: `Milk from ${compliance.lockedCowIds.length} cow(s) under antibiotic withholding not excluded.`,
              ar: `لم يتم استبعاد حليب الأبقار الخاضعة لفترة الانتظار (${compliance.lockedCowIds.length}).`,
            })
          : pickLocalizedText(language, {
              fr: 'Volume de traite invalide.',
              en: 'Invalid milking tank volume.',
              ar: 'حجم الحلب غير صالح.',
            });

      showToast({
        type: 'error',
        title: pickLocalizedText(language, {
          fr: 'Contrôle ONIL bloqué',
          en: 'ONIL Batch Rejected',
          ar: 'تم رفض الحصة الصحية',
        }),
        message: errMsg,
      });
      return { ok: false, code: compliance.rejectionReason };
    }

    const scoped: AgriMilkingRecord = withBranch({
      ...record,
      rejectedWithholdingLiters: compliance.enforcedRejectedLiters,
      conformingLiters: compliance.conformingLiters,
      onilTotalSubsidyDzd: compliance.onilSubsidyDzd,
      isTankApproved: compliance.conformingLiters > 0,
      isDiscarded: false,
    });
    const snap = cloneSnapshot(scoped);
    setMilkingRecords((prev) => [scoped, ...prev]);
    emitGuideAction('agri_add_livestock');
    trackAgriWrite('agri_milking_logs', scoped.id, scoped.sessionDate, () =>
      agricultureService.upsertMilkingLog(scoped, cows).then((ok) => {
        if (ok) {
          return agricultureService.recordMilkingGuarded(scoped, cows);
        }
        return false;
      })
    );

    registerAgriUndoEntry({
      vertical: 'agriculture_farming',
      operationType: 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: `${scoped.sessionDate} (${scoped.sessionPeriod})`,
      summary: pickLocalizedText(language, {
        fr: `Traite ${scoped.sessionDate} (${scoped.totalTankLiters}L) enregistrée`,
        en: `Milking ${scoped.sessionDate} (${scoped.totalTankLiters}L) recorded`,
        ar: `تم تسجيل الحلب ${scoped.sessionDate}`,
      }),
      undo: () => {
        setMilkingRecords((prev) => prev.filter((m) => m.id !== snap.id));
        trackAgriWrite('agri_milking_logs', snap.id, snap.sessionDate, () =>
          agricultureService.deleteMilkingLog(snap.id, currentStaffId)
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setMilkingRecords((prev) => (prev.some((m) => m.id === re.id) ? prev : [re, ...prev]));
        trackAgriWrite('agri_milking_logs', re.id, re.sessionDate, () =>
          syncCoordinator
            .restoreRow('agri_milking_logs', re.id, currentStaffId)
            .then(() => agricultureService.upsertMilkingLog(re, cows))
        );
      },
    });
    return { ok: true };
  };

  const deleteMilkingRecord = (id: string) => {
    const idx = latestRef.current.milkingRecords.findIndex((m) => m.id === id);
    const existing = idx >= 0 ? cloneSnapshot(latestRef.current.milkingRecords[idx]) : null;
    setMilkingRecords((prev) => prev.filter((m) => m.id !== id));
    trackAgriWrite('agri_milking_logs', id, existing?.sessionDate || id, () =>
      agricultureService.deleteMilkingLog(id, currentStaffId)
    );

    if (existing) {
      registerAgriUndoEntry({
        vertical: 'agriculture_farming',
        operationType: 'delete',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: `${existing.sessionDate} (${existing.sessionPeriod})`,
        summary: pickLocalizedText(language, {
          fr: `Traite ${existing.sessionDate} supprimée`,
          en: `Milking ${existing.sessionDate} deleted`,
          ar: `تم حذف سجل الحلب ${existing.sessionDate}`,
        }),
        undo: () => {
          restoreAt(setMilkingRecords, existing, idx);
          trackAgriWrite('agri_milking_logs', existing.id, existing.sessionDate, () =>
            syncCoordinator
              .restoreRow('agri_milking_logs', existing.id, currentStaffId)
              .then(() => agricultureService.upsertMilkingLog(withBranch(cloneSnapshot(existing)), latestRef.current.dairyCows))
          );
        },
        redo: () => {
          setMilkingRecords((prev) => prev.filter((m) => m.id !== existing.id));
          trackAgriWrite('agri_milking_logs', existing.id, existing.sessionDate, () =>
            agricultureService.deleteMilkingLog(existing.id, currentStaffId)
          );
        },
      });
    }
  };

  // Weighbridge ticket handlers (enforces DAR parcel lockout & separates crate tare)
  const addWeighbridgeTicket = (ticket: AgriWeighbridgeTicket): { ok: boolean; code?: string } => {
    const fallbackParcelId = selectedParcelId || latestRef.current.parcels[0]?.id || '';
    const targetParcelId = ticket.parcelId || fallbackParcelId;
    const harvestDate = ticket.date || ticket.harvestDate || new Date().toISOString().split('T')[0];
    const darCheck = assertHarvestAllowedForParcel({
      parcelId: targetParcelId,
      treatments: latestRef.current.treatmentLogs,
      cropCycles: latestRef.current.cropCycles,
      harvestDate,
    });

    if (!darCheck.allowed) {
      showToast({
        type: 'error',
        title: pickLocalizedText(language, {
          fr: 'Expédition bloquée (DAR actif)',
          en: 'Dispatch Blocked (Active DAR)',
          ar: 'الجني محظور (فترة الأمان سارية)',
        }),
        message: pickLocalizedText(language, {
          fr: `Récolte interdite sur cette parcelle jusqu'au ${darCheck.blockingUntil} (${darCheck.blockingProduct || 'traitement'}).`,
          en: `Harvest dispatch locked on this parcel until ${darCheck.blockingUntil} (${darCheck.blockingProduct || 'treatment'}).`,
          ar: `الجني محظور في هذه القطعة حتى ${darCheck.blockingUntil}.`,
        }),
      });
      return { ok: false, code: darCheck.code };
    }

    const recalc = recalculateWeighbridgeTicket({
      grossWeightKg: ticket.grossWeightKg,
      truckTareKg: ticket.truckTareKg,
      crateCount: ticket.crateCount ?? ticket.cratesCount ?? 0,
      crateUnitTareKg: ticket.crateUnitTareKg ?? 1.8,
      unitPriceDzdPerKg: ticket.unitPriceDzdPerKg,
      mandataireFeePercent: ticket.mandataireFeePercent,
      paymentMethod: ticket.paymentMethod,
    });

    const scoped: AgriWeighbridgeTicket = withBranch({
      ...ticket,
      parcelId: targetParcelId,
      totalCrateTareKg: recalc.totalCrateTareKg,
      netWeightKg: ticket.netWeightKg || recalc.netWeightKg,
      netWeightQuintaux: ticket.netWeightQuintaux || recalc.netWeightQuintaux,
      subtotalProduceDzd: ticket.subtotalProduceDzd || recalc.subtotalProduceDzd,
      netFarmPayoutDzd: ticket.netFarmPayoutDzd ?? recalc.netFarmPayoutDzd,
    });
    const snap = cloneSnapshot(scoped);
    setWeighbridgeTickets((prev) => [scoped, ...prev]);
    emitGuideAction('agri_add_ticket');
    trackAgriWrite('agri_harvests', scoped.id, scoped.ticketNumber || scoped.cropDesignation, () =>
      agricultureService.upsertHarvestTicket(scoped, fallbackParcelId)
    );

    if (Number(scoped.paidAmountDzd || 0) > 0) {
      postWeighbridgeFinancials(scoped, Number(scoped.paidAmountDzd || 0), `init_${Math.round(Number(scoped.paidAmountDzd || 0))}`);
      if (scoped.crmPartyId || scoped.buyerName) {
        atriumActions.emitBusinessRewardEvent({
          eventType: 'agri_wholesale_settled',
          sourceVertical: 'agriculture_farming',
          partyId: scoped.crmPartyId,
          customerLookup: {
            entityType: 'agri_client',
            entityId: scoped.buyerName || scoped.id,
            displayName: scoped.buyerName,
          },
          amountCentimes: dzdToCentimes(Number(scoped.paidAmountDzd || 0)),
          items: [
            {
              itemId: scoped.parcelId || scoped.id,
              name: scoped.cropDesignation || scoped.ticketNumber || 'Harvest Ticket',
              quantity: Math.max(1, Number(scoped.netWeightKg || 1)),
              amountCentimes: dzdToCentimes(Number(scoped.paidAmountDzd || 0)),
            },
          ],
          sourceRecordType: 'agri_weighbridge',
          sourceRecordId: scoped.id,
          idempotencyKey: `evt_agri_${scoped.id}_${Math.round(Number(scoped.paidAmountDzd || 0))}`,
          businessId: activeBusinessId,
          branchId: activeBranchId,
        });
      }
    }

    registerAgriUndoEntry({
      vertical: 'agriculture_farming',
      operationType: 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: scoped.ticketNumber || scoped.cropDesignation,
      summary: pickLocalizedText(language, {
        fr: `Ticket pont-bascule ${scoped.ticketNumber} créé`,
        en: `Weighbridge ticket ${scoped.ticketNumber} created`,
        ar: `تم إنشاء تذكرة الميزان ${scoped.ticketNumber}`,
      }),
      undo: () => {
        setWeighbridgeTickets((prev) => prev.filter((t) => t.id !== snap.id));
        trackAgriWrite('agri_harvests', snap.id, snap.ticketNumber || snap.cropDesignation, () =>
          agricultureService.deleteHarvestTicket(snap.id, currentStaffId)
        );
        atriumActions.reverseRewardEventsForSource(
          'agri_weighbridge',
          snap.id,
          'Weighbridge ticket undone'
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setWeighbridgeTickets((prev) => (prev.some((t) => t.id === re.id) ? prev : [re, ...prev]));
        trackAgriWrite('agri_harvests', re.id, re.ticketNumber || re.cropDesignation, () =>
          syncCoordinator
            .restoreRow('agri_harvests', re.id, currentStaffId)
            .then(() => agricultureService.upsertHarvestTicket(re, fallbackParcelId))
        );
      },
    });
    return { ok: true };
  };

  const updateWeighbridgeTicket = (ticket: AgriWeighbridgeTicket): { ok: boolean; code?: string } => {
    const scoped = withBranch(ticket);
    const existing = latestRef.current.weighbridgeTickets.find((t) => t.id === scoped.id);
    const prevSnap = existing ? cloneSnapshot(existing) : null;
    const nextSnap = cloneSnapshot(scoped);
    const fallbackParcelId = selectedParcelId || latestRef.current.parcels[0]?.id || '';
    setWeighbridgeTickets((prev) => prev.map((t) => (t.id === scoped.id ? scoped : t)));
    trackAgriWrite('agri_harvests', scoped.id, scoped.ticketNumber || scoped.cropDesignation, () =>
      agricultureService.upsertHarvestTicket(scoped, fallbackParcelId)
    );

    const deltaPaid = Math.max(0, Number(scoped.paidAmountDzd || 0) - Number(existing?.paidAmountDzd || 0));
    if (deltaPaid > 0) {
      postWeighbridgeFinancials(scoped, deltaPaid, `delta_${Math.round(Number(scoped.paidAmountDzd || 0))}`);
      if (scoped.crmPartyId || scoped.buyerName) {
        atriumActions.emitBusinessRewardEvent({
          eventType: 'agri_wholesale_settled',
          sourceVertical: 'agriculture_farming',
          partyId: scoped.crmPartyId,
          customerLookup: {
            entityType: 'agri_client',
            entityId: scoped.buyerName || scoped.id,
            displayName: scoped.buyerName,
          },
          amountCentimes: dzdToCentimes(deltaPaid),
          items: [
            {
              itemId: scoped.parcelId || scoped.id,
              name: scoped.cropDesignation || scoped.ticketNumber || 'Harvest Ticket',
              quantity: Math.max(1, Number(scoped.netWeightKg || 1)),
              amountCentimes: dzdToCentimes(deltaPaid),
            },
          ],
          sourceRecordType: 'agri_weighbridge',
          sourceRecordId: scoped.id,
          idempotencyKey: `evt_agri_${scoped.id}_${Math.round(Number(scoped.paidAmountDzd || 0))}`,
          businessId: activeBusinessId,
          branchId: activeBranchId,
        });
      }
    }

    if (prevSnap) {
      registerAgriUndoEntry({
        vertical: 'agriculture_farming',
        operationType: 'edit',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: nextSnap.ticketNumber || nextSnap.cropDesignation,
        summary: pickLocalizedText(language, {
          fr: `Ticket pont-bascule ${nextSnap.ticketNumber} modifié`,
          en: `Weighbridge ticket ${nextSnap.ticketNumber} updated`,
          ar: `تم تعديل تذكرة الميزان ${nextSnap.ticketNumber}`,
        }),
        undo: () => {
          const prevCopy = cloneSnapshot(prevSnap);
          setWeighbridgeTickets((prev) => prev.map((t) => (t.id === prevCopy.id ? prevCopy : t)));
          trackAgriWrite('agri_harvests', prevCopy.id, prevCopy.ticketNumber || prevCopy.cropDesignation, () =>
            agricultureService.upsertHarvestTicket(withBranch(prevCopy), fallbackParcelId)
          );
        },
        redo: () => {
          const nextCopy = cloneSnapshot(nextSnap);
          setWeighbridgeTickets((prev) => prev.map((t) => (t.id === nextCopy.id ? nextCopy : t)));
          trackAgriWrite('agri_harvests', nextCopy.id, nextCopy.ticketNumber || nextCopy.cropDesignation, () =>
            agricultureService.upsertHarvestTicket(nextCopy, fallbackParcelId)
          );
        },
      });
    }
    return { ok: true };
  };

  const deleteWeighbridgeTicket = (id: string) => {
    const idx = latestRef.current.weighbridgeTickets.findIndex((t) => t.id === id);
    const existing = idx >= 0 ? cloneSnapshot(latestRef.current.weighbridgeTickets[idx]) : null;
    const fallbackParcelId = selectedParcelId || latestRef.current.parcels[0]?.id || '';
    setWeighbridgeTickets((prev) => prev.filter((t) => t.id !== id));
    trackAgriWrite('agri_harvests', id, existing?.ticketNumber || existing?.cropDesignation || id, () =>
      agricultureService.deleteHarvestTicket(id, currentStaffId)
    );
    atriumActions.reverseRewardEventsForSource(
      'agri_weighbridge',
      id,
      'Weighbridge ticket deleted'
    );

    if (existing) {
      registerAgriUndoEntry({
        vertical: 'agriculture_farming',
        operationType: 'delete',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: existing.ticketNumber || existing.cropDesignation,
        summary: pickLocalizedText(language, {
          fr: `Ticket pont-bascule ${existing.ticketNumber} supprimé`,
          en: `Weighbridge ticket ${existing.ticketNumber} deleted`,
          ar: `تم حذف تذكرة الميزان ${existing.ticketNumber}`,
        }),
        undo: () => {
          restoreAt(setWeighbridgeTickets, existing, idx);
          trackAgriWrite('agri_harvests', existing.id, existing.ticketNumber || existing.cropDesignation, () =>
            syncCoordinator
              .restoreRow('agri_harvests', existing.id, currentStaffId)
              .then(() => agricultureService.upsertHarvestTicket(withBranch(cloneSnapshot(existing)), fallbackParcelId))
          );
        },
        redo: () => {
          setWeighbridgeTickets((prev) => prev.filter((t) => t.id !== existing.id));
          trackAgriWrite('agri_harvests', existing.id, existing.ticketNumber || existing.cropDesignation, () =>
            agricultureService.deleteHarvestTicket(existing.id, currentStaffId)
          );
        },
      });
    }
  };

  // Cold Storage Chamber handlers
  const addColdStorageChamber = (chamber: AgriColdStorageChamber) => {
    const evalCh = evaluateColdStorageChamber(chamber);
    const scoped = withBranch({ ...chamber, alertStatus: evalCh.alertStatus });
    const snap = cloneSnapshot(scoped);
    setColdStorageChambers((prev) => [scoped, ...prev]);
    trackAgriWrite('agri_cold_storage', scoped.id, scoped.name || scoped.chamberCode, () =>
      agricultureService.upsertColdStorage(scoped)
    );
    registerAgriUndoEntry({
      vertical: 'agriculture_farming',
      operationType: 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: scoped.chamberCode,
      summary: pickLocalizedText(language, {
        fr: `Chambre froide ${scoped.name} ajoutée`,
        en: `Cold storage ${scoped.name} added`,
        ar: `تمت إضافة غرفة التبريد ${scoped.name}`,
      }),
      undo: () => {
        setColdStorageChambers((prev) => prev.filter((c) => c.id !== snap.id));
        trackAgriWrite('agri_cold_storage', snap.id, snap.name || snap.chamberCode, () =>
          agricultureService.deleteColdStorage(snap.id, currentStaffId)
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setColdStorageChambers((prev) => (prev.some((c) => c.id === re.id) ? prev : [re, ...prev]));
        trackAgriWrite('agri_cold_storage', re.id, re.name || re.chamberCode, () =>
          agricultureService.upsertColdStorage(re)
        );
      },
    });
  };

  const updateColdStorageChamber = (chamber: AgriColdStorageChamber) => {
    const evalCh = evaluateColdStorageChamber(chamber);
    const scoped = withBranch({ ...chamber, alertStatus: evalCh.alertStatus });
    const existing = latestRef.current.coldStorageChambers.find((c) => c.id === scoped.id);
    const prevSnap = existing ? cloneSnapshot(existing) : null;
    const nextSnap = cloneSnapshot(scoped);
    setColdStorageChambers((prev) => prev.map((c) => (c.id === scoped.id ? scoped : c)));
    trackAgriWrite('agri_cold_storage', scoped.id, scoped.name || scoped.chamberCode, () =>
      agricultureService.upsertColdStorage(scoped)
    );

    if (prevSnap) {
      registerAgriUndoEntry({
        vertical: 'agriculture_farming',
        operationType: 'edit',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: nextSnap.chamberCode || nextSnap.name,
        summary: pickLocalizedText(language, {
          fr: `Chambre froide ${nextSnap.name} mise à jour`,
          en: `Cold storage ${nextSnap.name} updated`,
          ar: `تم تحديث غرفة التبريد ${nextSnap.name}`,
        }),
        undo: () => {
          const prevCopy = cloneSnapshot(prevSnap);
          setColdStorageChambers((prev) => prev.map((c) => (c.id === prevCopy.id ? prevCopy : c)));
          trackAgriWrite('agri_cold_storage', prevCopy.id, prevCopy.name || prevCopy.chamberCode, () =>
            agricultureService.upsertColdStorage(withBranch(prevCopy))
          );
        },
        redo: () => {
          const nextCopy = cloneSnapshot(nextSnap);
          setColdStorageChambers((prev) => prev.map((c) => (c.id === nextCopy.id ? nextCopy : c)));
          trackAgriWrite('agri_cold_storage', nextCopy.id, nextCopy.name || nextCopy.chamberCode, () =>
            agricultureService.upsertColdStorage(nextCopy)
          );
        },
      });
    }
  };

  const deleteColdStorageChamber = (id: string) => {
    const idx = latestRef.current.coldStorageChambers.findIndex((c) => c.id === id);
    const existing = idx >= 0 ? cloneSnapshot(latestRef.current.coldStorageChambers[idx]) : null;
    setColdStorageChambers((prev) => prev.filter((c) => c.id !== id));
    trackAgriWrite('agri_cold_storage', id, existing?.name || existing?.chamberCode || id, () =>
      agricultureService.deleteColdStorage(id, currentStaffId)
    );

    if (existing) {
      registerAgriUndoEntry({
        vertical: 'agriculture_farming',
        operationType: 'delete',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: existing.chamberCode || existing.name,
        summary: pickLocalizedText(language, {
          fr: `Chambre froide ${existing.name} supprimée`,
          en: `Cold storage ${existing.name} deleted`,
          ar: `تم حذف غرفة التبريد ${existing.name}`,
        }),
        undo: () => {
          restoreAt(setColdStorageChambers, existing, idx);
          trackAgriWrite('agri_cold_storage', existing.id, existing.name || existing.chamberCode, () =>
            syncCoordinator
              .restoreRow('agri_cold_storage', existing.id, currentStaffId)
              .then(() => agricultureService.upsertColdStorage(withBranch(cloneSnapshot(existing))))
          );
        },
        redo: () => {
          setColdStorageChambers((prev) => prev.filter((c) => c.id !== existing.id));
          trackAgriWrite('agri_cold_storage', existing.id, existing.name || existing.chamberCode, () =>
            agricultureService.deleteColdStorage(existing.id, currentStaffId)
          );
        },
      });
    }
  };

  // Inputs Stock & Consumption handlers
  const addStockItem = (item: AgriStockItem) => {
    const scoped = withBranch(item);
    const snap = cloneSnapshot(scoped);
    setStockItems((prev) => [scoped, ...prev]);
    trackAgriWrite('agri_stock_items', scoped.id, scoped.name, () =>
      agricultureService.upsertStockItem(scoped)
    );

    registerAgriUndoEntry({
      vertical: 'agriculture_farming',
      operationType: 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: scoped.name,
      summary: pickLocalizedText(language, {
        fr: `Intrant ${scoped.name} ajouté au stock`,
        en: `Input ${scoped.name} added to stock`,
        ar: `تمت إضافة المدخل ${scoped.name} للمخزون`,
      }),
      undo: () => {
        setStockItems((prev) => prev.filter((s) => s.id !== snap.id));
        trackAgriWrite('agri_stock_items', snap.id, snap.name, () =>
          agricultureService.deleteStockItem(snap.id, currentStaffId)
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setStockItems((prev) => (prev.some((s) => s.id === re.id) ? prev : [re, ...prev]));
        trackAgriWrite('agri_stock_items', re.id, re.name, () =>
          syncCoordinator
            .restoreRow('agri_stock_items', re.id, currentStaffId)
            .then(() => agricultureService.upsertStockItem(re))
        );
      },
    });
  };

  const updateStockItem = (item: AgriStockItem) => {
    const scoped = withBranch(item);
    const existing = latestRef.current.stockItems.find((s) => s.id === scoped.id);
    const prevSnap = existing ? cloneSnapshot(existing) : null;
    const nextSnap = cloneSnapshot(scoped);
    setStockItems((prev) => prev.map((s) => (s.id === scoped.id ? scoped : s)));
    trackAgriWrite('agri_stock_items', scoped.id, scoped.name, () =>
      agricultureService.upsertStockItem(scoped)
    );

    if (prevSnap) {
      registerAgriUndoEntry({
        vertical: 'agriculture_farming',
        operationType: 'edit',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: nextSnap.name,
        summary: pickLocalizedText(language, {
          fr: `Intrant ${nextSnap.name} modifié`,
          en: `Input ${nextSnap.name} updated`,
          ar: `تم تعديل المدخل ${nextSnap.name}`,
        }),
        undo: () => {
          const prevCopy = cloneSnapshot(prevSnap);
          setStockItems((prev) => prev.map((s) => (s.id === prevCopy.id ? prevCopy : s)));
          trackAgriWrite('agri_stock_items', prevCopy.id, prevCopy.name, () =>
            agricultureService.upsertStockItem(withBranch(prevCopy))
          );
        },
        redo: () => {
          const nextCopy = cloneSnapshot(nextSnap);
          setStockItems((prev) => prev.map((s) => (s.id === nextCopy.id ? nextCopy : s)));
          trackAgriWrite('agri_stock_items', nextCopy.id, nextCopy.name, () =>
            agricultureService.upsertStockItem(nextCopy)
          );
        },
      });
    }
  };

  const deleteStockItem = (id: string) => {
    const idx = latestRef.current.stockItems.findIndex((s) => s.id === id);
    const existing = idx >= 0 ? cloneSnapshot(latestRef.current.stockItems[idx]) : null;
    setStockItems((prev) => prev.filter((s) => s.id !== id));
    trackAgriWrite('agri_stock_items', id, existing?.name || id, () =>
      agricultureService.deleteStockItem(id, currentStaffId)
    );

    if (existing) {
      registerAgriUndoEntry({
        vertical: 'agriculture_farming',
        operationType: 'delete',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: existing.name,
        summary: pickLocalizedText(language, {
          fr: `Intrant ${existing.name} supprimé`,
          en: `Input ${existing.name} deleted`,
          ar: `تم حذف المدخل ${existing.name}`,
        }),
        undo: () => {
          restoreAt(setStockItems, existing, idx);
          trackAgriWrite('agri_stock_items', existing.id, existing.name, () =>
            syncCoordinator
              .restoreRow('agri_stock_items', existing.id, currentStaffId)
              .then(() => agricultureService.upsertStockItem(withBranch(cloneSnapshot(existing))))
          );
        },
        redo: () => {
          setStockItems((prev) => prev.filter((s) => s.id !== existing.id));
          trackAgriWrite('agri_stock_items', existing.id, existing.name, () =>
            agricultureService.deleteStockItem(existing.id, currentStaffId)
          );
        },
      });
    }
  };

  const consumeStockItem = (params: {
    stockItemId: string;
    quantity: number;
    parcelId?: string;
    cropCycleId?: string;
    movementDate?: string;
    notes?: string;
  }): { ok: boolean; code?: string } => {
    const item = latestRef.current.stockItems.find((s) => s.id === params.stockItemId);
    if (!item) return { ok: false, code: 'NOT_FOUND' };
    const evalStock = computeStockConsumption({ item, quantityUsed: params.quantity });
    if (!evalStock.allowed) {
      showToast({
        type: 'error',
        title: pickLocalizedText(language, {
          fr: 'Stock intrant insuffisant',
          en: 'Insufficient Input Stock',
          ar: 'رصيد المدخلات غير كافٍ',
        }),
        message: pickLocalizedText(language, {
          fr: `Disponible: ${item.stockQuantity} ${item.unit}, demandé: ${params.quantity} ${item.unit}.`,
          en: `Available: ${item.stockQuantity} ${item.unit}, requested: ${params.quantity} ${item.unit}.`,
          ar: `المتاح: ${item.stockQuantity} ${item.unit}، المطلوب: ${params.quantity} ${item.unit}.`,
        }),
      });
      return { ok: false, code: evalStock.code };
    }

    const prevItemSnap = cloneSnapshot(item);
    const updatedItem: AgriStockItem = { ...item, stockQuantity: evalStock.newQuantity };
    const movementDate = params.movementDate || new Date().toISOString().split('T')[0];
    const movement: AgriStockMovement = withBranch({
      id: `mov_${Date.now()}`,
      accountId: item.accountId,
      businessId: item.businessId,
      branchId: item.branchId,
      staffId: currentStaffId || item.staffId,
      stockItemId: item.id,
      itemName: item.name,
      movementType: 'out',
      quantity: params.quantity,
      unitCostDzd: item.unitCostDzd,
      totalCostDzd: evalStock.totalCostDzd,
      parcelId: params.parcelId,
      cropCycleId: params.cropCycleId,
      referenceCode: allocAgriDocNumber('mouvement_stock', 'BS', movementDate),
      movementDate,
      notes: params.notes,
      createdAt: new Date().toISOString(),
    });

    const cyc = params.cropCycleId
      ? latestRef.current.cropCycles.find((c) => c.id === params.cropCycleId)
      : undefined;
    const prevCycleSnap = cyc ? cloneSnapshot(cyc) : null;
    const updatedCycle: AgriCropCycle | null = cyc
      ? {
          ...cyc,
          totalInputCostDzd: (cyc.totalInputCostDzd || 0) + evalStock.totalCostDzd,
        }
      : null;

    setStockItems((prev) => prev.map((s) => (s.id === updatedItem.id ? updatedItem : s)));
    setStockMovements((prev) => [movement, ...prev]);

    if (updatedCycle) {
      setCropCycles((prev) => prev.map((c) => (c.id === updatedCycle.id ? updatedCycle : c)));
      trackAgriWrite('agri_crop_cycles', updatedCycle.id, updatedCycle.cropName, () =>
        agricultureService.upsertCropCycle(updatedCycle)
      );
    }

    trackAgriWrite('agri_stock_items', updatedItem.id, updatedItem.name, () =>
      agricultureService.upsertStockItem(updatedItem)
    );
    trackAgriWrite('agri_stock_movements', movement.id, movement.itemName || movement.id, () =>
      agricultureService.upsertStockMovement(movement).then(() => agricultureService.consumeInputStockGuarded(params))
    );

    registerAgriUndoEntry({
      vertical: 'agriculture_farming',
      operationType: 'edit',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: item.name,
      summary: pickLocalizedText(language, {
        fr: `Sortie stock ${item.name} (-${params.quantity} ${item.unit})`,
        en: `Stock issued ${item.name} (-${params.quantity} ${item.unit})`,
        ar: `صرف مخزون ${item.name} (-${params.quantity} ${item.unit})`,
      }),
      undo: () => {
        const origItem = cloneSnapshot(prevItemSnap);
        setStockItems((prev) => prev.map((s) => (s.id === origItem.id ? origItem : s)));
        setStockMovements((prev) => prev.filter((m) => m.id !== movement.id));
        trackAgriWrite('agri_stock_items', origItem.id, origItem.name, () =>
          agricultureService.upsertStockItem(origItem)
        );
        trackAgriWrite('agri_stock_movements', movement.id, movement.itemName || movement.id, () =>
          agricultureService.deleteStockMovement(movement.id, currentStaffId)
        );
        if (prevCycleSnap) {
          const origCyc = cloneSnapshot(prevCycleSnap);
          setCropCycles((prev) => prev.map((c) => (c.id === origCyc.id ? origCyc : c)));
          trackAgriWrite('agri_crop_cycles', origCyc.id, origCyc.cropName, () =>
            agricultureService.upsertCropCycle(origCyc)
          );
        }
      },
      redo: () => {
        setStockItems((prev) => prev.map((s) => (s.id === updatedItem.id ? updatedItem : s)));
        setStockMovements((prev) => (prev.some((m) => m.id === movement.id) ? prev : [movement, ...prev]));
        trackAgriWrite('agri_stock_items', updatedItem.id, updatedItem.name, () =>
          agricultureService.upsertStockItem(updatedItem)
        );
        trackAgriWrite('agri_stock_movements', movement.id, movement.itemName || movement.id, () =>
          syncCoordinator
            .restoreRow('agri_stock_movements', movement.id, currentStaffId)
            .then(() => agricultureService.upsertStockMovement(movement))
        );
        if (updatedCycle) {
          setCropCycles((prev) => prev.map((c) => (c.id === updatedCycle.id ? updatedCycle : c)));
          trackAgriWrite('agri_crop_cycles', updatedCycle.id, updatedCycle.cropName, () =>
            agricultureService.upsertCropCycle(updatedCycle)
          );
        }
      },
    });
    return { ok: true };
  };

  const restockStockItem = (params: { stockItemId: string; quantity: number; notes?: string }) => {
    const item = latestRef.current.stockItems.find((s) => s.id === params.stockItemId);
    if (!item || params.quantity <= 0) return { ok: false };
    const prevItemSnap = cloneSnapshot(item);
    const updated: AgriStockItem = {
      ...item,
      stockQuantity: Math.round((item.stockQuantity + params.quantity) * 100) / 100,
    };
    const movementDate = new Date().toISOString().split('T')[0];
    const totalCostDzd = Math.round(params.quantity * item.unitCostDzd);
    const movement: AgriStockMovement = withBranch({
      id: `mov_${Date.now()}`,
      accountId: item.accountId,
      businessId: item.businessId,
      branchId: item.branchId,
      staffId: currentStaffId || item.staffId,
      stockItemId: item.id,
      itemName: item.name,
      movementType: 'in',
      quantity: params.quantity,
      unitCostDzd: item.unitCostDzd,
      totalCostDzd,
      referenceCode: allocAgriDocNumber('mouvement_stock', 'BE', movementDate),
      movementDate,
      notes: params.notes,
      createdAt: new Date().toISOString(),
    });
    setStockItems((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
    setStockMovements((prev) => [movement, ...prev]);
    trackAgriWrite('agri_stock_items', updated.id, updated.name, () =>
      agricultureService.upsertStockItem(updated)
    );
    trackAgriWrite('agri_stock_movements', movement.id, movement.itemName || movement.id, () =>
      agricultureService.upsertStockMovement(movement)
    );

    if (totalCostDzd > 0) {
      const activeCurrency = (selectCurrentBusinessConfigFromState(getGlobalState())?.currency || 'DZD') as 'DZD';
      const costC = dzdToCentimes(totalCostDzd);
      try {
        atriumActions.recordUnifiedPayment({
          sourceVertical: 'agriculture_farming',
          partyName: `Fournisseur Intrants — ${item.name}`,
          method: 'cash',
          direction: 'outflow',
          amountDzd: totalCostDzd,
          currency: activeCurrency,
          paymentDate: movementDate,
          notes: `Réapprovisionnement ${item.name} (+${params.quantity} ${item.unit})`,
          idempotencyKey: `agri_restock_pay_${movement.id}`,
          skipRewardEvent: true,
          skipScfPosting: true,
        });
        atriumActions.postManualJournalEntry({
          journalCode: 'AC',
          entryDate: movementDate,
          pieceRef: movement.referenceCode || `BE-${movement.id.slice(0, 8)}`,
          libelle: `Achat intrants agricoles — ${item.name} (+${params.quantity} ${item.unit})`,
          sourceVertical: 'agriculture_farming',
          sourceEventType: 'purchase_receipt',
          sourceDocId: movement.id,
          idempotencyKey: `agri_restock_scf_${movement.id}`,
          currency: activeCurrency,
          fxRate: 1,
          lines: [
            { accountCode: '601000', accountLabel: `Achats intrants — ${item.name}`, debitCentimes: costC, creditCentimes: 0 },
            { accountCode: '531000', accountLabel: 'Caisse exploitation', debitCentimes: 0, creditCentimes: costC },
          ],
          silentSuccessToast: true,
        });
      } catch {
        // Non-blocking finance hook
      }
    }

    registerAgriUndoEntry({
      vertical: 'agriculture_farming',
      operationType: 'edit',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: item.name,
      summary: pickLocalizedText(language, {
        fr: `Entrée stock ${item.name} (+${params.quantity} ${item.unit})`,
        en: `Stock restocked ${item.name} (+${params.quantity} ${item.unit})`,
        ar: `تزويد مخزون ${item.name} (+${params.quantity} ${item.unit})`,
      }),
      undo: () => {
        const origItem = cloneSnapshot(prevItemSnap);
        setStockItems((prev) => prev.map((s) => (s.id === origItem.id ? origItem : s)));
        setStockMovements((prev) => prev.filter((m) => m.id !== movement.id));
        trackAgriWrite('agri_stock_items', origItem.id, origItem.name, () =>
          agricultureService.upsertStockItem(origItem)
        );
        trackAgriWrite('agri_stock_movements', movement.id, movement.itemName || movement.id, () =>
          agricultureService.deleteStockMovement(movement.id, currentStaffId)
        );
      },
      redo: () => {
        setStockItems((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
        setStockMovements((prev) => (prev.some((m) => m.id === movement.id) ? prev : [movement, ...prev]));
        trackAgriWrite('agri_stock_items', updated.id, updated.name, () =>
          agricultureService.upsertStockItem(updated)
        );
        trackAgriWrite('agri_stock_movements', movement.id, movement.itemName || movement.id, () =>
          syncCoordinator
            .restoreRow('agri_stock_movements', movement.id, currentStaffId)
            .then(() => agricultureService.upsertStockMovement(movement))
        );
      },
    });
    return { ok: true };
  };

  // Herd Health & Vaccination Calendar handlers
  const addHerdHealthEvent = (ev: AgriHerdHealthEvent) => {
    const scoped = withBranch(ev);
    const snap = cloneSnapshot(scoped);
    setHerdHealthEvents((prev) => [scoped, ...prev]);
    trackAgriWrite('agri_herd_health', scoped.id, scoped.title, () =>
      agricultureService.upsertHerdHealthEvent(scoped)
    );

    const whDays = scoped.withholdingDays ?? 0;
    const cow = whDays > 0 && scoped.animalId ? latestRef.current.dairyCows.find((c) => c.id === scoped.animalId) : undefined;
    const prevCowSnap = cow ? cloneSnapshot(cow) : null;
    let updatedCow: AgriDairyCow | null = null;
    if (cow && whDays > 0) {
      const baseTs = new Date(scoped.completedDate || scoped.scheduledDate).getTime();
      const lockUntil = new Date(baseTs + whDays * 86_400_000).toISOString().split('T')[0];
      updatedCow = {
        ...cow,
        isInWithholdingLockout: true,
        withholdingLockoutUntil: lockUntil,
        withholdingReason: scoped.vaccineOrDrug || scoped.title,
        healthStatus: 'InTreatment',
      };
      setDairyCows((prev) => prev.map((c) => (c.id === updatedCow!.id ? updatedCow! : c)));
      trackAgriWrite('agri_livestock', updatedCow.id, updatedCow.earTagNumber, () =>
        agricultureService.upsertLivestock(updatedCow!)
      );
    }

    registerAgriUndoEntry({
      vertical: 'agriculture_farming',
      operationType: 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: scoped.title,
      summary: pickLocalizedText(language, {
        fr: `Soin sanitaire ${scoped.title} planifié`,
        en: `Health event ${scoped.title} scheduled`,
        ar: `تمت جدولة الإجراء الصحي ${scoped.title}`,
      }),
      undo: () => {
        setHerdHealthEvents((prev) => prev.filter((e) => e.id !== snap.id));
        trackAgriWrite('agri_herd_health', snap.id, snap.title, () =>
          agricultureService.deleteHerdHealthEvent(snap.id, currentStaffId)
        );
        if (prevCowSnap) {
          const origCow = cloneSnapshot(prevCowSnap);
          setDairyCows((prev) => prev.map((c) => (c.id === origCow.id ? origCow : c)));
          trackAgriWrite('agri_livestock', origCow.id, origCow.earTagNumber, () =>
            agricultureService.upsertLivestock(origCow)
          );
        }
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setHerdHealthEvents((prev) => (prev.some((e) => e.id === re.id) ? prev : [re, ...prev]));
        trackAgriWrite('agri_herd_health', re.id, re.title, () =>
          syncCoordinator
            .restoreRow('agri_herd_health', re.id, currentStaffId)
            .then(() => agricultureService.upsertHerdHealthEvent(re))
        );
        if (updatedCow) {
          setDairyCows((prev) => prev.map((c) => (c.id === updatedCow!.id ? updatedCow! : c)));
          trackAgriWrite('agri_livestock', updatedCow.id, updatedCow.earTagNumber, () =>
            agricultureService.upsertLivestock(updatedCow!)
          );
        }
      },
    });
  };

  const updateHerdHealthEvent = (ev: AgriHerdHealthEvent) => {
    const scoped = withBranch(ev);
    const existing = latestRef.current.herdHealthEvents.find((x) => x.id === scoped.id);
    const prevSnap = existing ? cloneSnapshot(existing) : null;
    const nextSnap = cloneSnapshot(scoped);
    setHerdHealthEvents((prev) => prev.map((x) => (x.id === scoped.id ? scoped : x)));
    trackAgriWrite('agri_herd_health', scoped.id, scoped.title, () =>
      agricultureService.upsertHerdHealthEvent(scoped)
    );
    const whDays = scoped.withholdingDays ?? 0;
    const cow =
      scoped.status === 'completed' && whDays > 0 && scoped.animalId
        ? latestRef.current.dairyCows.find((c) => c.id === scoped.animalId)
        : undefined;
    const prevCowSnap = cow ? cloneSnapshot(cow) : null;
    let updatedCow: AgriDairyCow | null = null;
    if (cow && whDays > 0) {
      const baseTs = new Date(scoped.completedDate || scoped.scheduledDate).getTime();
      const lockUntil = new Date(baseTs + whDays * 86_400_000).toISOString().split('T')[0];
      updatedCow = {
        ...cow,
        isInWithholdingLockout: true,
        withholdingLockoutUntil: lockUntil,
        withholdingReason: scoped.vaccineOrDrug || scoped.title,
        healthStatus: 'InTreatment',
      };
      setDairyCows((prev) => prev.map((c) => (c.id === updatedCow!.id ? updatedCow! : c)));
      trackAgriWrite('agri_livestock', updatedCow.id, updatedCow.earTagNumber, () =>
        agricultureService.upsertLivestock(updatedCow!)
      );
    }

    if (prevSnap) {
      registerAgriUndoEntry({
        vertical: 'agriculture_farming',
        operationType: 'edit',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: nextSnap.title,
        summary: pickLocalizedText(language, {
          fr: `Soin sanitaire ${nextSnap.title} mis à jour`,
          en: `Health event ${nextSnap.title} updated`,
          ar: `تم تحديث الإجراء الصحي ${nextSnap.title}`,
        }),
        undo: () => {
          const prevCopy = cloneSnapshot(prevSnap);
          setHerdHealthEvents((prev) => prev.map((x) => (x.id === prevCopy.id ? prevCopy : x)));
          trackAgriWrite('agri_herd_health', prevCopy.id, prevCopy.title, () =>
            agricultureService.upsertHerdHealthEvent(withBranch(prevCopy))
          );
          if (prevCowSnap) {
            const origCow = cloneSnapshot(prevCowSnap);
            setDairyCows((prev) => prev.map((c) => (c.id === origCow.id ? origCow : c)));
            trackAgriWrite('agri_livestock', origCow.id, origCow.earTagNumber, () =>
              agricultureService.upsertLivestock(origCow)
            );
          }
        },
        redo: () => {
          const nextCopy = cloneSnapshot(nextSnap);
          setHerdHealthEvents((prev) => prev.map((x) => (x.id === nextCopy.id ? nextCopy : x)));
          trackAgriWrite('agri_herd_health', nextCopy.id, nextCopy.title, () =>
            agricultureService.upsertHerdHealthEvent(nextCopy)
          );
          if (updatedCow) {
            setDairyCows((prev) => prev.map((c) => (c.id === updatedCow!.id ? updatedCow! : c)));
            trackAgriWrite('agri_livestock', updatedCow.id, updatedCow.earTagNumber, () =>
              agricultureService.upsertLivestock(updatedCow!)
            );
          }
        },
      });
    }
  };

  const deleteHerdHealthEvent = (id: string) => {
    const idx = latestRef.current.herdHealthEvents.findIndex((e) => e.id === id);
    const existing = idx >= 0 ? cloneSnapshot(latestRef.current.herdHealthEvents[idx]) : null;
    setHerdHealthEvents((prev) => prev.filter((e) => e.id !== id));
    trackAgriWrite('agri_herd_health', id, existing?.title || id, () =>
      agricultureService.deleteHerdHealthEvent(id, currentStaffId)
    );

    if (existing) {
      registerAgriUndoEntry({
        vertical: 'agriculture_farming',
        operationType: 'delete',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: existing.title,
        summary: pickLocalizedText(language, {
          fr: `Soin sanitaire ${existing.title} supprimé`,
          en: `Health event ${existing.title} deleted`,
          ar: `تم حذف الإجراء الصحي ${existing.title}`,
        }),
        undo: () => {
          restoreAt(setHerdHealthEvents, existing, idx);
          trackAgriWrite('agri_herd_health', existing.id, existing.title, () =>
            syncCoordinator
              .restoreRow('agri_herd_health', existing.id, currentStaffId)
              .then(() => agricultureService.upsertHerdHealthEvent(withBranch(cloneSnapshot(existing))))
          );
        },
        redo: () => {
          setHerdHealthEvents((prev) => prev.filter((e) => e.id !== existing.id));
          trackAgriWrite('agri_herd_health', existing.id, existing.title, () =>
            agricultureService.deleteHerdHealthEvent(existing.id, currentStaffId)
          );
        },
      });
    }
  };

  // Irrigation & ANRH Quota handlers
  const logIrrigationSchedule = (params: {
    parcelId: string;
    cropCycleId?: string;
    pumpFlowM3h: number;
    durationHours: number;
    requestedVolumeM3?: number;
    scheduledDate?: string;
    energyCostDzd?: number;
    notes?: string;
  }): { ok: boolean; code?: string } => {
    const parcel = latestRef.current.parcels.find((p) => p.id === params.parcelId);
    if (!parcel) return { ok: false, code: 'PARCEL_NOT_FOUND' };

    const check = evaluateAnrhIrrigationRequest({
      parcel,
      pumpFlowM3h: params.pumpFlowM3h,
      durationHours: params.durationHours,
      requestedVolumeM3: params.requestedVolumeM3,
    });

    if (!check.allowed) {
      showToast({
        type: 'error',
        title: pickLocalizedText(language, {
          fr: 'Quota ANRH dépassé',
          en: 'ANRH Water Quota Exceeded',
          ar: 'تجاوز حصة المياه ANRH',
        }),
        message: pickLocalizedText(language, {
          fr: `Demande ${check.requestedVolumeM3} m³ dépasse le quota annuel ANRH (${check.annualQuotaM3} m³, déjà ${check.previousConsumedM3} m³ consommés).`,
          en: `Request ${check.requestedVolumeM3} m³ exceeds ANRH annual quota (${check.annualQuotaM3} m³, ${check.previousConsumedM3} m³ used).`,
          ar: `الكمية المطلوبة ${check.requestedVolumeM3} م³ تتجاوز الحصة السنوية (${check.annualQuotaM3} م³).`,
        }),
      });
      return { ok: false, code: check.code };
    }

    const scheduledDate = params.scheduledDate || new Date().toISOString().split('T')[0];
    const schedule: AgriIrrigationSchedule = withBranch({
      id: `irr_${Date.now()}`,
      accountId: parcel.accountId,
      businessId: parcel.businessId,
      branchId: parcel.branchId,
      staffId: currentStaffId || parcel.staffId,
      parcelId: parcel.id,
      parcelName: parcel.name,
      cropCycleId: params.cropCycleId,
      scheduleCode: allocAgriDocNumber('agri_irrigation', 'IRR', scheduledDate),
      scheduledDate,
      pumpFlowM3h: params.pumpFlowM3h,
      durationHours: params.durationHours,
      volumeM3: check.requestedVolumeM3,
      energyCostDzd: params.energyCostDzd || 0,
      waterSourceId: parcel.waterSourceId,
      status: 'completed',
      notes: params.notes,
      createdAt: new Date().toISOString(),
    });

    const prevParcelSnap = cloneSnapshot(parcel);
    const updatedParcel: AgriParcel = {
      ...parcel,
      anrhConsumedM3: Math.round((parcel.anrhConsumedM3 || 0) + check.requestedVolumeM3),
      waterMeterReadingM3: Math.round((parcel.waterMeterReadingM3 || 0) + check.requestedVolumeM3),
    };

    const cyc = params.cropCycleId && (params.energyCostDzd || 0) > 0
      ? latestRef.current.cropCycles.find((c) => c.id === params.cropCycleId)
      : undefined;
    const prevCycleSnap = cyc ? cloneSnapshot(cyc) : null;
    const nextCyc: AgriCropCycle | null = cyc
      ? {
          ...cyc,
          totalIrrigationCostDzd: (cyc.totalIrrigationCostDzd || 0) + (params.energyCostDzd || 0),
        }
      : null;

    setIrrigationSchedules((prev) => [schedule, ...prev]);
    setParcels((prev) => prev.map((p) => (p.id === updatedParcel.id ? updatedParcel : p)));

    if (nextCyc) {
      setCropCycles((prev) => prev.map((c) => (c.id === nextCyc.id ? nextCyc : c)));
      trackAgriWrite('agri_crop_cycles', nextCyc.id, nextCyc.cropName, () =>
        agricultureService.upsertCropCycle(nextCyc, parcel.name)
      );
    }

    trackAgriWrite('agri_irrigation_schedules', schedule.id, schedule.scheduleCode || parcel.name, () =>
      agricultureService.upsertIrrigationSchedule(schedule).then(() =>
        agricultureService.logIrrigationGuarded({
          parcelId: parcel.id,
          volumeM3: check.requestedVolumeM3,
          pumpFlowM3h: params.pumpFlowM3h,
          durationHours: params.durationHours,
          scheduledDate,
          cropCycleId: params.cropCycleId,
          energyCostDzd: params.energyCostDzd,
          notes: params.notes,
        })
      )
    );
    trackAgriWrite('agri_parcels', updatedParcel.id, updatedParcel.name, () =>
      agricultureService.upsertParcel(updatedParcel)
    );

    registerAgriUndoEntry({
      vertical: 'agriculture_farming',
      operationType: 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: schedule.scheduleCode || parcel.name,
      summary: pickLocalizedText(language, {
        fr: `Irrigation ${check.requestedVolumeM3} m³ sur ${parcel.name}`,
        en: `Logged ${check.requestedVolumeM3} m³ irrigation on ${parcel.name}`,
        ar: `تم تسجيل سقي ${check.requestedVolumeM3} م³ في ${parcel.name}`,
      }),
      undo: () => {
        const origParcel = cloneSnapshot(prevParcelSnap);
        setIrrigationSchedules((prev) => prev.filter((s) => s.id !== schedule.id));
        setParcels((prev) => prev.map((p) => (p.id === origParcel.id ? origParcel : p)));
        trackAgriWrite('agri_parcels', origParcel.id, origParcel.name, () =>
          agricultureService.upsertParcel(origParcel)
        );
        trackAgriWrite('agri_irrigation_schedules', schedule.id, schedule.scheduleCode || parcel.name, () =>
          agricultureService.deleteIrrigationSchedule(schedule.id, currentStaffId)
        );
        if (prevCycleSnap) {
          const origCyc = cloneSnapshot(prevCycleSnap);
          setCropCycles((prev) => prev.map((c) => (c.id === origCyc.id ? origCyc : c)));
          trackAgriWrite('agri_crop_cycles', origCyc.id, origCyc.cropName, () =>
            agricultureService.upsertCropCycle(origCyc, origParcel.name)
          );
        }
      },
      redo: () => {
        setIrrigationSchedules((prev) => (prev.some((s) => s.id === schedule.id) ? prev : [schedule, ...prev]));
        setParcels((prev) => prev.map((p) => (p.id === updatedParcel.id ? updatedParcel : p)));
        trackAgriWrite('agri_parcels', updatedParcel.id, updatedParcel.name, () =>
          agricultureService.upsertParcel(updatedParcel)
        );
        trackAgriWrite('agri_irrigation_schedules', schedule.id, schedule.scheduleCode || parcel.name, () =>
          syncCoordinator
            .restoreRow('agri_irrigation_schedules', schedule.id, currentStaffId)
            .then(() => agricultureService.upsertIrrigationSchedule(schedule))
        );
        if (nextCyc) {
          setCropCycles((prev) => prev.map((c) => (c.id === nextCyc.id ? nextCyc : c)));
          trackAgriWrite('agri_crop_cycles', nextCyc.id, nextCyc.cropName, () =>
            agricultureService.upsertCropCycle(nextCyc, parcel.name)
          );
        }
      },
    });
    return { ok: true };
  };

  // Multi-Trade Batches ([trade gap])
  const addTradeBatch = (batch: AgriTradeBatch) => {
    const scoped = withBranch(batch);
    const snap = cloneSnapshot(scoped);
    setTradeBatches((prev) => [scoped, ...prev]);
    trackAgriWrite('agri_trade_batches', scoped.id, scoped.title || scoped.batchCode, () =>
      agricultureService.upsertTradeBatch(scoped)
    );

    registerAgriUndoEntry({
      vertical: 'agriculture_farming',
      operationType: 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: scoped.batchCode || scoped.title,
      summary: pickLocalizedText(language, {
        fr: `Lot filière ${scoped.title} créé`,
        en: `Trade batch ${scoped.title} created`,
        ar: `تم إنشاء دفعة ${scoped.title}`,
      }),
      undo: () => {
        setTradeBatches((prev) => prev.filter((b) => b.id !== snap.id));
        trackAgriWrite('agri_trade_batches', snap.id, snap.title || snap.batchCode, () =>
          agricultureService.deleteTradeBatch(snap.id, currentStaffId)
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setTradeBatches((prev) => (prev.some((b) => b.id === re.id) ? prev : [re, ...prev]));
        trackAgriWrite('agri_trade_batches', re.id, re.title || re.batchCode, () =>
          syncCoordinator
            .restoreRow('agri_trade_batches', re.id, currentStaffId)
            .then(() => agricultureService.upsertTradeBatch(re))
        );
      },
    });
  };

  const updateTradeBatch = (batch: AgriTradeBatch) => {
    const scoped = withBranch(batch);
    const existing = latestRef.current.tradeBatches.find((b) => b.id === scoped.id);
    const prevSnap = existing ? cloneSnapshot(existing) : null;
    const nextSnap = cloneSnapshot(scoped);
    setTradeBatches((prev) => prev.map((b) => (b.id === scoped.id ? scoped : b)));
    trackAgriWrite('agri_trade_batches', scoped.id, scoped.title || scoped.batchCode, () =>
      agricultureService.upsertTradeBatch(scoped)
    );

    if (prevSnap) {
      registerAgriUndoEntry({
        vertical: 'agriculture_farming',
        operationType: 'edit',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: nextSnap.batchCode || nextSnap.title,
        summary: pickLocalizedText(language, {
          fr: `Lot filière ${nextSnap.title} mis à jour`,
          en: `Trade batch ${nextSnap.title} updated`,
          ar: `تم تحديث الدفعة ${nextSnap.title}`,
        }),
        undo: () => {
          const prevCopy = cloneSnapshot(prevSnap);
          setTradeBatches((prev) => prev.map((b) => (b.id === prevCopy.id ? prevCopy : b)));
          trackAgriWrite('agri_trade_batches', prevCopy.id, prevCopy.title || prevCopy.batchCode, () =>
            agricultureService.upsertTradeBatch(withBranch(prevCopy))
          );
        },
        redo: () => {
          const nextCopy = cloneSnapshot(nextSnap);
          setTradeBatches((prev) => prev.map((b) => (b.id === nextCopy.id ? nextCopy : b)));
          trackAgriWrite('agri_trade_batches', nextCopy.id, nextCopy.title || nextCopy.batchCode, () =>
            agricultureService.upsertTradeBatch(nextCopy)
          );
        },
      });
    }
  };

  const deleteTradeBatch = (id: string) => {
    const idx = latestRef.current.tradeBatches.findIndex((b) => b.id === id);
    const existing = idx >= 0 ? cloneSnapshot(latestRef.current.tradeBatches[idx]) : null;
    setTradeBatches((prev) => prev.filter((b) => b.id !== id));
    trackAgriWrite('agri_trade_batches', id, existing?.title || existing?.batchCode || id, () =>
      agricultureService.deleteTradeBatch(id, currentStaffId)
    );

    if (existing) {
      registerAgriUndoEntry({
        vertical: 'agriculture_farming',
        operationType: 'delete',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: existing.batchCode || existing.title,
        summary: pickLocalizedText(language, {
          fr: `Lot filière ${existing.title} supprimé`,
          en: `Trade batch ${existing.title} deleted`,
          ar: `تم حذف الدفعة ${existing.title}`,
        }),
        undo: () => {
          restoreAt(setTradeBatches, existing, idx);
          trackAgriWrite('agri_trade_batches', existing.id, existing.title || existing.batchCode, () =>
            syncCoordinator
              .restoreRow('agri_trade_batches', existing.id, currentStaffId)
              .then(() => agricultureService.upsertTradeBatch(withBranch(cloneSnapshot(existing))))
          );
        },
        redo: () => {
          setTradeBatches((prev) => prev.filter((b) => b.id !== existing.id));
          trackAgriWrite('agri_trade_batches', existing.id, existing.title || existing.batchCode, () =>
            agricultureService.deleteTradeBatch(existing.id, currentStaffId)
          );
        },
      });
    }
  };

  // Reset active branch data to empty state
  const resetToSeed = () => {
    const snap = cloneSnapshot(latestRef.current);
    setParcels((prev) => prev.filter((p) => !belongsToActiveBranch(p)));
    setCropCycles((prev) => prev.filter((c) => !belongsToActiveBranch(c)));
    setTreatmentLogs((prev) => prev.filter((t) => !belongsToActiveBranch(t)));
    setWorkers((prev) => prev.filter((w) => !belongsToActiveBranch(w)));
    setPointages((prev) => prev.filter((p) => !belongsToActiveBranch(p)));
    setDairyCows((prev) => prev.filter((c) => !belongsToActiveBranch(c)));
    setMilkingRecords((prev) => prev.filter((m) => !belongsToActiveBranch(m)));
    setWeighbridgeTickets((prev) => prev.filter((t) => !belongsToActiveBranch(t)));
    setColdStorageChambers((prev) => prev.filter((c) => !belongsToActiveBranch(c)));
    setStockItems((prev) => prev.filter((s) => !belongsToActiveBranch(s)));
    setStockMovements((prev) => prev.filter((m) => !belongsToActiveBranch(m)));
    setHerdHealthEvents((prev) => prev.filter((h) => !belongsToActiveBranch(h)));
    setIrrigationSchedules((prev) => prev.filter((i) => !belongsToActiveBranch(i)));
    setTradeBatches((prev) => prev.filter((b) => !belongsToActiveBranch(b)));

    registerUndoEntry({
      vertical: 'agriculture_farming',
      operationType: 'bulk',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      summary: pickLocalizedText(language, {
        fr: 'Données exploitation agricole réinitialisées',
        en: 'Agriculture data reset',
        ar: 'تمت إعادة ضبط بيانات الاستغلال الفلاحي',
      }),
      undo: () => {
        const s = cloneSnapshot(snap);
        setParcels(s.parcels);
        setCropCycles(s.cropCycles);
        setTreatmentLogs(s.treatmentLogs);
        setWorkers(s.workers);
        setPointages(s.pointages);
        setDairyCows(s.dairyCows);
        setMilkingRecords(s.milkingRecords);
        setWeighbridgeTickets(s.weighbridgeTickets);
        setColdStorageChambers(s.coldStorageChambers);
        setStockItems(s.stockItems);
        setStockMovements(s.stockMovements);
        setHerdHealthEvents(s.herdHealthEvents);
        setIrrigationSchedules(s.irrigationSchedules);
        setTradeBatches(s.tradeBatches);
      },
    });
  };

  const scopedParcels = useMemo(() => parcels.filter(belongsToActiveBranch), [parcels, belongsToActiveBranch]);
  const scopedCropCycles = useMemo(() => cropCycles.filter(belongsToActiveBranch), [cropCycles, belongsToActiveBranch]);
  const scopedTreatmentLogs = useMemo(() => treatmentLogs.filter(belongsToActiveBranch), [treatmentLogs, belongsToActiveBranch]);
  const scopedWorkers = useMemo(() => workers.filter(belongsToActiveBranch), [workers, belongsToActiveBranch]);
  const scopedPointages = useMemo(() => pointages.filter(belongsToActiveBranch), [pointages, belongsToActiveBranch]);
  const scopedDairyCows = useMemo(() => dairyCows.filter(belongsToActiveBranch), [dairyCows, belongsToActiveBranch]);
  const scopedMilkingRecords = useMemo(() => milkingRecords.filter(belongsToActiveBranch), [milkingRecords, belongsToActiveBranch]);
  const scopedWeighbridgeTickets = useMemo(() => weighbridgeTickets.filter(belongsToActiveBranch), [weighbridgeTickets, belongsToActiveBranch]);
  const scopedColdStorage = useMemo(() => coldStorageChambers.filter(belongsToActiveBranch), [coldStorageChambers, belongsToActiveBranch]);
  const scopedStockItems = useMemo(() => stockItems.filter(belongsToActiveBranch), [stockItems, belongsToActiveBranch]);
  const scopedStockMovements = useMemo(() => stockMovements.filter(belongsToActiveBranch), [stockMovements, belongsToActiveBranch]);
  const scopedHerdHealth = useMemo(() => herdHealthEvents.filter(belongsToActiveBranch), [herdHealthEvents, belongsToActiveBranch]);
  const scopedIrrigation = useMemo(() => irrigationSchedules.filter(belongsToActiveBranch), [irrigationSchedules, belongsToActiveBranch]);
  const scopedTradeBatches = useMemo(() => tradeBatches.filter(belongsToActiveBranch), [tradeBatches, belongsToActiveBranch]);

  const parcelProfitabilities = useMemo(
    () =>
      scopedParcels.map((parcel) =>
        computeParcelProfitability({
          parcel,
          cropCycles: scopedCropCycles,
          stockMovements: scopedStockMovements,
          harvestTickets: scopedWeighbridgeTickets,
          pointages: scopedPointages,
          irrigationSchedules: scopedIrrigation,
        })
      ),
    [scopedParcels, scopedCropCycles, scopedStockMovements, scopedWeighbridgeTickets, scopedPointages, scopedIrrigation]
  );

  const cycleProfitabilities = useMemo(
    () =>
      scopedCropCycles.map((cycle) =>
        computeCropCycleProfitability({
          cycle,
          stockMovements: scopedStockMovements,
          harvestTickets: scopedWeighbridgeTickets,
          irrigationSchedules: scopedIrrigation,
        })
      ),
    [scopedCropCycles, scopedStockMovements, scopedWeighbridgeTickets, scopedIrrigation]
  );

  return guardCategoryHookApi({
    category: 'agriculture_farming',
    getPermissionState: () => buildPermissionStateFromAppState(getGlobalState()),
    readOnlyKeys: new Set(['setSelectedParcelId', 'setActiveTradeMode']),
    onBlocked: () => {
      const st = getGlobalState();
      const msg = getAuditorBlockedMessage(st.language);
      showToast({ type: 'error', title: msg.title, message: msg.message, category: 'agriculture_farming' });
    },
    api: {
      parcels: scopedParcels,
      cropCycles: scopedCropCycles,
      treatmentLogs: scopedTreatmentLogs,
      workers: scopedWorkers,
      pointages: scopedPointages,
      dairyCows: scopedDairyCows,
      milkingRecords: scopedMilkingRecords,
      weighbridgeTickets: scopedWeighbridgeTickets,
      coldStorageChambers: scopedColdStorage,
      stockItems: scopedStockItems,
      stockMovements: scopedStockMovements,
      herdHealthEvents: scopedHerdHealth,
      irrigationSchedules: scopedIrrigation,
      tradeBatches: scopedTradeBatches,
      activeTradeMode,
      setActiveTradeMode,
      parcelProfitabilities,
      cycleProfitabilities,
      selectedParcelId,
      setSelectedParcelId,
      addParcel,
      updateParcel,
      deleteParcel,
      addCropCycle,
      updateCropCycle,
      deleteCropCycle,
      addTreatmentLog,
      updateTreatmentLog,
      deleteTreatmentLog,
      addWorker,
      updateWorker,
      deleteWorker,
      addPointage,
      updatePointage,
      deletePointage,
      addDairyCow,
      updateDairyCow,
      deleteDairyCow,
      addMilkingRecord,
      deleteMilkingRecord,
      addWeighbridgeTicket,
      updateWeighbridgeTicket,
      deleteWeighbridgeTicket,
      addColdStorageChamber,
      updateColdStorageChamber,
      deleteColdStorageChamber,
      addStockItem,
      updateStockItem,
      deleteStockItem,
      consumeStockItem,
      restockStockItem,
      addHerdHealthEvent,
      updateHerdHealthEvent,
      deleteHerdHealthEvent,
      logIrrigationSchedule,
      addTradeBatch,
      updateTradeBatch,
      deleteTradeBatch,
      resetToSeed,
      // Backwards-compatibility aliases
      harvestTickets: scopedWeighbridgeTickets,
      livestock: scopedDairyCows,
      addHarvestTicket: addWeighbridgeTicket,
      updateHarvestTicket: updateWeighbridgeTicket,
      deleteHarvestTicket: deleteWeighbridgeTicket,
      addLivestock: addDairyCow,
      updateLivestock: updateDairyCow,
      deleteLivestock: deleteDairyCow,
    },
  });
};
