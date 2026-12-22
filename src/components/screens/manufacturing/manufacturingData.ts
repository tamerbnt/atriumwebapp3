import { useMemo, useCallback, useEffect, useRef } from 'react';
import {
  ManufacturingBom,
  ManufacturingOrder,
  RawMaterialStockItem,
  MaterialTransferVoucher,
  QualityInspectionRecord,
  MfgNcrRecord,
  WorkstationSessionLog,
  MfgAlertRecord,
  MfgFinishedGoodsLot,
  MfgMachineAsset,
  MfgMachineMaintenanceLog,
  MfgCuttingPlan,
  MfgPieceRateEntry,
} from '../../../types';
import { buildScrapNcrArtifacts } from '../../../utils/step5Actions';
import {
  isBomLockedByOrders,
  captureBomSnapshot,
  forkBomNewVersion,
  applySessionToMachineRuntime,
  computePieceRateEarnings,
  formatMfgSequentialCode,
  computeLateReceiptCmupAdjustment,
  optimizeLinearBarCutting1D,
} from '../../../utils/manufacturingDepth';
import { dzdToCentimes, centimesToDzd, roundHalfAwayFromZero } from '../../../utils/money';
import {
  useAtriumSelector,
  getAtriumActions,
  getGlobalState,
  selectCurrentBusinessConfigFromState,
  addNotification,
  showToast,
} from '../../../services/store';
import { buildPermissionStateFromAppState, getAuditorBlockedMessage, guardCategoryHookApi } from '../../../utils/auditorGuard';
import { emitGuideAction } from '../../../guide/guideStore';
import {
  cloneSnapshot,
  pickLocalizedText,
  registerUndoEntry,
} from '../../../services/undoEngine';
import {
  isSupabaseConfigured,
  manufacturingService,
  realtimeService,
  syncCoordinator,
  subscribeConcurrencyResolutions,
  runWithConcurrency,
} from '../../../lib/supabase/index';
import { generateIdempotencyKey } from '../../../lib/supabase/offlineQueue';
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

export const INITIAL_BOMS: ManufacturingBom[] = [];
export const INITIAL_ORDERS: ManufacturingOrder[] = [];
export const INITIAL_RAW_MATERIALS: RawMaterialStockItem[] = [];
export const INITIAL_VOUCHERS: MaterialTransferVoucher[] = [];
export const INITIAL_QC_RECORDS: QualityInspectionRecord[] = [];
export const INITIAL_MFG_MACHINES: MfgMachineAsset[] = [];
export const INITIAL_MFG_MAINTENANCE: MfgMachineMaintenanceLog[] = [];
export const INITIAL_MFG_ALERTS: MfgAlertRecord[] = [];
export const INITIAL_FINISHED_GOODS: MfgFinishedGoodsLot[] = [];
export const INITIAL_SESSION_LOGS: WorkstationSessionLog[] = [];
export const INITIAL_CUTTING_PLANS: MfgCuttingPlan[] = [];

registerUnifiedCategoryHydrator('manufacturing_production', ({ branchId, updatedAfter, onlyTables }) => {
  const tier1Tasks: Array<() => Promise<void>> = [];
  const tier2Tasks: Array<() => Promise<void>> = [];
  const should = (tbl: string) => !onlyTables || onlyTables.has(tbl);

  if (should('mfg_bom_recipes') || should('mfg_bom_ingredients')) {
    tier1Tasks.push(async () => {
      const rows = await manufacturingService.fetchBoms(branchId, updatedAfter);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'boms', rows as ManufacturingBom[], {
          legacyLocalStorageKey: 'atrium_mfg_boms',
        });
      }
    });
  }
  if (should('mfg_orders')) {
    tier1Tasks.push(async () => {
      const rows = await manufacturingService.fetchOrders(branchId, updatedAfter);
      if (Array.isArray(rows) && rows.length > 0) {
        const next = hydrateUnifiedSliceFromRemote(branchId, 'orders', rows as ManufacturingOrder[], {
          legacyLocalStorageKey: 'atrium_mfg_orders',
        });
        getAtriumActions().syncGroupBEntities({ mfgOrders: next }, branchId);
      }
    });
  }
  if (should('mfg_raw_materials')) {
    tier1Tasks.push(async () => {
      const rows = await manufacturingService.fetchRawMaterials(branchId, updatedAfter);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'mfg_materials', rows as RawMaterialStockItem[], {
          legacyLocalStorageKey: 'atrium_mfg_raw_materials_v2',
        });
      }
    });
  }
  if (should('mfg_material_vouchers')) {
    tier2Tasks.push(async () => {
      const rows = await manufacturingService.fetchMaterialVouchers(branchId, updatedAfter);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'mfg_vouchers', rows as MaterialTransferVoucher[], {
          legacyLocalStorageKey: 'atrium_mfg_vouchers',
        });
      }
    });
  }
  if (should('mfg_qc_inspections')) {
    tier2Tasks.push(async () => {
      const rows = await manufacturingService.fetchQcInspections(branchId, updatedAfter);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'mfg_qc_records', rows as QualityInspectionRecord[], {
          legacyLocalStorageKey: 'atrium_mfg_qc_records',
        });
      }
    });
  }
  if (should('mfg_ncr_records') && !isPhase2_5TableQuarantined('mfg_ncr_records')) {
    tier2Tasks.push(async () => {
      const rows = await manufacturingService.fetchNcrRecords(branchId, updatedAfter);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'mfg_ncr_records', rows as MfgNcrRecord[], {
          legacyLocalStorageKey: 'atrium_mfg_ncr_records_v1',
        });
      }
    });
  }
  if (should('mfg_alerts') && !isPhase2_5TableQuarantined('mfg_alerts')) {
    tier2Tasks.push(async () => {
      const rows = await manufacturingService.fetchAlerts(branchId, updatedAfter);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'mfg_alerts', rows as MfgAlertRecord[], {
          legacyLocalStorageKey: 'atrium_mfg_alerts_v2',
        });
      }
    });
  }
  if (should('mfg_finished_goods') && !isPhase2_5TableQuarantined('mfg_finished_goods')) {
    tier2Tasks.push(async () => {
      const rows = await manufacturingService.fetchFinishedGoods(branchId, updatedAfter);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'mfg_finished_goods', rows as MfgFinishedGoodsLot[], {
          legacyLocalStorageKey: 'atrium_mfg_finished_goods_v2',
        });
      }
    });
  }
  if (should('mfg_workstations')) {
    tier1Tasks.push(async () => {
      const rows = await manufacturingService.fetchMachines(branchId, updatedAfter);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'mfg_machines', rows as MfgMachineAsset[], {
          legacyLocalStorageKey: 'atrium_mfg_machines_v2',
        });
      }
    });
  }
  if (should('mfg_machine_maintenance') && !isPhase2_5TableQuarantined('mfg_machine_maintenance')) {
    tier2Tasks.push(async () => {
      const rows = await manufacturingService.fetchMaintenanceLogs(branchId, updatedAfter);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'mfg_maintenance', rows as MfgMachineMaintenanceLog[], {
          legacyLocalStorageKey: 'atrium_mfg_maintenance_v2',
        });
      }
    });
  }
  if (should('mfg_workstation_logs')) {
    tier2Tasks.push(async () => {
      const rows = await manufacturingService.fetchSessionLogs(branchId, updatedAfter);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'mfg_session_logs', rows as WorkstationSessionLog[], {
          legacyLocalStorageKey: 'atrium_mfg_session_logs_v2',
        });
      }
    });
  }
  if (should('mfg_cutting_plans') && !isPhase2_5TableQuarantined('mfg_cutting_plans')) {
    tier2Tasks.push(async () => {
      const rows = await manufacturingService.fetchCuttingPlans(branchId, updatedAfter);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'mfg_cutting_plans', rows as MfgCuttingPlan[], {
          legacyLocalStorageKey: 'atrium_mfg_cutting_plans_v2',
        });
      }
    });
  }
  if (should('mfg_piece_rate_entries') && !isPhase2_5TableQuarantined('mfg_piece_rate_entries')) {
    tier2Tasks.push(async () => {
      const rows = await manufacturingService.fetchPieceRateEntries(branchId, updatedAfter);
      if (Array.isArray(rows) && rows.length > 0) {
        getAtriumActions().syncMfgPieceRateEntriesFromRemote(rows, branchId);
      }
    });
  }

  return { tier1Tasks, tier2Tasks };
});

export const useManufacturingData = () => {
  const currentBranchId = useAtriumSelector((s) => s.currentBranchId);
  const currentBusinessId = useAtriumSelector((s) => s.currentBusinessId);
  const currentAccountId = useAtriumSelector((s) => s.account.id);
  const currentStaffId = useAtriumSelector((s) => s.currentUser.id);
  const language = useAtriumSelector((s) => s.language);
  const activeBranchId = currentBranchId || 'branch_manufacturing_main';
  const activeBusinessId = currentBusinessId || 'biz_manufacturing';
  const belongsToActiveBranch = useCallback(
    (item: { branchId?: string; facilityId?: string }) =>
      (item.branchId || item.facilityId || 'branch_manufacturing_main') === activeBranchId,
    [activeBranchId]
  );
  const withBranch = <T extends object>(item: T): T =>
    ({
      ...item,
      branchId: (item as { branchId?: string }).branchId || activeBranchId,
      businessId: (item as { businessId?: string }).businessId || currentBusinessId || 'biz_manufacturing',
      accountId:
        (item as { accountId?: string }).accountId ||
        currentAccountId ||
        '',
    }) as T;

  const [boms, setBoms] = useUnifiedBranchSlice<ManufacturingBom[]>(
    'boms',
    activeBranchId,
    [],
    'atrium_mfg_boms'
  );
  const [orders, setOrders] = useUnifiedBranchSlice<ManufacturingOrder[]>(
    'orders',
    activeBranchId,
    [],
    'atrium_mfg_orders'
  );
  const [materials, setMaterials] = useUnifiedBranchSlice<RawMaterialStockItem[]>(
    'mfg_materials',
    activeBranchId,
    [],
    'atrium_mfg_raw_materials_v2'
  );
  const [vouchers, setVouchers] = useUnifiedBranchSlice<MaterialTransferVoucher[]>(
    'mfg_vouchers',
    activeBranchId,
    [],
    'atrium_mfg_vouchers'
  );
  const [qcRecords, setQcRecords] = useUnifiedBranchSlice<QualityInspectionRecord[]>(
    'mfg_qc_records',
    activeBranchId,
    [],
    'atrium_mfg_qc_records'
  );
  const [ncrRecords, setNcrRecords] = useUnifiedBranchSlice<MfgNcrRecord[]>(
    'mfg_ncr_records',
    activeBranchId,
    [],
    'atrium_mfg_ncr_records_v1'
  );
  const [alerts, setAlerts] = useUnifiedBranchSlice<MfgAlertRecord[]>(
    'mfg_alerts',
    activeBranchId,
    [],
    'atrium_mfg_alerts_v2'
  );
  const [finishedGoods, setFinishedGoods] = useUnifiedBranchSlice<MfgFinishedGoodsLot[]>(
    'mfg_finished_goods',
    activeBranchId,
    [],
    'atrium_mfg_finished_goods_v2'
  );
  const [machines, setMachines] = useUnifiedBranchSlice<MfgMachineAsset[]>(
    'mfg_machines',
    activeBranchId,
    [],
    'atrium_mfg_machines_v2'
  );
  const [maintenanceLogs, setMaintenanceLogs] = useUnifiedBranchSlice<MfgMachineMaintenanceLog[]>(
    'mfg_maintenance',
    activeBranchId,
    [],
    'atrium_mfg_maintenance_v2'
  );
  const [sessionLogs, setSessionLogs] = useUnifiedBranchSlice<WorkstationSessionLog[]>(
    'mfg_session_logs',
    activeBranchId,
    [],
    'atrium_mfg_session_logs_v2'
  );
  const [cuttingPlans, setCuttingPlans] = useUnifiedBranchSlice<MfgCuttingPlan[]>(
    'mfg_cutting_plans',
    activeBranchId,
    [],
    'atrium_mfg_cutting_plans_v2'
  );

  const trackMfgWrite = useCallback(
    <TResult,>(
      table: string,
      recordId: string,
      entityLabel: string,
      write: () => Promise<TResult>,
      opts?: { opId?: string; undoEntryId?: string; emitPillToast?: boolean; pillTitle?: string }
    ) =>
      runTrackedSyncWrite<TResult>({
        branchId: activeBranchId,
        category: 'manufacturing_production',
        vertical: 'manufacturing_production',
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
    getAtriumActions().syncGroupBEntities({ mfgOrders: orders }, activeBranchId);
  }, [orders, activeBranchId]);

  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    void getAtriumActions().ensureCategoryHydrated(activeBranchId, 'manufacturing_production');
  }, [activeBranchId]);

  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    let cancelled = false;
    const watchedTables = [
      'mfg_bom_recipes',
      'mfg_bom_ingredients',
      'mfg_orders',
      'mfg_raw_materials',
      'mfg_material_vouchers',
      'mfg_qc_inspections',
      'mfg_ncr_records',
      'mfg_alerts',
      'mfg_finished_goods',
      'mfg_workstations',
      'mfg_machine_maintenance',
      'mfg_workstation_logs',
      'mfg_cutting_plans',
      'mfg_piece_rate_entries',
    ].filter((tbl) => !isPhase2_5TableQuarantined(tbl));

    return realtimeService.subscribeTableChanges(watchedTables, (changedTables, deletedIdsByTable) => {
      const prune = (table: string, sliceKey: string) => {
        const ids = deletedIdsByTable[table];
        if (!ids || ids.length === 0) return;
        pruneUnifiedBranchSlice(activeBranchId, sliceKey, ids);
      };

      prune('mfg_bom_recipes', 'boms');
      prune('mfg_orders', 'orders');
      prune('mfg_raw_materials', 'mfg_materials');
      prune('mfg_material_vouchers', 'mfg_vouchers');
      prune('mfg_qc_inspections', 'mfg_qc_records');
      prune('mfg_ncr_records', 'mfg_ncr_records');
      prune('mfg_alerts', 'mfg_alerts');
      prune('mfg_finished_goods', 'mfg_finished_goods');
      prune('mfg_workstations', 'mfg_machines');
      prune('mfg_machine_maintenance', 'mfg_maintenance');
      prune('mfg_workstation_logs', 'mfg_session_logs');
      prune('mfg_cutting_plans', 'mfg_cutting_plans');

      const changedSet = new Set(changedTables);
      const tasks: Array<() => Promise<void>> = [];

      if (changedSet.has('mfg_bom_recipes') || changedSet.has('mfg_bom_ingredients')) {
        tasks.push(async () => {
          const rows = await manufacturingService.fetchBoms(activeBranchId);
          if (!cancelled && Array.isArray(rows) && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, 'boms', rows as ManufacturingBom[]);
          }
        });
      }
      if (changedSet.has('mfg_orders')) {
        tasks.push(async () => {
          const rows = await manufacturingService.fetchOrders(activeBranchId);
          if (!cancelled && Array.isArray(rows) && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, 'orders', rows as ManufacturingOrder[]);
          }
        });
      }
      if (changedSet.has('mfg_raw_materials')) {
        tasks.push(async () => {
          const rows = await manufacturingService.fetchRawMaterials(activeBranchId);
          if (!cancelled && Array.isArray(rows) && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, 'mfg_materials', rows as RawMaterialStockItem[]);
          }
        });
      }
      if (changedSet.has('mfg_material_vouchers')) {
        tasks.push(async () => {
          const rows = await manufacturingService.fetchMaterialVouchers(activeBranchId);
          if (!cancelled && Array.isArray(rows) && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, 'mfg_vouchers', rows as MaterialTransferVoucher[]);
          }
        });
      }
      if (changedSet.has('mfg_qc_inspections')) {
        tasks.push(async () => {
          const rows = await manufacturingService.fetchQcInspections(activeBranchId);
          if (!cancelled && Array.isArray(rows) && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, 'mfg_qc_records', rows as QualityInspectionRecord[]);
          }
        });
      }
      if (changedSet.has('mfg_ncr_records')) {
        tasks.push(async () => {
          const rows = await manufacturingService.fetchNcrRecords(activeBranchId);
          if (!cancelled && Array.isArray(rows) && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, 'mfg_ncr_records', rows as MfgNcrRecord[]);
          }
        });
      }
      if (changedSet.has('mfg_alerts')) {
        tasks.push(async () => {
          const rows = await manufacturingService.fetchAlerts(activeBranchId);
          if (!cancelled && Array.isArray(rows) && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, 'mfg_alerts', rows as MfgAlertRecord[]);
          }
        });
      }
      if (changedSet.has('mfg_finished_goods')) {
        tasks.push(async () => {
          const rows = await manufacturingService.fetchFinishedGoods(activeBranchId);
          if (!cancelled && Array.isArray(rows) && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, 'mfg_finished_goods', rows as MfgFinishedGoodsLot[]);
          }
        });
      }
      if (changedSet.has('mfg_workstations')) {
        tasks.push(async () => {
          const rows = await manufacturingService.fetchMachines(activeBranchId);
          if (!cancelled && Array.isArray(rows) && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, 'mfg_machines', rows as MfgMachineAsset[]);
          }
        });
      }
      if (changedSet.has('mfg_machine_maintenance')) {
        tasks.push(async () => {
          const rows = await manufacturingService.fetchMaintenanceLogs(activeBranchId);
          if (!cancelled && Array.isArray(rows) && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, 'mfg_maintenance', rows as MfgMachineMaintenanceLog[]);
          }
        });
      }
      if (changedSet.has('mfg_workstation_logs')) {
        tasks.push(async () => {
          const rows = await manufacturingService.fetchSessionLogs(activeBranchId);
          if (!cancelled && Array.isArray(rows) && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, 'mfg_session_logs', rows as WorkstationSessionLog[]);
          }
        });
      }
      if (changedSet.has('mfg_cutting_plans')) {
        tasks.push(async () => {
          const rows = await manufacturingService.fetchCuttingPlans(activeBranchId);
          if (!cancelled && Array.isArray(rows) && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, 'mfg_cutting_plans', rows as MfgCuttingPlan[]);
          }
        });
      }
      if (changedSet.has('mfg_piece_rate_entries')) {
        tasks.push(async () => {
          const rows = await manufacturingService.fetchPieceRateEntries(activeBranchId);
          if (!cancelled && Array.isArray(rows) && rows.length > 0) {
            getAtriumActions().syncMfgPieceRateEntriesFromRemote(rows, activeBranchId);
          }
        });
      }

      if (tasks.length > 0) {
        void syncCoordinator.runSingleFlight(
          `manufacturing:rt:${activeBranchId}:${[...changedSet].sort().join(',')}`,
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
      if (evt.table === 'mfg_bom_recipes' || evt.table === 'mfg_bom_ingredients') {
        tasks.push(async () => {
          const rows = await manufacturingService.fetchBoms(activeBranchId);
          if (!cancelled && Array.isArray(rows) && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, 'boms', rows as ManufacturingBom[]);
          }
        });
      } else if (evt.table === 'mfg_orders') {
        tasks.push(async () => {
          const rows = await manufacturingService.fetchOrders(activeBranchId);
          if (!cancelled && Array.isArray(rows) && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, 'orders', rows as ManufacturingOrder[]);
          }
        });
      } else if (evt.table === 'mfg_raw_materials') {
        tasks.push(async () => {
          const rows = await manufacturingService.fetchRawMaterials(activeBranchId);
          if (!cancelled && Array.isArray(rows) && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, 'mfg_materials', rows as RawMaterialStockItem[]);
          }
        });
      } else if (evt.table === 'mfg_material_vouchers') {
        tasks.push(async () => {
          const rows = await manufacturingService.fetchMaterialVouchers(activeBranchId);
          if (!cancelled && Array.isArray(rows) && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, 'mfg_vouchers', rows as MaterialTransferVoucher[]);
          }
        });
      } else if (evt.table === 'mfg_qc_inspections') {
        tasks.push(async () => {
          const rows = await manufacturingService.fetchQcInspections(activeBranchId);
          if (!cancelled && Array.isArray(rows) && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, 'mfg_qc_records', rows as QualityInspectionRecord[]);
          }
        });
      } else if (evt.table === 'mfg_alerts') {
        tasks.push(async () => {
          const rows = await manufacturingService.fetchAlerts(activeBranchId);
          if (!cancelled && Array.isArray(rows) && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, 'mfg_alerts', rows as MfgAlertRecord[]);
          }
        });
      } else if (evt.table === 'mfg_finished_goods') {
        tasks.push(async () => {
          const rows = await manufacturingService.fetchFinishedGoods(activeBranchId);
          if (!cancelled && Array.isArray(rows) && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, 'mfg_finished_goods', rows as MfgFinishedGoodsLot[]);
          }
        });
      } else if (evt.table === 'mfg_workstations') {
        tasks.push(async () => {
          const rows = await manufacturingService.fetchMachines(activeBranchId);
          if (!cancelled && Array.isArray(rows) && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, 'mfg_machines', rows as MfgMachineAsset[]);
          }
        });
      } else if (evt.table === 'mfg_machine_maintenance') {
        tasks.push(async () => {
          const rows = await manufacturingService.fetchMaintenanceLogs(activeBranchId);
          if (!cancelled && Array.isArray(rows) && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, 'mfg_maintenance', rows as MfgMachineMaintenanceLog[]);
          }
        });
      }

      if (tasks.length > 0) {
        void syncCoordinator.runSingleFlight(
          `manufacturing:res:${activeBranchId}:${evt.table}`,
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
    boms,
    orders,
    materials,
    vouchers,
    qcRecords,
    ncrRecords,
    alerts,
    finishedGoods,
    machines,
    maintenanceLogs,
    sessionLogs,
    cuttingPlans,
  });
  latestRef.current = {
    boms,
    orders,
    materials,
    vouchers,
    qcRecords,
    ncrRecords,
    alerts,
    finishedGoods,
    machines,
    maintenanceLogs,
    sessionLogs,
    cuttingPlans,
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

  // Order CRUD
  const addOrder = (order: ManufacturingOrder) => {
    const matchedBom = latestRef.current.boms.find((b) => b.id === order.bomId);
    const enriched: ManufacturingOrder = {
      ...order,
      bomCode: order.bomCode || matchedBom?.bomCode,
      pinnedBomVersion: order.pinnedBomVersion ?? matchedBom?.version ?? 1,
      bomSnapshot: order.bomSnapshot || (matchedBom ? captureBomSnapshot(matchedBom) : undefined),
    };
    const scoped = withBranch(enriched);
    const snap = cloneSnapshot(scoped);
    setOrders((prev) => [scoped, ...prev]);
    emitGuideAction('mfg_create_order');

    const opId = generateIdempotencyKey('mfg');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'manufacturing_production',
      operationType: 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: scoped.orderNumber,
      summary: pickLocalizedText(language, {
        fr: `Ordre de fabrication ${scoped.orderNumber} créé`,
        en: `Production order ${scoped.orderNumber} created`,
        ar: `تم إنشاء أمر التصنيع ${scoped.orderNumber}`,
      }),
      undo: () => {
        setOrders((prev) => prev.filter((o) => o.id !== snap.id));
        trackMfgWrite('mfg_orders', snap.id, snap.orderNumber, () =>
          manufacturingService.deleteOrder(snap.id, currentStaffId),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setOrders((prev) => (prev.some((o) => o.id === re.id) ? prev : [re, ...prev]));
        trackMfgWrite('mfg_orders', re.id, re.orderNumber, () =>
          syncCoordinator
            .restoreRow('mfg_orders', re.id, currentStaffId)
            .then(() => manufacturingService.upsertOrder(re)),
          { emitPillToast: true }
        );
      },
    });
    trackMfgWrite('mfg_orders', scoped.id, scoped.orderNumber, () =>
      manufacturingService.upsertOrder(scoped),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const postManufacturingScfEntry = (params: {
    id: string;
    orderNumber: string;
    productName: string;
    totalCostDzd: number;
    entryDate?: string;
    idempotencyKey?: string;
  }) => {
    const amountCentimes = dzdToCentimes(Number(params.totalCostDzd || 0));
    if (!Number.isFinite(amountCentimes) || amountCentimes <= 0) return;
    const rawCurrency = selectCurrentBusinessConfigFromState(getGlobalState())?.currency;
    const currency = (rawCurrency === 'EUR' || rawCurrency === 'USD' ? rawCurrency : 'DZD') as 'DZD' | 'EUR' | 'USD';
    const entryDate = (params.entryDate || new Date().toISOString()).slice(0, 10);
    getAtriumActions().postManualJournalEntry({
      journalCode: 'OD',
      entryDate,
      pieceRef: params.orderNumber,
      libelle: `Entrée stock produits finis ${params.orderNumber} (${params.productName})`,
      currency,
      sourceVertical: 'manufacturing_production',
      sourceEventType: 'manual',
      sourceDocId: params.id,
      idempotencyKey: params.idempotencyKey || `mfg_fg_${params.id}`,
      silentSuccessToast: true,
      lines: [
        {
          accountCode: '355000',
          accountLabel: `Produits finis — ${params.productName}`,
          debitCentimes: amountCentimes,
          creditCentimes: 0,
        },
        {
          accountCode: '724000',
          accountLabel: `Variation de stocks produits — ${params.orderNumber}`,
          debitCentimes: 0,
          creditCentimes: amountCentimes,
        },
      ],
    });
  };

  const updateOrder = (order: ManufacturingOrder) => {
    const scoped = withBranch(order);
    const existing = latestRef.current.orders.find((o) => o.id === order.id);
    const prevSnap = existing ? cloneSnapshot(existing) : null;
    const nextSnap = cloneSnapshot(scoped);
    setOrders((prev) => prev.map((o) => (o.id === order.id ? scoped : o)));

    if (existing?.status !== 'Completed' && scoped.status === 'Completed') {
      postManufacturingScfEntry({
        id: scoped.id,
        orderNumber: scoped.orderNumber,
        productName: scoped.productName,
        totalCostDzd: Number(scoped.totalCostDzd || 0),
        entryDate: new Date().toISOString().slice(0, 10),
        idempotencyKey: `mfg_fg_${scoped.id}`,
      });
    }

    const opId = generateIdempotencyKey('mfg');
    let undoEntryId: string | undefined;
    if (prevSnap) {
      const undoEntry = registerUndoEntry({
        opId,
        syncStatus: 'saving',
        vertical: 'manufacturing_production',
        operationType: 'edit',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: nextSnap.orderNumber,
        summary: pickLocalizedText(language, {
          fr: `Ordre ${nextSnap.orderNumber} modifié`,
          en: `Production order ${nextSnap.orderNumber} updated`,
          ar: `تم تعديل أمر التصنيع ${nextSnap.orderNumber}`,
        }),
        undo: () => {
          const prevCopy = cloneSnapshot(prevSnap);
          setOrders((prev) => prev.map((o) => (o.id === prevCopy.id ? prevCopy : o)));
          trackMfgWrite('mfg_orders', prevCopy.id, prevCopy.orderNumber, () =>
            manufacturingService.upsertOrder(withBranch(prevCopy)),
            { emitPillToast: true }
          );
        },
        redo: () => {
          const nextCopy = cloneSnapshot(nextSnap);
          setOrders((prev) => prev.map((o) => (o.id === nextCopy.id ? nextCopy : o)));
          trackMfgWrite('mfg_orders', nextCopy.id, nextCopy.orderNumber, () =>
            manufacturingService.upsertOrder(nextCopy),
            { emitPillToast: true }
          );
        },
      });
      undoEntryId = undoEntry?.id;
    }
    trackMfgWrite('mfg_orders', scoped.id, scoped.orderNumber, () =>
      manufacturingService.upsertOrder(scoped),
      prevSnap ? { opId, undoEntryId } : { emitPillToast: true }
    );
  };

  const deleteOrder = (id: string) => {
    const idx = latestRef.current.orders.findIndex((o) => o.id === id);
    const existing = idx >= 0 ? cloneSnapshot(latestRef.current.orders[idx]) : null;
    setOrders((prev) => prev.filter((o) => o.id !== id));

    const opId = generateIdempotencyKey('mfg');
    let undoEntryId: string | undefined;
    if (existing) {
      const undoEntry = registerUndoEntry({
        opId,
        syncStatus: 'saving',
        vertical: 'manufacturing_production',
        operationType: 'delete',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: existing.orderNumber,
        summary: pickLocalizedText(language, {
          fr: `Ordre ${existing.orderNumber} supprimé`,
          en: `Production order ${existing.orderNumber} deleted`,
          ar: `تم حذف أمر التصنيع ${existing.orderNumber}`,
        }),
        undo: () => {
          restoreAt(setOrders, existing, idx);
          trackMfgWrite('mfg_orders', existing.id, existing.orderNumber, () =>
            syncCoordinator
              .restoreRow('mfg_orders', existing.id, currentStaffId)
              .then(() => manufacturingService.upsertOrder(withBranch(cloneSnapshot(existing)))),
            { emitPillToast: true }
          );
        },
        redo: () => {
          setOrders((prev) => prev.filter((o) => o.id !== existing.id));
          trackMfgWrite('mfg_orders', existing.id, existing.orderNumber, () =>
            manufacturingService.deleteOrder(existing.id, currentStaffId),
            { emitPillToast: true }
          );
        },
      });
      undoEntryId = undoEntry?.id;
    }
    trackMfgWrite('mfg_orders', id, existing?.orderNumber || id, () =>
      manufacturingService.deleteOrder(id, currentStaffId),
      existing ? { opId, undoEntryId } : { emitPillToast: true }
    );
  };

  const updateOrderStatus = (id: string, status: ManufacturingOrder['status']) => {
    const existing = latestRef.current.orders.find((o) => o.id === id);
    if (!existing) return;
    const prevSnap = cloneSnapshot(existing);
    const next = withBranch({ ...existing, status });
    const nextSnap = cloneSnapshot(next);
    setOrders((prev) => prev.map((o) => (o.id === id ? next : o)));

    const rewardAmt = dzdToCentimes(Number(existing.totalCostDzd || 0));
    if (status === 'Completed' && existing.status !== 'Completed') {
      postManufacturingScfEntry({
        id: existing.id,
        orderNumber: existing.orderNumber,
        productName: existing.productName,
        totalCostDzd: Number(existing.totalCostDzd || 0),
        entryDate: new Date().toISOString().slice(0, 10),
        idempotencyKey: `mfg_fg_${existing.id}`,
      });
    }
    if (status === 'Completed' && existing.status !== 'Completed' && rewardAmt > 0 && (existing.crmPartyId || existing.clientName)) {
      getAtriumActions().emitBusinessRewardEvent({
        eventType: 'production_order_delivered',
        sourceVertical: 'manufacturing_production',
        partyId: existing.crmPartyId,
        customerLookup: {
          entityType: 'mfg_client',
          entityId: existing.clientOrderId || existing.id,
          displayName: existing.clientName || existing.productName,
        },
        amountCentimes: rewardAmt,
        items: [
          {
            itemId: existing.bomId || existing.id,
            formuleId: existing.bomId,
            name: existing.productName || 'Production Order',
            quantity: Math.max(1, Number(existing.targetQuantity || 1)),
            amountCentimes: rewardAmt,
          },
        ],
        sourceRecordType: 'mfg_order',
        sourceRecordId: existing.id,
        idempotencyKey: `evt_mfg_${existing.id}`,
        businessId: activeBusinessId,
        branchId: activeBranchId,
      });
    } else if (existing.status === 'Completed' && status !== 'Completed') {
      getAtriumActions().reverseRewardEventsForSource(
        'mfg_order',
        existing.id,
        `Manufacturing order reverted to ${status}`
      );
    }

    const opId = generateIdempotencyKey('mfg');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'manufacturing_production',
      operationType: 'status',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: existing.orderNumber,
      summary: pickLocalizedText(language, {
        fr: `Statut OF ${existing.orderNumber} → ${status}`,
        en: `Order ${existing.orderNumber} → ${status}`,
        ar: `تحديث حالة التصنيع ${existing.orderNumber} → ${status}`,
      }),
      undo: () => {
        const prevCopy = cloneSnapshot(prevSnap);
        setOrders((prev) => prev.map((o) => (o.id === prevCopy.id ? prevCopy : o)));
        trackMfgWrite('mfg_orders', prevCopy.id, prevCopy.orderNumber, () =>
          manufacturingService.upsertOrder(withBranch(prevCopy)),
          { emitPillToast: true }
        );
        if (nextSnap.status === 'Completed' && prevCopy.status !== 'Completed') {
          getAtriumActions().reverseRewardEventsForSource(
            'mfg_order',
            prevCopy.id,
            'Manufacturing completion undone'
          );
        }
      },
      redo: () => {
        const nextCopy = cloneSnapshot(nextSnap);
        setOrders((prev) => prev.map((o) => (o.id === nextCopy.id ? nextCopy : o)));
        trackMfgWrite('mfg_orders', nextCopy.id, nextCopy.orderNumber, () =>
          manufacturingService.upsertOrder(nextCopy),
          { emitPillToast: true }
        );
      },
    });
    trackMfgWrite('mfg_orders', next.id, next.orderNumber, () =>
      manufacturingService.upsertOrder(next),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  // BOM CRUD
  const addBom = (bom: ManufacturingBom) => {
    const scoped = withBranch(bom);
    const snap = cloneSnapshot(scoped);
    setBoms((prev) => [scoped, ...prev]);
    emitGuideAction('mfg_add_bom');

    const opId = generateIdempotencyKey('mfg');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'manufacturing_production',
      operationType: 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: scoped.bomCode,
      summary: pickLocalizedText(language, {
        fr: `Nomenclature ${scoped.bomCode} créée`,
        en: `BOM ${scoped.bomCode} created`,
        ar: `تم إنشاء قائمة المواد ${scoped.bomCode}`,
      }),
      undo: () => {
        setBoms((prev) => prev.filter((b) => b.id !== snap.id));
        trackMfgWrite('mfg_bom_recipes', snap.id, snap.bomCode, () =>
          manufacturingService.deleteBom(snap.id, currentStaffId),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setBoms((prev) => (prev.some((b) => b.id === re.id) ? prev : [re, ...prev]));
        trackMfgWrite('mfg_bom_recipes', re.id, re.bomCode, () =>
          syncCoordinator
            .restoreRow('mfg_bom_recipes', re.id, currentStaffId)
            .then(() => manufacturingService.upsertBom(re)),
          { emitPillToast: true }
        );
      },
    });
    trackMfgWrite('mfg_bom_recipes', scoped.id, scoped.bomCode, () =>
      manufacturingService.upsertBom(scoped),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const forkBom = (sourceBom: ManufacturingBom, updates: Partial<ManufacturingBom>) => {
    const { archivedSource, nextBom } = forkBomNewVersion(sourceBom, updates);
    const scopedArchived = withBranch(archivedSource);
    const scopedNext = withBranch(nextBom);
    setBoms((prev) => [
      scopedNext,
      ...prev.map((b) => (b.id === scopedArchived.id ? scopedArchived : b)),
    ]);
    trackMfgWrite('mfg_bom_recipes', scopedNext.id, scopedNext.bomCode, () =>
      manufacturingService.forkBomVersion(scopedArchived.id, scopedNext),
      { emitPillToast: true }
    );
    showToast({
      type: 'info',
      title: pickLocalizedText(language, {
        fr: `Nomenclature révisée (v${scopedNext.version})`,
        en: `BOM forked (v${scopedNext.version})`,
        ar: `تم إنشاء نسخة جديدة (${scopedNext.version})`,
      }),
      message: pickLocalizedText(language, {
        fr: `${scopedNext.bomCode} verrouillée sur OF actifs — nouvelle version v${scopedNext.version} créée.`,
        en: `${scopedNext.bomCode} locked by active orders — forked to v${scopedNext.version}.`,
        ar: `النسخة السابقة مقفلة بأوامر تصنيع نشطة — تم إنشاء النسخة v${scopedNext.version}.`,
      }),
    });
    return scopedNext;
  };

  const updateBom = (bom: ManufacturingBom) => {
    const existing = latestRef.current.boms.find((b) => b.id === bom.id);
    if (existing && isBomLockedByOrders(existing.id, latestRef.current.orders)) {
      return forkBom(existing, bom);
    }

    const scoped = withBranch(bom);
    const prevSnap = existing ? cloneSnapshot(existing) : null;
    const nextSnap = cloneSnapshot(scoped);
    setBoms((prev) => prev.map((b) => (b.id === bom.id ? scoped : b)));

    const opId = generateIdempotencyKey('mfg');
    let undoEntryId: string | undefined;
    if (prevSnap) {
      const undoEntry = registerUndoEntry({
        opId,
        syncStatus: 'saving',
        vertical: 'manufacturing_production',
        operationType: 'edit',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: nextSnap.bomCode,
        summary: pickLocalizedText(language, {
          fr: `Nomenclature ${nextSnap.bomCode} modifiée`,
          en: `BOM ${nextSnap.bomCode} updated`,
          ar: `تم تعديل قائمة المواد ${nextSnap.bomCode}`,
        }),
        undo: () => {
          const prevCopy = cloneSnapshot(prevSnap);
          setBoms((prev) => prev.map((b) => (b.id === prevCopy.id ? prevCopy : b)));
          trackMfgWrite('mfg_bom_recipes', prevCopy.id, prevCopy.bomCode, () =>
            manufacturingService.upsertBom(withBranch(prevCopy)),
            { emitPillToast: true }
          );
        },
        redo: () => {
          const nextCopy = cloneSnapshot(nextSnap);
          setBoms((prev) => prev.map((b) => (b.id === nextCopy.id ? nextCopy : b)));
          trackMfgWrite('mfg_bom_recipes', nextCopy.id, nextCopy.bomCode, () =>
            manufacturingService.upsertBom(nextCopy),
            { emitPillToast: true }
          );
        },
      });
      undoEntryId = undoEntry?.id;
    }
    trackMfgWrite('mfg_bom_recipes', scoped.id, scoped.bomCode, () =>
      manufacturingService.upsertBom(scoped),
      prevSnap ? { opId, undoEntryId } : { emitPillToast: true }
    );
    return scoped;
  };

  const deleteBom = (id: string) => {
    const idx = latestRef.current.boms.findIndex((b) => b.id === id);
    const existing = idx >= 0 ? cloneSnapshot(latestRef.current.boms[idx]) : null;
    setBoms((prev) => prev.filter((b) => b.id !== id));

    const opId = generateIdempotencyKey('mfg');
    let undoEntryId: string | undefined;
    if (existing) {
      const undoEntry = registerUndoEntry({
        opId,
        syncStatus: 'saving',
        vertical: 'manufacturing_production',
        operationType: 'delete',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: existing.bomCode,
        summary: pickLocalizedText(language, {
          fr: `Nomenclature ${existing.bomCode} supprimée`,
          en: `BOM ${existing.bomCode} deleted`,
          ar: `تم حذف قائمة المواد ${existing.bomCode}`,
        }),
        undo: () => {
          restoreAt(setBoms, existing, idx);
          trackMfgWrite('mfg_bom_recipes', existing.id, existing.bomCode, () =>
            syncCoordinator
              .restoreRow('mfg_bom_recipes', existing.id, currentStaffId)
              .then(() => manufacturingService.upsertBom(withBranch(cloneSnapshot(existing)))),
            { emitPillToast: true }
          );
        },
        redo: () => {
          setBoms((prev) => prev.filter((b) => b.id !== existing.id));
          trackMfgWrite('mfg_bom_recipes', existing.id, existing.bomCode, () =>
            manufacturingService.deleteBom(existing.id, currentStaffId),
            { emitPillToast: true }
          );
        },
      });
      undoEntryId = undoEntry?.id;
    }
    trackMfgWrite('mfg_bom_recipes', id, existing?.bomCode || id, () =>
      manufacturingService.deleteBom(id, currentStaffId),
      existing ? { opId, undoEntryId } : { emitPillToast: true }
    );
  };

  // Raw Materials CRUD
  const materialsContract = useMemo(
    () =>
      createCollectionContract<RawMaterialStockItem>({
        table: 'mfg_raw_materials',
        vertical: 'manufacturing_production',
        getItems: () => latestRef.current.materials,
        setItems: setMaterials,
        scope: {
          getBusinessId: () => activeBusinessId,
          getBranchId: () => activeBranchId,
          getLanguage: () => language,
          getActorStaffId: () => currentStaffId,
          scopeItem: (entry) => withBranch(entry),
        },
        remote: {
          upsert: (entry) => manufacturingService.upsertRawMaterial(entry),
          softDelete: (id, staffId) => manufacturingService.deleteRawMaterial(id, staffId),
        },
      }),
    [activeBusinessId, activeBranchId, currentStaffId, language]
  );

  const addMaterial = (mat: RawMaterialStockItem) => {
    emitGuideAction('mfg_add_material');
    void materialsContract.create(mat, {
      entityLabel: mat.name,
      summary: {
        fr: `Matière première ${mat.name} ajoutée`,
        en: `Raw material ${mat.name} added`,
        ar: `تمت إضافة المادة الخام ${mat.name}`,
      },
    });
  };

  const updateMaterial = (mat: RawMaterialStockItem) => {
    void materialsContract.update(mat.id, mat, {
      entityLabel: mat.name,
      summary: {
        fr: `Matière ${mat.name} mise à jour`,
        en: `Raw material ${mat.name} updated`,
        ar: `تم تحديث المادة الخام ${mat.name}`,
      },
    });
  };

  const deleteMaterial = (id: string) => {
    const existing = latestRef.current.materials.find((m) => m.id === id);
    void materialsContract.delete(id, {
      entityLabel: existing?.name || id,
      summary: {
        fr: `Matière première ${existing?.name || id} supprimée`,
        en: `Raw material ${existing?.name || id} deleted`,
        ar: `تم حذف المادة الخام ${existing?.name || id}`,
      },
    });
  };

  // Transfer Vouchers CRUD
  const addVoucher = (voucher: MaterialTransferVoucher) => {
    const scoped = withBranch(voucher);
    const snap = cloneSnapshot(scoped);
    setVouchers((prev) => [scoped, ...prev]);

    if (scoped.voucherType === 'BonDeReception') {
      for (const item of scoped.items || []) {
        const mat = latestRef.current.materials.find((m) => m.id === item.materialId);
        if (!mat) continue;
        const cmupCheck = computeLateReceiptCmupAdjustment({
          material: mat,
          incomingQty: item.quantity,
          incomingUnitCostDzd: item.unitCostDzd,
          vouchers: latestRef.current.vouchers,
          activeOrders: latestRef.current.orders,
        });
        if (cmupCheck.hasMaterialDeltaWarning) {
          const deltaMap = new Map(
            cmupCheck.affectedOrders.map((a) => [a.orderId, a.recalcDeltaCentimes])
          );
          setOrders((prev) =>
            prev.map((o) => {
              const delta = deltaMap.get(o.id);
              if (!delta) return o;
              const nextOrder = {
                ...o,
                cmupRecalcDeltaCentimes: (o.cmupRecalcDeltaCentimes || 0) + delta,
                updatedAt: new Date().toISOString(),
              };
              trackMfgWrite('mfg_orders', nextOrder.id, nextOrder.orderNumber, () =>
                manufacturingService.upsertOrder(nextOrder)
              );
              return nextOrder;
            })
          );
          showToast({
            type: 'warning',
            title: pickLocalizedText(language, {
              fr: `Recalcul CMUP tardif (${mat.name})`,
              en: `Late-Receipt CMUP Adjustment (${mat.name})`,
              ar: `إعادة حساب التكلفة المرجحة المتأخرة (${mat.name})`,
            }),
            message: pickLocalizedText(language, {
              fr: `${cmupCheck.affectedOrders.length} OF actif(s) impacté(s) par la variation de coût unitaire.`,
              en: `${cmupCheck.affectedOrders.length} active order(s) impacted by unit cost change.`,
              ar: `تأثرت ${cmupCheck.affectedOrders.length} أوامر تصنيع بتغير سعر الشراء.`,
            }),
          });
        }
      }
    }

    const opId = generateIdempotencyKey('mfg');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'manufacturing_production',
      operationType: 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: scoped.voucherNumber,
      summary: pickLocalizedText(language, {
        fr: `Bon matière ${scoped.voucherNumber} enregistré`,
        en: `Material voucher ${scoped.voucherNumber} recorded`,
        ar: `تم تسجيل سند المواد ${scoped.voucherNumber}`,
      }),
      undo: () => {
        setVouchers((prev) => prev.filter((v) => v.id !== snap.id));
        trackMfgWrite('mfg_material_vouchers', snap.id, snap.voucherNumber, () =>
          syncCoordinator.softDeleteRow('mfg_material_vouchers', snap.id, currentStaffId),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setVouchers((prev) => (prev.some((v) => v.id === re.id) ? prev : [re, ...prev]));
        trackMfgWrite('mfg_material_vouchers', re.id, re.voucherNumber, () =>
          syncCoordinator
            .restoreRow('mfg_material_vouchers', re.id, currentStaffId)
            .then(() => manufacturingService.processMaterialVoucher(re)),
          { emitPillToast: true }
        );
      },
    });
    trackMfgWrite('mfg_material_vouchers', scoped.id, scoped.voucherNumber, () =>
      manufacturingService.processMaterialVoucher(scoped),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  // Quality Inspections CRUD
  const addQcRecord = (record: QualityInspectionRecord) => {
    const scoped = withBranch(record);
    const snap = cloneSnapshot(scoped);
    setQcRecords((prev) => [scoped, ...prev]);
    emitGuideAction('mfg_record_qc');

    const opId = generateIdempotencyKey('mfg');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'manufacturing_production',
      operationType: 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: scoped.inspectionNumber,
      summary: pickLocalizedText(language, {
        fr: `Contrôle qualité ${scoped.inspectionNumber} ajouté`,
        en: `QC inspection ${scoped.inspectionNumber} added`,
        ar: `تمت إضافة فحص الجودة ${scoped.inspectionNumber}`,
      }),
      undo: () => {
        setQcRecords((prev) => prev.filter((q) => q.id !== snap.id));
        trackMfgWrite('mfg_qc_inspections', snap.id, snap.inspectionNumber, () =>
          syncCoordinator.softDeleteRow('mfg_qc_inspections', snap.id, currentStaffId),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setQcRecords((prev) => (prev.some((q) => q.id === re.id) ? prev : [re, ...prev]));
        trackMfgWrite('mfg_qc_inspections', re.id, re.inspectionNumber, () =>
          syncCoordinator
            .restoreRow('mfg_qc_inspections', re.id, currentStaffId)
            .then(() => manufacturingService.upsertQcInspection(re)),
          { emitPillToast: true }
        );
      },
    });
    trackMfgWrite('mfg_qc_inspections', scoped.id, scoped.inspectionNumber, () =>
      manufacturingService.upsertQcInspection(scoped),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const updateQcRecord = (record: QualityInspectionRecord) => {
    const scoped = withBranch(record);
    const existing = latestRef.current.qcRecords.find((q) => q.id === record.id);
    const prevSnap = existing ? cloneSnapshot(existing) : null;
    const nextSnap = cloneSnapshot(scoped);
    setQcRecords((prev) => prev.map((q) => (q.id === record.id ? scoped : q)));

    const opId = generateIdempotencyKey('mfg');
    let undoEntryId: string | undefined;
    if (prevSnap) {
      const undoEntry = registerUndoEntry({
        opId,
        syncStatus: 'saving',
        vertical: 'manufacturing_production',
        operationType: 'edit',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: nextSnap.inspectionNumber,
        summary: pickLocalizedText(language, {
          fr: `Contrôle qualité ${nextSnap.inspectionNumber} modifié`,
          en: `QC inspection ${nextSnap.inspectionNumber} updated`,
          ar: `تم تعديل فحص الجودة ${nextSnap.inspectionNumber}`,
        }),
        undo: () => {
          const prevCopy = cloneSnapshot(prevSnap);
          setQcRecords((prev) => prev.map((q) => (q.id === prevCopy.id ? prevCopy : q)));
          trackMfgWrite('mfg_qc_inspections', prevCopy.id, prevCopy.inspectionNumber, () =>
            manufacturingService.upsertQcInspection(withBranch(prevCopy)),
            { emitPillToast: true }
          );
        },
        redo: () => {
          const nextCopy = cloneSnapshot(nextSnap);
          setQcRecords((prev) => prev.map((q) => (q.id === nextCopy.id ? nextCopy : q)));
          trackMfgWrite('mfg_qc_inspections', nextCopy.id, nextCopy.inspectionNumber, () =>
            manufacturingService.upsertQcInspection(nextCopy),
            { emitPillToast: true }
          );
        },
      });
      undoEntryId = undoEntry?.id;
    }
    trackMfgWrite('mfg_qc_inspections', scoped.id, scoped.inspectionNumber, () =>
      manufacturingService.upsertQcInspection(scoped),
      prevSnap ? { opId, undoEntryId } : { emitPillToast: true }
    );
  };

  const deleteQcRecord = (id: string) => {
    const idx = latestRef.current.qcRecords.findIndex((q) => q.id === id);
    const existing = idx >= 0 ? cloneSnapshot(latestRef.current.qcRecords[idx]) : null;
    setQcRecords((prev) => prev.filter((q) => q.id !== id));

    const opId = generateIdempotencyKey('mfg');
    let undoEntryId: string | undefined;
    if (existing) {
      const undoEntry = registerUndoEntry({
        opId,
        syncStatus: 'saving',
        vertical: 'manufacturing_production',
        operationType: 'delete',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: existing.inspectionNumber,
        summary: pickLocalizedText(language, {
          fr: `Contrôle qualité ${existing.inspectionNumber} supprimé`,
          en: `QC inspection ${existing.inspectionNumber} deleted`,
          ar: `تم حذف فحص الجودة ${existing.inspectionNumber}`,
        }),
        undo: () => {
          restoreAt(setQcRecords, existing, idx);
          trackMfgWrite('mfg_qc_inspections', existing.id, existing.inspectionNumber, () =>
            syncCoordinator
              .restoreRow('mfg_qc_inspections', existing.id, currentStaffId)
              .then(() => manufacturingService.upsertQcInspection(withBranch(cloneSnapshot(existing)))),
            { emitPillToast: true }
          );
        },
        redo: () => {
          setQcRecords((prev) => prev.filter((q) => q.id !== existing.id));
          trackMfgWrite('mfg_qc_inspections', existing.id, existing.inspectionNumber, () =>
            manufacturingService.deleteQcInspection(existing.id, currentStaffId),
            { emitPillToast: true }
          );
        },
      });
      undoEntryId = undoEntry?.id;
    }
    trackMfgWrite('mfg_qc_inspections', id, existing?.inspectionNumber || id, () =>
      manufacturingService.deleteQcInspection(id, currentStaffId),
      existing ? { opId, undoEntryId } : { emitPillToast: true }
    );
  };

  // Gate 1 Condition #2: Record Scrapped QC + MfgNcrRecord ONLY; hold all stock/WIP/CMUP valuation adjustments.
  const recordScrapWithNcr = (input: {
    orderId: string;
    orderNumber: string;
    batchLotNumber: string;
    productName: string;
    inspectorName: string;
    scrappedQuantity: number;
    reason: string;
    notes?: string;
  }) => {
    const seq = latestRef.current.ncrRecords.length + 1;
    const year = new Date().getFullYear();
    const { qcRecord, ncrRecord } = buildScrapNcrArtifacts({
      ncrId: `ncr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      qcId: `qc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      ncrNumber: `NCR-${year}-${String(seq).padStart(4, '0')}`,
      inspectionNumber: `QC-REB-${year}-${String(seq).padStart(4, '0')}`,
      accountId: currentAccountId || '',
      businessId: currentBusinessId || 'biz_manufacturing',
      branchId: activeBranchId,
      staffId: currentStaffId || '',
      orderId: input.orderId,
      orderNumber: input.orderNumber,
      batchLotNumber: input.batchLotNumber,
      productName: input.productName,
      inspectorName: input.inspectorName,
      scrappedQuantity: input.scrappedQuantity,
      reason: input.reason,
      notes: input.notes,
      inspectionDate: new Date().toISOString().slice(0, 10),
    });

    const scopedQc = withBranch(qcRecord) as QualityInspectionRecord;
    const scopedNcr = withBranch(ncrRecord) as MfgNcrRecord;
    setQcRecords((prev) => [scopedQc, ...prev]);
    setNcrRecords((prev) => [scopedNcr, ...prev]);

    const opId = generateIdempotencyKey('mfg');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'manufacturing_production',
      operationType: 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: scopedNcr.ncrNumber,
      summary: pickLocalizedText(language, {
        fr: `Rebut & NCR ${scopedNcr.ncrNumber} enregistrés (${scopedNcr.scrappedQuantity} U · CMUP en attente)`,
        en: `Scrap & NCR ${scopedNcr.ncrNumber} recorded (${scopedNcr.scrappedQuantity} U · CMUP held)`,
        ar: `تم تسجيل الإتلاف وتقرير ${scopedNcr.ncrNumber} (تعديل التكلفة معلق)`,
      }),
      undo: () => {
        setQcRecords((prev) => prev.filter((q) => q.id !== scopedQc.id));
        setNcrRecords((prev) => prev.filter((n) => n.id !== scopedNcr.id));
        trackMfgWrite('mfg_ncr_records', scopedNcr.id, scopedNcr.ncrNumber, () =>
          syncCoordinator.softDeleteRow('mfg_ncr_records', scopedNcr.id, currentStaffId),
          { emitPillToast: true }
        );
        trackMfgWrite('mfg_qc_inspections', scopedQc.id, scopedQc.inspectionNumber, () =>
          syncCoordinator.softDeleteRow('mfg_qc_inspections', scopedQc.id, currentStaffId)
        );
      },
      redo: () => {
        setQcRecords((prev) => (prev.some((q) => q.id === scopedQc.id) ? prev : [scopedQc, ...prev]));
        setNcrRecords((prev) => (prev.some((n) => n.id === scopedNcr.id) ? prev : [scopedNcr, ...prev]));
        trackMfgWrite('mfg_ncr_records', scopedNcr.id, scopedNcr.ncrNumber, () =>
          manufacturingService.recordScrapWithNcr({ qcRecord: scopedQc, ncrRecord: scopedNcr }),
          { emitPillToast: true }
        );
      },
    });
    trackMfgWrite('mfg_ncr_records', scopedNcr.id, scopedNcr.ncrNumber, () =>
      manufacturingService.recordScrapWithNcr({ qcRecord: scopedQc, ncrRecord: scopedNcr }),
      { opId, undoEntryId: undoEntry?.id }
    );

    return { qcRecord: scopedQc, ncrRecord: scopedNcr };
  };

  // Workstation Session Logging + Runtime Hours + Piece-Rate Payroll Bridge
  const logWorkstationSession = (
    log: WorkstationSessionLog,
    ratePerPieceCentimes?: number
  ) => {
    const scopedLog = withBranch(log);
    setSessionLogs((prev) => [scopedLog, ...prev]);
    trackMfgWrite('mfg_workstation_logs', scopedLog.id, scopedLog.orderNumber || scopedLog.workCenterName || scopedLog.id, () =>
      manufacturingService.upsertSessionLog(scopedLog),
      { emitPillToast: true }
    );

    const targetMachine = latestRef.current.machines.find(
      (m) => m.id === scopedLog.workCenterId || m.name === scopedLog.workCenterName
    );
    if (targetMachine) {
      const updatedMachine = applySessionToMachineRuntime(
        targetMachine,
        scopedLog.durationSeconds,
        scopedLog.goodQuantity + scopedLog.scrapQuantity
      );
      setMachines((prev) => prev.map((m) => (m.id === updatedMachine.id ? updatedMachine : m)));
      trackMfgWrite('mfg_workstations', updatedMachine.id, updatedMachine.name, () =>
        manufacturingService.upsertMachine(updatedMachine)
      );
    }

    const targetOrder = latestRef.current.orders.find(
      (o) => o.id === scopedLog.orderId || o.orderNumber === scopedLog.orderNumber
    );
    if (targetOrder) {
      const hourlyRateDzd = Number(targetMachine?.hourlyCostDzd || 0);
      const addedLaborCentimes = roundHalfAwayFromZero(
        dzdToCentimes(hourlyRateDzd) * (Math.max(0, scopedLog.durationSeconds) / 3600)
      );
      const nextProduced = (targetOrder.actualQuantityProduced || targetOrder.quantityProduced || 0) + scopedLog.goodQuantity;
      const nextScrap = (targetOrder.scrapQuantity || targetOrder.quantityScrapped || 0) + scopedLog.scrapQuantity;
      const nextStatus: ManufacturingOrder['status'] =
        nextProduced >= targetOrder.targetQuantity ? 'QC_Pending' : 'InProduction';
      const updatedOrder: ManufacturingOrder = {
        ...targetOrder,
        actualQuantityProduced: nextProduced,
        quantityProduced: nextProduced,
        scrapQuantity: nextScrap,
        quantityScrapped: nextScrap,
        actualLaborCostCentimes: (targetOrder.actualLaborCostCentimes || 0) + addedLaborCentimes,
        status: nextStatus,
        updatedAt: new Date().toISOString(),
      };
      setOrders((prev) => prev.map((o) => (o.id === updatedOrder.id ? updatedOrder : o)));
      trackMfgWrite('mfg_orders', updatedOrder.id, updatedOrder.orderNumber, () =>
        manufacturingService.upsertOrder(updatedOrder)
      );
    }

    const effectiveRate = ratePerPieceCentimes ?? scopedLog.pieceRateCentimes ?? targetOrder?.unitPieceRateCentimes ?? 0;
    let pieceEntry: MfgPieceRateEntry | null = null;
    if (scopedLog.goodQuantity > 0 && effectiveRate > 0) {
      const grossCentimes = computePieceRateEarnings({
        goodUnits: scopedLog.goodQuantity,
        ratePerPieceCentimes: effectiveRate,
      });
      const periodMonth = (scopedLog.endTime || scopedLog.startTime || new Date().toISOString()).slice(0, 7);
      pieceEntry = withBranch<MfgPieceRateEntry>({
        id: `mpr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        accountId: scopedLog.accountId,
        businessId: scopedLog.businessId,
        branchId: scopedLog.branchId,
        staffId: scopedLog.operatorStaffId || scopedLog.staffId,
        operatorStaffId: scopedLog.operatorStaffId || scopedLog.staffId,
        operatorName: scopedLog.operatorName,
        workstationLogId: scopedLog.id,
        orderId: scopedLog.orderId,
        orderNumber: scopedLog.orderNumber,
        periodMonth,
        goodUnits: scopedLog.goodQuantity,
        scrapUnits: scopedLog.scrapQuantity,
        ratePerPieceCentimes: effectiveRate,
        grossAmountCentimes: grossCentimes,
        status: 'accrued',
        createdAt: new Date().toISOString(),
      });
      getAtriumActions().recordMfgPieceRateEntry(pieceEntry);
    }

    return { log: scopedLog, pieceEntry };
  };

  // Persistent Andon & Shopfloor Alerts (mfg_alerts)
  const triggerAndonAlert = (input: {
    alertType: MfgAlertRecord['alertType'];
    severity: MfgAlertRecord['severity'];
    workstationId?: string;
    workstationName?: string;
    orderId?: string;
    orderNumber?: string;
    raisedByName: string;
    raisedByStaffId?: string;
    message: string;
  }) => {
    const alertNumber = formatMfgSequentialCode(
      'ANDN',
      latestRef.current.alerts.map((a) => a.alertNumber)
    );
    const alert = withBranch<MfgAlertRecord>({
      id: `andn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      accountId: currentAccountId || '',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      staffId: currentStaffId || '',
      alertNumber,
      alertType: input.alertType,
      severity: input.severity,
      workstationId: input.workstationId,
      workstationName: input.workstationName,
      orderId: input.orderId,
      orderNumber: input.orderNumber,
      raisedByStaffId: input.raisedByStaffId || currentStaffId,
      raisedByName: input.raisedByName,
      notifiedRoles: ['gerant', 'chef_atelier'],
      message: input.message,
      status: 'Open',
      createdAt: new Date().toISOString(),
    });
    setAlerts((prev) => [alert, ...prev]);

    addNotification({
      title: `${alert.alertNumber} — ${input.workstationName || input.orderNumber || 'Atelier'}`,
      message: `${input.message} (Gérant & Chef Atelier notifiés)`,
      type: input.severity === 'critical' ? 'error' : 'warning',
      category: 'alert',
      targetScreen: 'mfg_workstation',
    });

    const opId = generateIdempotencyKey('mfg');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'manufacturing_production',
      operationType: 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: alert.alertNumber,
      summary: pickLocalizedText(language, {
        fr: `Alerte Andon ${alert.alertNumber} déclenchée`,
        en: `Andon alert ${alert.alertNumber} triggered`,
        ar: `تم تفعيل تنبيه أندون ${alert.alertNumber}`,
      }),
      undo: () => {
        setAlerts((prev) => prev.filter((a) => a.id !== alert.id));
        trackMfgWrite('mfg_alerts', alert.id, alert.alertNumber, () =>
          syncCoordinator.softDeleteRow('mfg_alerts', alert.id, currentStaffId),
          { emitPillToast: true }
        );
      },
    });
    trackMfgWrite('mfg_alerts', alert.id, alert.alertNumber, () =>
      manufacturingService.triggerAndonAlert(alert),
      { opId, undoEntryId: undoEntry?.id }
    );
    return alert;
  };

  const resolveAndonAlert = (
    alertId: string,
    action: 'acknowledge' | 'resolve',
    actorName: string,
    resolutionNotes?: string
  ) => {
    const nowIso = new Date().toISOString();
    const nextStatus: MfgAlertRecord['status'] = action === 'acknowledge' ? 'Acknowledged' : 'Resolved';
    const targetAlert = latestRef.current.alerts.find((a) => a.id === alertId);
    setAlerts((prev) =>
      prev.map((a) =>
        a.id === alertId
          ? {
              ...a,
              status: nextStatus,
              acknowledgedBy: a.acknowledgedBy || actorName,
              acknowledgedAt: a.acknowledgedAt || nowIso,
              resolvedBy: nextStatus === 'Resolved' ? actorName : a.resolvedBy,
              resolvedAt: nextStatus === 'Resolved' ? nowIso : a.resolvedAt,
              resolutionNotes: resolutionNotes || a.resolutionNotes,
              updatedAt: nowIso,
            }
          : a
      )
    );
    trackMfgWrite('mfg_alerts', alertId, targetAlert?.alertNumber || alertId, () =>
      manufacturingService.resolveAndonAlert({ alertId, action, actorName, resolutionNotes }),
      { emitPillToast: true }
    );
  };

  // Finished Goods Stock Lots & QC Release
  const produceFinishedGoodsFromOrder = (params: {
    order: ManufacturingOrder;
    qtyProduced?: number;
    warehouseLocation?: string;
    qcInspectionId?: string;
    releaseImmediately?: boolean;
    releasedBy?: string;
  }) => {
    const { order, warehouseLocation = 'Magasin PF - Travée A', qcInspectionId, releaseImmediately, releasedBy } = params;
    const qty = Math.max(1, params.qtyProduced ?? order.actualQuantityProduced ?? order.targetQuantity ?? 1);
    const totalCostCentimes = dzdToCentimes(order.totalCostDzd || 0);
    const unitCmupCentimes = roundHalfAwayFromZero(totalCostCentimes / qty);
    const lotNumber = formatMfgSequentialCode(
      'PFG',
      latestRef.current.finishedGoods.map((f) => f.lotNumber)
    );
    const lot = withBranch<MfgFinishedGoodsLot>({
      id: `pfg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      accountId: currentAccountId || '',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      staffId: currentStaffId || '',
      lotNumber,
      sku: order.bomCode ? `FIN-${order.bomCode.replace('BOM-', '')}` : `FIN-${order.orderNumber}`,
      productName: order.productName,
      orderId: order.id,
      orderNumber: order.orderNumber,
      qcInspectionId,
      qtyProduced: qty,
      qtyReserved: 0,
      qtyDelivered: 0,
      unit: 'Unité',
      unitCmupCentimes,
      warehouseLocation,
      releaseStatus: releaseImmediately ? 'Released' : 'Quarantine',
      producedAt: new Date().toISOString(),
      releasedAt: releaseImmediately ? new Date().toISOString() : undefined,
      releasedBy: releaseImmediately ? releasedBy || 'Responsable CQ' : undefined,
      createdAt: new Date().toISOString(),
    });
    setFinishedGoods((prev) => [lot, ...prev]);
    trackMfgWrite('mfg_finished_goods', lot.id, lot.lotNumber, () =>
      manufacturingService.upsertFinishedGoodsLot(lot),
      { emitPillToast: true }
    );
    return lot;
  };

  const releaseFinishedGoodsLot = (params: {
    fgId: string;
    inspectorName: string;
    qcInspectionId?: string;
  }) => {
    const nowIso = new Date().toISOString();
    const existingLot = latestRef.current.finishedGoods.find((f) => f.id === params.fgId);
    const prevLot = existingLot ? cloneSnapshot(existingLot) : null;
    const nextLot = existingLot
      ? cloneSnapshot({
          ...existingLot,
          releaseStatus: 'Released' as const,
          qcInspectionId: params.qcInspectionId || existingLot.qcInspectionId,
          releasedBy: params.inspectorName,
          releasedAt: nowIso,
          updatedAt: nowIso,
        })
      : null;
    setFinishedGoods((prev) =>
      prev.map((lot) =>
        lot.id === params.fgId && nextLot ? nextLot : lot
      )
    );
    if (existingLot && existingLot.releaseStatus !== 'Released') {
      const linkedOrder = latestRef.current.orders.find((o) => o.id === existingLot.orderId);
      const lotCostDzd =
        linkedOrder?.totalCostDzd ||
        Math.round(Number(existingLot.qtyProduced || 1) * centimesToDzd(existingLot.unitCmupCentimes || 0));
      postManufacturingScfEntry({
        id: linkedOrder?.id || existingLot.id,
        orderNumber: linkedOrder?.orderNumber || existingLot.orderNumber || existingLot.lotNumber,
        productName: existingLot.productName,
        totalCostDzd: lotCostDzd,
        entryDate: nowIso.slice(0, 10),
        idempotencyKey: `mfg_fg_${existingLot.orderId || existingLot.id}`,
      });
    }
    const opId = generateIdempotencyKey('mfg');
    let undoEntryId: string | undefined;
    if (prevLot && nextLot) {
      const undoEntry = registerUndoEntry({
        opId,
        syncStatus: 'saving',
        vertical: 'manufacturing_production',
        operationType: 'status',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: prevLot.lotNumber,
        summary: pickLocalizedText(language, {
          fr: `Lot fini ${prevLot.lotNumber} libéré`,
          en: `Finished lot ${prevLot.lotNumber} released`,
          ar: `تم الإفراج عن الدفعة ${prevLot.lotNumber}`,
        }),
        undo: () => {
          const prevCopy = cloneSnapshot(prevLot);
          setFinishedGoods((prev) => prev.map((l) => (l.id === prevCopy.id ? prevCopy : l)));
          trackMfgWrite('mfg_finished_goods', prevCopy.id, prevCopy.lotNumber, () =>
            manufacturingService.upsertFinishedGoodsLot(prevCopy),
            { emitPillToast: true }
          );
        },
        redo: () => {
          const nextCopy = cloneSnapshot(nextLot);
          setFinishedGoods((prev) => prev.map((l) => (l.id === nextCopy.id ? nextCopy : l)));
          trackMfgWrite('mfg_finished_goods', nextCopy.id, nextCopy.lotNumber, () =>
            manufacturingService.releaseFinishedGoodsLot(params),
            { emitPillToast: true }
          );
        },
      });
      undoEntryId = undoEntry?.id;
    }
    trackMfgWrite('mfg_finished_goods', params.fgId, existingLot?.lotNumber || params.fgId, () =>
      manufacturingService.releaseFinishedGoodsLot(params),
      { opId, undoEntryId, emitPillToast: !prevLot }
    );
  };

  // Machine & Preventive Maintenance Management
  const upsertMachine = (machine: MfgMachineAsset) => {
    const existing = latestRef.current.machines.find((m) => m.id === machine.id);
    const prevSnap = existing ? cloneSnapshot(existing) : null;
    const scoped = withBranch(machine);
    const nextSnap = cloneSnapshot(scoped);
    setMachines((prev) => {
      const exists = prev.some((m) => m.id === scoped.id);
      return exists ? prev.map((m) => (m.id === scoped.id ? scoped : m)) : [scoped, ...prev];
    });
    const opId = generateIdempotencyKey('mfg');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'manufacturing_production',
      operationType: prevSnap ? 'edit' : 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: scoped.name,
      summary: pickLocalizedText(language, prevSnap ? {
        fr: `Machine ${scoped.code} modifiée`,
        en: `Workstation ${scoped.code} updated`,
        ar: `تم تعديل الآلة ${scoped.code}`,
      } : {
        fr: `Machine ${scoped.code} ajoutée`,
        en: `Workstation ${scoped.code} added`,
        ar: `تمت إضافة الآلة ${scoped.code}`,
      }),
      undo: () => {
        if (prevSnap) {
          const prevCopy = cloneSnapshot(prevSnap);
          setMachines((prev) => prev.map((m) => (m.id === prevCopy.id ? prevCopy : m)));
          trackMfgWrite('mfg_workstations', prevCopy.id, prevCopy.name, () =>
            manufacturingService.upsertMachine(prevCopy),
            { emitPillToast: true }
          );
        } else {
          setMachines((prev) => prev.filter((m) => m.id !== nextSnap.id));
          trackMfgWrite('mfg_workstations', nextSnap.id, nextSnap.name, () =>
            syncCoordinator.softDeleteRow('mfg_workstations', nextSnap.id, currentStaffId).then((r) => r.success),
            { emitPillToast: true }
          );
        }
      },
      redo: () => {
        const re = cloneSnapshot(nextSnap);
        setMachines((prev) =>
          prev.some((m) => m.id === re.id) ? prev.map((m) => (m.id === re.id ? re : m)) : [re, ...prev]
        );
        trackMfgWrite('mfg_workstations', re.id, re.name, () =>
          prevSnap
            ? manufacturingService.upsertMachine(re)
            : syncCoordinator
                .restoreRow('mfg_workstations', re.id, currentStaffId)
                .then(() => manufacturingService.upsertMachine(re)),
          { emitPillToast: true }
        );
      },
    });
    trackMfgWrite('mfg_workstations', scoped.id, scoped.name, () =>
      manufacturingService.upsertMachine(scoped),
      { opId, undoEntryId: undoEntry?.id }
    );
    return scoped;
  };

  const deleteMachine = (machineId: string) => {
    const idx = latestRef.current.machines.findIndex((m) => m.id === machineId);
    const existing = idx >= 0 ? cloneSnapshot(latestRef.current.machines[idx]) : null;
    setMachines((prev) => prev.filter((m) => m.id !== machineId));
    const opId = generateIdempotencyKey('mfg');
    let undoEntryId: string | undefined;
    if (existing) {
      const undoEntry = registerUndoEntry({
        opId,
        syncStatus: 'saving',
        vertical: 'manufacturing_production',
        operationType: 'delete',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: existing.name,
        summary: pickLocalizedText(language, {
          fr: `Machine ${existing.code} supprimée`,
          en: `Workstation ${existing.code} deleted`,
          ar: `تم حذف الآلة ${existing.code}`,
        }),
        undo: () => {
          restoreAt(setMachines, existing, idx);
          trackMfgWrite(
            'mfg_workstations',
            existing.id,
            existing.name,
            () =>
              syncCoordinator
                .restoreRow('mfg_workstations', existing.id, currentStaffId)
                .then(() => manufacturingService.upsertMachine(cloneSnapshot(existing))),
            { emitPillToast: true }
          );
        },
        redo: () => {
          setMachines((prev) => prev.filter((m) => m.id !== existing.id));
          trackMfgWrite(
            'mfg_workstations',
            existing.id,
            existing.name,
            () => syncCoordinator.softDeleteRow('mfg_workstations', existing.id, currentStaffId).then((r) => r.success),
            { emitPillToast: true }
          );
        },
      });
      undoEntryId = undoEntry?.id;
    }
    trackMfgWrite(
      'mfg_workstations',
      machineId,
      existing?.name || machineId,
      () => syncCoordinator.softDeleteRow('mfg_workstations', machineId, currentStaffId).then((r) => r.success),
      { opId, undoEntryId, emitPillToast: !existing }
    );
  };

  const scheduleMaintenanceTicket = (input: {
    machine: MfgMachineAsset;
    maintenanceType: MfgMachineMaintenanceLog['maintenanceType'];
    triggerReason: string;
    scheduledDate: string;
    technicianName?: string;
    costDzd?: number;
    checklistNotes?: string;
  }) => {
    const ticketNumber = formatMfgSequentialCode(
      'MNT',
      latestRef.current.maintenanceLogs.map((l) => l.ticketNumber)
    );
    const ticket = withBranch<MfgMachineMaintenanceLog>({
      id: `mnt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      accountId: currentAccountId || '',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      staffId: currentStaffId || '',
      ticketNumber,
      machineId: input.machine.id,
      machineName: input.machine.name,
      maintenanceType: input.maintenanceType,
      triggerReason: input.triggerReason,
      runtimeHoursAtService: input.machine.runningHours,
      cycleCountAtService: input.machine.cycleCount,
      scheduledDate: input.scheduledDate,
      technicianName: input.technicianName,
      costCentimes: dzdToCentimes(input.costDzd || 0),
      status: 'Scheduled',
      checklistNotes: input.checklistNotes,
      createdAt: new Date().toISOString(),
    });
    const snap = cloneSnapshot(ticket);
    setMaintenanceLogs((prev) => [ticket, ...prev]);
    const opId = generateIdempotencyKey('mfg');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'manufacturing_production',
      operationType: 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: ticket.ticketNumber,
      summary: pickLocalizedText(language, {
        fr: `Maintenance ${ticket.ticketNumber} planifiée`,
        en: `Maintenance ${ticket.ticketNumber} scheduled`,
        ar: `تمت جدولة الصيانة ${ticket.ticketNumber}`,
      }),
      undo: () => {
        setMaintenanceLogs((prev) => prev.filter((l) => l.id !== snap.id));
        trackMfgWrite('mfg_machine_maintenance', snap.id, snap.ticketNumber, () =>
          syncCoordinator.softDeleteRow('mfg_machine_maintenance', snap.id, currentStaffId).then((r) => r.success),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setMaintenanceLogs((prev) => (prev.some((l) => l.id === re.id) ? prev : [re, ...prev]));
        trackMfgWrite('mfg_machine_maintenance', re.id, re.ticketNumber, () =>
          syncCoordinator
            .restoreRow('mfg_machine_maintenance', re.id, currentStaffId)
            .then(() => manufacturingService.upsertMaintenanceLog(re)),
          { emitPillToast: true }
        );
      },
    });
    trackMfgWrite('mfg_machine_maintenance', ticket.id, ticket.ticketNumber, () =>
      manufacturingService.upsertMaintenanceLog(ticket),
      { opId, undoEntryId: undoEntry?.id }
    );
    return ticket;
  };

  const completeMaintenanceTicket = (params: {
    maintenanceId: string;
    technicianName: string;
    costCentimes?: number;
    notes?: string;
  }) => {
    const today = new Date().toISOString().split('T')[0];
    const ticket = latestRef.current.maintenanceLogs.find((l) => l.id === params.maintenanceId);
    const prevTicket = ticket ? cloneSnapshot(ticket) : null;
    const prevMachine = ticket
      ? cloneSnapshot(latestRef.current.machines.find((m) => m.id === ticket.machineId) || null)
      : null;
    const nextTicket = ticket
      ? cloneSnapshot({
          ...ticket,
          status: 'Completed' as const,
          completedDate: today,
          technicianName: params.technicianName || ticket.technicianName,
          costCentimes: params.costCentimes ?? ticket.costCentimes,
          checklistNotes: params.notes || ticket.checklistNotes,
          updatedAt: new Date().toISOString(),
        })
      : null;
    setMaintenanceLogs((prev) =>
      prev.map((l) => (l.id === params.maintenanceId && nextTicket ? nextTicket : l))
    );
    if (ticket) {
      setMachines((prev) =>
        prev.map((m) => {
          if (m.id !== ticket.machineId) return m;
          const nextDue = new Date();
          nextDue.setDate(nextDue.getDate() + Math.max(1, m.maintenanceIntervalDays || 90));
          return {
            ...m,
            lastMaintenanceDate: today,
            nextMaintenanceDueDate: nextDue.toISOString().split('T')[0],
            status: m.status === 'Maintenance' ? 'Idle' : m.status,
            updatedAt: new Date().toISOString(),
          };
        })
      );
    }
    const opId = generateIdempotencyKey('mfg');
    let undoEntryId: string | undefined;
    if (prevTicket && nextTicket) {
      const undoEntry = registerUndoEntry({
        opId,
        syncStatus: 'saving',
        vertical: 'manufacturing_production',
        operationType: 'status',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: prevTicket.ticketNumber,
        summary: pickLocalizedText(language, {
          fr: `Maintenance ${prevTicket.ticketNumber} clôturée`,
          en: `Maintenance ${prevTicket.ticketNumber} completed`,
          ar: `تم إنهاء الصيانة ${prevTicket.ticketNumber}`,
        }),
        undo: () => {
          const prevT = cloneSnapshot(prevTicket);
          setMaintenanceLogs((prev) => prev.map((l) => (l.id === prevT.id ? prevT : l)));
          trackMfgWrite('mfg_machine_maintenance', prevT.id, prevT.ticketNumber, () =>
            manufacturingService.upsertMaintenanceLog(prevT),
            { emitPillToast: true }
          );
          if (prevMachine) {
            const prevM = cloneSnapshot(prevMachine);
            setMachines((prev) => prev.map((m) => (m.id === prevM.id ? prevM : m)));
            trackMfgWrite('mfg_workstations', prevM.id, prevM.name, () =>
              manufacturingService.upsertMachine(prevM)
            );
          }
        },
        redo: () => {
          const nextT = cloneSnapshot(nextTicket);
          setMaintenanceLogs((prev) => prev.map((l) => (l.id === nextT.id ? nextT : l)));
          trackMfgWrite('mfg_machine_maintenance', nextT.id, nextT.ticketNumber, () =>
            manufacturingService.completeMachineMaintenance(params),
            { emitPillToast: true }
          );
        },
      });
      undoEntryId = undoEntry?.id;
    }
    trackMfgWrite('mfg_machine_maintenance', params.maintenanceId, ticket?.ticketNumber || params.maintenanceId, () =>
      manufacturingService.completeMachineMaintenance(params),
      { opId, undoEntryId, emitPillToast: !prevTicket }
    );
  };

  // Cutting Plans (Textile / Wood / Aluminum / Marble)
  const saveCuttingPlan = (planInput: Omit<MfgCuttingPlan, 'id' | 'planNumber' | 'accountId' | 'businessId' | 'branchId' | 'staffId' | 'createdAt'> & { id?: string; planNumber?: string }) => {
    const planNumber =
      planInput.planNumber ||
      formatMfgSequentialCode(
        'CUT',
        latestRef.current.cuttingPlans.map((p) => p.planNumber)
      );
    const plan = withBranch<MfgCuttingPlan>({
      id: planInput.id || `cut_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      accountId: currentAccountId || '',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      staffId: currentStaffId || '',
      planNumber,
      title: planInput.title,
      tradeCategory: planInput.tradeCategory,
      cuttingMode: planInput.cuttingMode,
      stockLengthMm: planInput.stockLengthMm,
      stockWidthMm: planInput.stockWidthMm,
      kerfMm: planInput.kerfMm,
      parts: planInput.parts,
      layoutResult: planInput.layoutResult,
      stockUnitsRequired: planInput.stockUnitsRequired,
      wastePercent: planInput.wastePercent,
      reusableOffcuts: planInput.reusableOffcuts,
      linkedQuoteId: planInput.linkedQuoteId,
      unitPriceCentimes: planInput.unitPriceCentimes,
      createdAt: new Date().toISOString(),
    });
    const prevPlan = planInput.id
      ? cloneSnapshot(latestRef.current.cuttingPlans.find((p) => p.id === planInput.id) || null)
      : null;
    const nextPlan = cloneSnapshot(plan);
    setCuttingPlans((prev) => {
      const exists = prev.some((p) => p.id === plan.id);
      return exists ? prev.map((p) => (p.id === plan.id ? plan : p)) : [plan, ...prev];
    });
    const opId = generateIdempotencyKey('mfg');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'manufacturing_production',
      operationType: prevPlan ? 'edit' : 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: plan.planNumber,
      summary: pickLocalizedText(language, prevPlan ? {
        fr: `Plan de coupe ${plan.planNumber} modifié`,
        en: `Cutting plan ${plan.planNumber} updated`,
        ar: `تم تعديل مخطط القص ${plan.planNumber}`,
      } : {
        fr: `Plan de coupe ${plan.planNumber} enregistré`,
        en: `Cutting plan ${plan.planNumber} saved`,
        ar: `تم حفظ مخطط القص ${plan.planNumber}`,
      }),
      undo: () => {
        if (prevPlan) {
          const prevCopy = cloneSnapshot(prevPlan);
          setCuttingPlans((prev) => prev.map((p) => (p.id === prevCopy.id ? prevCopy : p)));
          trackMfgWrite('mfg_cutting_plans', prevCopy.id, prevCopy.planNumber, () =>
            manufacturingService.upsertCuttingPlan(prevCopy),
            { emitPillToast: true }
          );
        } else {
          setCuttingPlans((prev) => prev.filter((p) => p.id !== nextPlan.id));
          trackMfgWrite('mfg_cutting_plans', nextPlan.id, nextPlan.planNumber, () =>
            syncCoordinator.softDeleteRow('mfg_cutting_plans', nextPlan.id, currentStaffId).then((r) => r.success),
            { emitPillToast: true }
          );
        }
      },
      redo: () => {
        const re = cloneSnapshot(nextPlan);
        setCuttingPlans((prev) =>
          prev.some((p) => p.id === re.id) ? prev.map((p) => (p.id === re.id ? re : p)) : [re, ...prev]
        );
        trackMfgWrite('mfg_cutting_plans', re.id, re.planNumber, () =>
          prevPlan
            ? manufacturingService.upsertCuttingPlan(re)
            : syncCoordinator
                .restoreRow('mfg_cutting_plans', re.id, currentStaffId)
                .then(() => manufacturingService.upsertCuttingPlan(re)),
          { emitPillToast: true }
        );
      },
    });
    trackMfgWrite('mfg_cutting_plans', plan.id, plan.planNumber, () =>
      manufacturingService.upsertCuttingPlan(plan),
      { opId, undoEntryId: undoEntry?.id }
    );
    return plan;
  };

  const resetManufacturingDemoData = () => {
    const snap = cloneSnapshot(latestRef.current);
    setBoms((prev) => prev.filter((b) => !belongsToActiveBranch(b)));
    setOrders((prev) => prev.filter((o) => !belongsToActiveBranch(o)));
    setMaterials((prev) => prev.filter((m) => !belongsToActiveBranch(m)));
    setVouchers((prev) => prev.filter((v) => !belongsToActiveBranch(v)));
    setQcRecords((prev) => prev.filter((q) => !belongsToActiveBranch(q)));
    setNcrRecords((prev) => prev.filter((n) => !belongsToActiveBranch(n)));
    setAlerts((prev) => prev.filter((a) => !belongsToActiveBranch(a)));
    setFinishedGoods((prev) => prev.filter((f) => !belongsToActiveBranch(f)));
    setMachines((prev) => prev.filter((m) => !belongsToActiveBranch(m)));
    setMaintenanceLogs((prev) => prev.filter((l) => !belongsToActiveBranch(l)));
    setSessionLogs((prev) => prev.filter((s) => !belongsToActiveBranch(s)));
    setCuttingPlans((prev) => prev.filter((p) => !belongsToActiveBranch(p)));

    registerUndoEntry({
      vertical: 'manufacturing_production',
      operationType: 'bulk',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      summary: pickLocalizedText(language, {
        fr: 'Données usine réinitialisées',
        en: 'Manufacturing data reset',
        ar: 'تمت إعادة ضبط بيانات التصنيع',
      }),
      undo: () => {
        const s = cloneSnapshot(snap);
        setBoms(s.boms);
        setOrders(s.orders);
        setMaterials(s.materials);
        setVouchers(s.vouchers);
        setQcRecords(s.qcRecords);
        setNcrRecords(s.ncrRecords);
        setAlerts(s.alerts);
        setFinishedGoods(s.finishedGoods);
        setMachines(s.machines);
        setMaintenanceLogs(s.maintenanceLogs);
        setSessionLogs(s.sessionLogs);
        setCuttingPlans(s.cuttingPlans);
      },
    });
  };

  const scopedBoms = useMemo(() => boms.filter(belongsToActiveBranch), [boms, belongsToActiveBranch]);
  const scopedOrders = useMemo(() => orders.filter(belongsToActiveBranch), [orders, belongsToActiveBranch]);
  const scopedMaterials = useMemo(() => materials.filter(belongsToActiveBranch), [materials, belongsToActiveBranch]);
  const scopedVouchers = useMemo(() => vouchers.filter(belongsToActiveBranch), [vouchers, belongsToActiveBranch]);
  const scopedQcRecords = useMemo(() => qcRecords.filter(belongsToActiveBranch), [qcRecords, belongsToActiveBranch]);
  const scopedNcrRecords = useMemo(() => ncrRecords.filter(belongsToActiveBranch), [ncrRecords, belongsToActiveBranch]);
  const scopedAlerts = useMemo(() => alerts.filter(belongsToActiveBranch), [alerts, belongsToActiveBranch]);
  const scopedFinishedGoods = useMemo(() => finishedGoods.filter(belongsToActiveBranch), [finishedGoods, belongsToActiveBranch]);
  const scopedMachines = useMemo(() => machines.filter(belongsToActiveBranch), [machines, belongsToActiveBranch]);
  const scopedMaintenanceLogs = useMemo(() => maintenanceLogs.filter(belongsToActiveBranch), [maintenanceLogs, belongsToActiveBranch]);
  const scopedSessionLogs = useMemo(() => sessionLogs.filter(belongsToActiveBranch), [sessionLogs, belongsToActiveBranch]);
  const scopedCuttingPlans = useMemo(() => cuttingPlans.filter(belongsToActiveBranch), [cuttingPlans, belongsToActiveBranch]);

  return guardCategoryHookApi({
    category: 'manufacturing_production',
    getPermissionState: () => buildPermissionStateFromAppState(getGlobalState()),
    onBlocked: () => {
      const st = getGlobalState();
      const msg = getAuditorBlockedMessage(st.language);
      showToast({ type: 'error', title: msg.title, message: msg.message, category: 'manufacturing_production' });
    },
    api: {
      boms: scopedBoms,
      orders: scopedOrders,
      materials: scopedMaterials,
      vouchers: scopedVouchers,
      qcRecords: scopedQcRecords,
      ncrRecords: scopedNcrRecords,
      alerts: scopedAlerts,
      finishedGoods: scopedFinishedGoods,
      machines: scopedMachines,
      maintenanceLogs: scopedMaintenanceLogs,
      sessionLogs: scopedSessionLogs,
      cuttingPlans: scopedCuttingPlans,
      addOrder,
      updateOrder,
      deleteOrder,
      updateOrderStatus,
      addBom,
      updateBom,
      forkBom,
      deleteBom,
      addMaterial,
      updateMaterial,
      deleteMaterial,
      addVoucher,
      addQcRecord,
      updateQcRecord,
      deleteQcRecord,
      recordScrapWithNcr,
      logWorkstationSession,
      triggerAndonAlert,
      resolveAndonAlert,
      produceFinishedGoodsFromOrder,
      releaseFinishedGoodsLot,
      upsertMachine,
      deleteMachine,
      scheduleMaintenanceTicket,
      completeMaintenanceTicket,
      saveCuttingPlan,
      resetManufacturingDemoData,
    },
  });
};
