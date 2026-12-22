import { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import {
  ContractorProject,
  ContractorBoqItem,
  ContractorDailyLog,
  ContractorDgp,
  ContractorServiceOrder,
  ConcretePourRecord,
  SubcontractorAgreement,
  EquipmentLogRecord,
  ContractorAvenant,
  ContractorTender,
  BankGuaranteeRecord,
  SiteMaterialStockRecord,
  MaterialRequisitionRecord,
  SubcontractorStatementRecord,
  DailyWorkerPayrollRecord,
  SitePlanningTask,
  SafetyIncidentRecord,
  CacobatphDossierRecord,
  CaisseExpenseRecord,
  ContractorQuickQuote,
} from '../../../types/index';
import { atriumActions, getGlobalState, selectCurrentBusinessConfigFromState, useAtriumSelector } from '../../../services/store';
import { buildPermissionStateFromAppState, getAuditorBlockedMessage, guardCategoryHookApi } from '../../../utils/auditorGuard';
import { dzdToCentimes } from '../../../utils/money';
import { emitGuideAction } from '../../../guide/guideStore';
import type { Dispatch, SetStateAction } from 'react';
import {
  cloneSnapshot,
  pickLocalizedText,
  registerUndoEntry,
} from '../../../services/undoEngine';
import { isSupabaseConfigured, contractorService, realtimeService, syncCoordinator, subscribeConcurrencyResolutions, runWithConcurrency } from '../../../lib/supabase';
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

export const INITIAL_CONTRACTOR_PROJECTS: ContractorProject[] = [];
export const INITIAL_CONTRACTOR_BOQ_ITEMS: ContractorBoqItem[] = [];
export const INITIAL_CONTRACTOR_DAILY_LOGS: ContractorDailyLog[] = [];
export const INITIAL_CONTRACTOR_DGPS: ContractorDgp[] = [];
export const INITIAL_SERVICE_ORDERS: ContractorServiceOrder[] = [];
export const INITIAL_CONCRETE_POURS: ConcretePourRecord[] = [];
export const INITIAL_SUBCONTRACTORS: SubcontractorAgreement[] = [];
export const INITIAL_EQUIPMENT_LOGS: EquipmentLogRecord[] = [];
export const INITIAL_AVENANTS: ContractorAvenant[] = [];
export const INITIAL_TENDERS: ContractorTender[] = [];
export const INITIAL_BANK_GUARANTEES: BankGuaranteeRecord[] = [];
export const INITIAL_SITE_MATERIALS: SiteMaterialStockRecord[] = [];
export const INITIAL_MATERIAL_REQUISITIONS: MaterialRequisitionRecord[] = [];
export const INITIAL_SUBCONTRACTOR_STATEMENTS: SubcontractorStatementRecord[] = [];
export const INITIAL_DAILY_WORKER_PAYROLLS: DailyWorkerPayrollRecord[] = [];
export const INITIAL_PLANNING_TASKS: SitePlanningTask[] = [];
export const INITIAL_SAFETY_INCIDENTS: SafetyIncidentRecord[] = [];
export const INITIAL_CACOBATPH_DOSSIERS: CacobatphDossierRecord[] = [];
export const INITIAL_QUICK_QUOTES: ContractorQuickQuote[] = [];

registerUnifiedCategoryHydrator('construction_contractor', ({ branchId, updatedAfter, onlyTables }) => {
  const tier1Tasks: Array<() => Promise<void>> = [];
  const tier2Tasks: Array<() => Promise<void>> = [];
  const should = (tbl: string) => !onlyTables || onlyTables.has(tbl);

  if (should('btp_projects')) {
    tier1Tasks.push(async () => {
      const rows = await contractorService.fetchProjects(branchId, updatedAfter);
      if (Array.isArray(rows) && rows.length > 0) {
        const next = hydrateUnifiedSliceFromRemote(branchId, 'btp_projects', rows as ContractorProject[], {
          legacyLocalStorageKey: 'atrium_contractor_projects',
        });
        atriumActions.syncGroupBEntities({ contractorProjects: next }, branchId);
      }
    });
  }
  if (should('btp_boq_items')) {
    tier1Tasks.push(async () => {
      const rows = await contractorService.fetchBoqItems(branchId, updatedAfter);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'btp_boq_items', rows as ContractorBoqItem[], {
          legacyLocalStorageKey: 'atrium_contractor_boq',
        });
      }
    });
  }
  if (should('btp_daily_logs')) {
    tier1Tasks.push(
      async () => {
        const rows = await contractorService.fetchDailyLogs(branchId, updatedAfter);
        if (Array.isArray(rows) && rows.length > 0) {
          hydrateUnifiedSliceFromRemote(branchId, 'btp_daily_logs', rows as ContractorDailyLog[], {
            legacyLocalStorageKey: 'atrium_contractor_logs',
          });
        }
      },
      async () => {
        const rows = await contractorService.fetchServiceOrders(branchId, updatedAfter);
        if (Array.isArray(rows) && rows.length > 0) {
          hydrateUnifiedSliceFromRemote(branchId, 'btp_service_orders', rows as ContractorServiceOrder[], {
            legacyLocalStorageKey: 'atrium_contractor_os',
          });
        }
      }
    );
  }
  if (should('btp_decomptes')) {
    tier1Tasks.push(async () => {
      const rows = await contractorService.fetchDgps(branchId, updatedAfter);
      if (Array.isArray(rows) && rows.length > 0) {
        const next = hydrateUnifiedSliceFromRemote(branchId, 'btp_dgps', rows as ContractorDgp[], {
          legacyLocalStorageKey: 'atrium_contractor_dgps',
        });
        atriumActions.syncGroupBEntities({ contractorDgps: next }, branchId);
      }
    });
  }
  if (should('btp_concrete_pours') && !isPhase2_5TableQuarantined('btp_concrete_pours')) {
    tier2Tasks.push(async () => {
      const rows = await contractorService.fetchConcretePours(branchId, updatedAfter);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'btp_concrete_pours', rows as ConcretePourRecord[], {
          legacyLocalStorageKey: 'atrium_contractor_concrete',
        });
      }
    });
  }
  if (should('btp_subcontractors')) {
    tier2Tasks.push(async () => {
      const rows = await contractorService.fetchSubcontractors(branchId, updatedAfter);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'btp_subcontractors', rows as SubcontractorAgreement[], {
          legacyLocalStorageKey: 'atrium_contractor_subcontractors',
        });
      }
    });
  }
  if (should('btp_equipment')) {
    tier2Tasks.push(async () => {
      const rows = await contractorService.fetchEquipmentLogs(branchId, updatedAfter);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'btp_equipment', rows as EquipmentLogRecord[], {
          legacyLocalStorageKey: 'atrium_contractor_equipment',
        });
      }
    });
  }
  if (should('btp_avenants') && !isPhase2_5TableQuarantined('btp_avenants')) {
    tier2Tasks.push(async () => {
      const rows = await contractorService.fetchAvenants(branchId, updatedAfter);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'btp_avenants', rows as ContractorAvenant[], {
          legacyLocalStorageKey: 'atrium_contractor_avenants_v2',
        });
      }
    });
  }
  if (should('btp_tenders') && !isPhase2_5TableQuarantined('btp_tenders')) {
    tier2Tasks.push(async () => {
      const rows = await contractorService.fetchTenders(branchId, updatedAfter);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'btp_tenders', rows as ContractorTender[], {
          legacyLocalStorageKey: 'atrium_contractor_tenders_v2',
        });
      }
    });
  }
  if (should('btp_bank_guarantees') && !isPhase2_5TableQuarantined('btp_bank_guarantees')) {
    tier2Tasks.push(async () => {
      const rows = await contractorService.fetchBankGuarantees(branchId, updatedAfter);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'btp_bank_guarantees', rows as BankGuaranteeRecord[], {
          legacyLocalStorageKey: 'atrium_contractor_guarantees_v2',
        });
      }
    });
  }
  if (should('btp_materials') && !isPhase2_5TableQuarantined('btp_materials')) {
    tier2Tasks.push(async () => {
      const rows = await contractorService.fetchSiteMaterials(branchId, updatedAfter);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'btp_materials', rows as SiteMaterialStockRecord[], {
          legacyLocalStorageKey: 'atrium_contractor_materials_v2',
        });
      }
      const caisseRows = await contractorService.fetchCaisseExpenses(branchId, updatedAfter);
      if (Array.isArray(caisseRows) && caisseRows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'btp_caisse_expenses', caisseRows as CaisseExpenseRecord[]);
      }
    });
  }
  if (should('btp_material_requisitions') && !isPhase2_5TableQuarantined('btp_material_requisitions')) {
    tier2Tasks.push(async () => {
      const rows = await contractorService.fetchMaterialRequisitions(branchId, updatedAfter);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'btp_material_requisitions', rows as MaterialRequisitionRecord[], {
          legacyLocalStorageKey: 'atrium_contractor_requisitions_v2',
        });
      }
    });
  }
  if (should('btp_subcontract_claims') && !isPhase2_5TableQuarantined('btp_subcontract_claims')) {
    tier2Tasks.push(async () => {
      const rows = await contractorService.fetchSubcontractorStatements(branchId, updatedAfter);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'btp_subcontract_claims', rows as SubcontractorStatementRecord[], {
          legacyLocalStorageKey: 'atrium_contractor_sub_statements_v2',
        });
      }
    });
  }
  if (should('btp_daily_worker_payrolls') && !isPhase2_5TableQuarantined('btp_daily_worker_payrolls')) {
    tier2Tasks.push(async () => {
      const rows = await contractorService.fetchDailyWorkerPayrolls(branchId, updatedAfter);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'btp_daily_worker_payrolls', rows as DailyWorkerPayrollRecord[], {
          legacyLocalStorageKey: 'atrium_contractor_worker_payroll_v2',
        });
      }
    });
  }
  if (should('btp_planning_tasks') && !isPhase2_5TableQuarantined('btp_planning_tasks')) {
    tier2Tasks.push(async () => {
      const rows = await contractorService.fetchPlanningTasks(branchId, updatedAfter);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'btp_planning_tasks', rows as SitePlanningTask[], {
          legacyLocalStorageKey: 'atrium_contractor_planning_v2',
        });
      }
    });
  }
  if (should('btp_safety_incidents') && !isPhase2_5TableQuarantined('btp_safety_incidents')) {
    tier2Tasks.push(async () => {
      const rows = await contractorService.fetchSafetyIncidents(branchId, updatedAfter);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'btp_safety_incidents', rows as SafetyIncidentRecord[], {
          legacyLocalStorageKey: 'atrium_contractor_incidents_v2',
        });
      }
    });
  }
  if (should('btp_cacobatph_dossiers') && !isPhase2_5TableQuarantined('btp_cacobatph_dossiers')) {
    tier2Tasks.push(async () => {
      const rows = await contractorService.fetchCacobatphDossiers(branchId, updatedAfter);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'btp_cacobatph_dossiers', rows as CacobatphDossierRecord[], {
          legacyLocalStorageKey: 'atrium_contractor_cacobatph_v2',
        });
      }
    });
  }
  if (should('btp_quick_quotes') && !isPhase2_5TableQuarantined('btp_quick_quotes')) {
    tier2Tasks.push(async () => {
      const rows = await contractorService.fetchQuickQuotes(branchId, updatedAfter);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'btp_quick_quotes', rows as ContractorQuickQuote[], {
          legacyLocalStorageKey: 'atrium_contractor_quick_quotes_v2',
        });
      }
    });
  }

  return { tier1Tasks, tier2Tasks };
});

export const useContractorData = () => {
  const currentBranchId = useAtriumSelector((s) => s.currentBranchId);
  const currentBusinessId = useAtriumSelector((s) => s.currentBusinessId);
  const currentAccountId = useAtriumSelector((s) => s.account.id);
  const currentStaffId = useAtriumSelector((s) => s.currentUser.id);
  const language = useAtriumSelector((s) => s.language);
  const activeBranchId = currentBranchId || 'branch_contractor_main';
  const activeBusinessId = currentBusinessId || 'biz_contractor';
  const belongsToActiveBranch = useCallback(
    (item: { branchId?: string; facilityId?: string }) =>
      (item.branchId || item.facilityId || 'branch_contractor_main') === activeBranchId,
    [activeBranchId]
  );
  const withBranch = <T extends object>(item: T): T =>
    ({
      ...item,
      accountId:
        (item as { accountId?: string }).accountId ||
        currentAccountId ||
        '',
      businessId: (item as { businessId?: string }).businessId || currentBusinessId || 'biz_contractor',
      branchId: (item as { branchId?: string }).branchId || activeBranchId,
      staffId: (item as { staffId?: string }).staffId || currentStaffId || '',
    }) as T;

  const [projects, setProjects] = useUnifiedBranchSlice<ContractorProject[]>(
    'btp_projects',
    activeBranchId,
    () => (isDemoModeEnabled() ? INITIAL_CONTRACTOR_PROJECTS : []),
    'atrium_contractor_projects'
  );
  const [boqItems, setBoqItems] = useUnifiedBranchSlice<ContractorBoqItem[]>(
    'btp_boq_items',
    activeBranchId,
    () => (isDemoModeEnabled() ? INITIAL_CONTRACTOR_BOQ_ITEMS : []),
    'atrium_contractor_boq'
  );
  const [dailyLogs, setDailyLogs] = useUnifiedBranchSlice<ContractorDailyLog[]>(
    'btp_daily_logs',
    activeBranchId,
    () => (isDemoModeEnabled() ? INITIAL_CONTRACTOR_DAILY_LOGS : []),
    'atrium_contractor_logs'
  );
  const [dgps, setDgps] = useUnifiedBranchSlice<ContractorDgp[]>(
    'btp_dgps',
    activeBranchId,
    () => (isDemoModeEnabled() ? INITIAL_CONTRACTOR_DGPS : []),
    'atrium_contractor_dgps'
  );
  const [serviceOrders, setServiceOrders] = useUnifiedBranchSlice<ContractorServiceOrder[]>(
    'btp_service_orders',
    activeBranchId,
    () => (isDemoModeEnabled() ? INITIAL_SERVICE_ORDERS : []),
    'atrium_contractor_os'
  );
  const [concretePours, setConcretePours] = useUnifiedBranchSlice<ConcretePourRecord[]>(
    'btp_concrete_pours',
    activeBranchId,
    () => (isDemoModeEnabled() ? INITIAL_CONCRETE_POURS : []),
    'atrium_contractor_concrete'
  );
  const [subcontractors, setSubcontractors] = useUnifiedBranchSlice<SubcontractorAgreement[]>(
    'btp_subcontractors',
    activeBranchId,
    () => (isDemoModeEnabled() ? INITIAL_SUBCONTRACTORS : []),
    'atrium_contractor_subcontractors'
  );
  const [equipmentLogs, setEquipmentLogs] = useUnifiedBranchSlice<EquipmentLogRecord[]>(
    'btp_equipment',
    activeBranchId,
    () => (isDemoModeEnabled() ? INITIAL_EQUIPMENT_LOGS : []),
    'atrium_contractor_equipment'
  );
  const [avenants, setAvenants] = useUnifiedBranchSlice<ContractorAvenant[]>(
    'btp_avenants',
    activeBranchId,
    () => (isDemoModeEnabled() ? INITIAL_AVENANTS : []),
    'atrium_contractor_avenants_v2'
  );
  const [tenders, setTenders] = useUnifiedBranchSlice<ContractorTender[]>(
    'btp_tenders',
    activeBranchId,
    () => (isDemoModeEnabled() ? INITIAL_TENDERS : []),
    'atrium_contractor_tenders_v2'
  );
  const [bankGuarantees, setBankGuarantees] = useUnifiedBranchSlice<BankGuaranteeRecord[]>(
    'btp_bank_guarantees',
    activeBranchId,
    () => (isDemoModeEnabled() ? INITIAL_BANK_GUARANTEES : []),
    'atrium_contractor_guarantees_v2'
  );
  const [siteMaterials, setSiteMaterials] = useUnifiedBranchSlice<SiteMaterialStockRecord[]>(
    'btp_materials',
    activeBranchId,
    () => (isDemoModeEnabled() ? INITIAL_SITE_MATERIALS : []),
    'atrium_contractor_materials_v2'
  );
  const [caisseExpenses] = useUnifiedBranchSlice<CaisseExpenseRecord[]>(
    'btp_caisse_expenses',
    activeBranchId,
    () => []
  );
  const [materialRequisitions, setMaterialRequisitions] = useUnifiedBranchSlice<MaterialRequisitionRecord[]>(
    'btp_material_requisitions',
    activeBranchId,
    () => (isDemoModeEnabled() ? INITIAL_MATERIAL_REQUISITIONS : []),
    'atrium_contractor_requisitions_v2'
  );
  const [subStatements, setSubStatements] = useUnifiedBranchSlice<SubcontractorStatementRecord[]>(
    'btp_subcontract_claims',
    activeBranchId,
    () => (isDemoModeEnabled() ? INITIAL_SUBCONTRACTOR_STATEMENTS : []),
    'atrium_contractor_sub_statements_v2'
  );
  const [dailyWorkerPayrolls, setDailyWorkerPayrolls] = useUnifiedBranchSlice<DailyWorkerPayrollRecord[]>(
    'btp_daily_worker_payrolls',
    activeBranchId,
    () => (isDemoModeEnabled() ? INITIAL_DAILY_WORKER_PAYROLLS : []),
    'atrium_contractor_worker_payroll_v2'
  );
  const [planningTasks, setPlanningTasks] = useUnifiedBranchSlice<SitePlanningTask[]>(
    'btp_planning_tasks',
    activeBranchId,
    () => (isDemoModeEnabled() ? INITIAL_PLANNING_TASKS : []),
    'atrium_contractor_planning_v2'
  );
  const [safetyIncidents, setSafetyIncidents] = useUnifiedBranchSlice<SafetyIncidentRecord[]>(
    'btp_safety_incidents',
    activeBranchId,
    () => (isDemoModeEnabled() ? INITIAL_SAFETY_INCIDENTS : []),
    'atrium_contractor_incidents_v2'
  );
  const [cacobatphDossiers, setCacobatphDossiers] = useUnifiedBranchSlice<CacobatphDossierRecord[]>(
    'btp_cacobatph_dossiers',
    activeBranchId,
    () => (isDemoModeEnabled() ? INITIAL_CACOBATPH_DOSSIERS : []),
    'atrium_contractor_cacobatph_v2'
  );
  const [quickQuotes, setQuickQuotes] = useUnifiedBranchSlice<ContractorQuickQuote[]>(
    'btp_quick_quotes',
    activeBranchId,
    () => (isDemoModeEnabled() ? INITIAL_QUICK_QUOTES : []),
    'atrium_contractor_quick_quotes_v2'
  );

  const [selectedProjectId, setSelectedProjectId] = useState<string>('');

  const trackContractorWrite = useCallback(
    <TResult,>(
      table: string,
      recordId: string,
      entityLabel: string,
      write: () => Promise<TResult>,
      opts?: { opId?: string; undoEntryId?: string; emitPillToast?: boolean; pillTitle?: string }
    ) =>
      runTrackedSyncWrite<TResult>({
        branchId: activeBranchId,
        category: 'construction_contractor',
        vertical: 'construction_contractor',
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
    atriumActions.syncGroupBEntities(
      { contractorProjects: projects, contractorDgps: dgps },
      activeBranchId
    );
  }, [projects, dgps, activeBranchId]);

  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    void atriumActions.ensureCategoryHydrated(activeBranchId, 'construction_contractor');
  }, [activeBranchId]);

  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    let cancelled = false;
    const watchedTables = [
      'btp_projects',
      'btp_boq_items',
      'btp_daily_logs',
      'btp_decomptes',
      'btp_subcontractors',
      'btp_equipment',
      'btp_avenants',
      'btp_tenders',
      'btp_bank_guarantees',
      'btp_materials',
      'btp_material_requisitions',
      'btp_subcontract_claims',
      'btp_daily_worker_payrolls',
      'btp_planning_tasks',
      'btp_safety_incidents',
      'btp_cacobatph_dossiers',
      'btp_concrete_pours',
      'btp_quick_quotes',
    ].filter((tbl) => !isPhase2_5TableQuarantined(tbl));

    return realtimeService.subscribeTableChanges(watchedTables, (changedTables, deletedIdsByTable) => {
      const prune = (table: string, sliceKey: string) => {
        const ids = deletedIdsByTable[table];
        if (!ids || ids.length === 0) return;
        pruneUnifiedBranchSlice(activeBranchId, sliceKey, ids);
      };

      prune('btp_projects', 'btp_projects');
      prune('btp_boq_items', 'btp_boq_items');
      prune('btp_daily_logs', 'btp_daily_logs');
      prune('btp_daily_logs', 'btp_service_orders');
      prune('btp_concrete_pours', 'btp_concrete_pours');
      prune('btp_decomptes', 'btp_dgps');
      prune('btp_subcontractors', 'btp_subcontractors');
      prune('btp_equipment', 'btp_equipment');
      prune('btp_avenants', 'btp_avenants');
      prune('btp_tenders', 'btp_tenders');
      prune('btp_bank_guarantees', 'btp_bank_guarantees');
      prune('btp_materials', 'btp_materials');
      prune('btp_material_requisitions', 'btp_material_requisitions');
      prune('btp_subcontract_claims', 'btp_subcontract_claims');
      prune('btp_daily_worker_payrolls', 'btp_daily_worker_payrolls');
      prune('btp_planning_tasks', 'btp_planning_tasks');
      prune('btp_safety_incidents', 'btp_safety_incidents');
      prune('btp_cacobatph_dossiers', 'btp_cacobatph_dossiers');
      prune('btp_quick_quotes', 'btp_quick_quotes');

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

      queueRefresh('btp_projects', 'btp_projects', contractorService.fetchProjects);
      queueRefresh('btp_boq_items', 'btp_boq_items', contractorService.fetchBoqItems);
      queueRefresh('btp_daily_logs', 'btp_daily_logs', contractorService.fetchDailyLogs);
      queueRefresh('btp_daily_logs', 'btp_service_orders', contractorService.fetchServiceOrders);
      queueRefresh('btp_concrete_pours', 'btp_concrete_pours', contractorService.fetchConcretePours);
      queueRefresh('btp_decomptes', 'btp_dgps', contractorService.fetchDgps);
      queueRefresh('btp_subcontractors', 'btp_subcontractors', contractorService.fetchSubcontractors);
      queueRefresh('btp_equipment', 'btp_equipment', contractorService.fetchEquipmentLogs);
      queueRefresh('btp_avenants', 'btp_avenants', contractorService.fetchAvenants);
      queueRefresh('btp_tenders', 'btp_tenders', contractorService.fetchTenders);
      queueRefresh('btp_bank_guarantees', 'btp_bank_guarantees', contractorService.fetchBankGuarantees);
      queueRefresh('btp_materials', 'btp_materials', contractorService.fetchSiteMaterials);
      queueRefresh('btp_materials', 'btp_caisse_expenses', contractorService.fetchCaisseExpenses);
      queueRefresh('btp_material_requisitions', 'btp_material_requisitions', contractorService.fetchMaterialRequisitions);
      queueRefresh('btp_subcontract_claims', 'btp_subcontract_claims', contractorService.fetchSubcontractorStatements);
      queueRefresh('btp_daily_worker_payrolls', 'btp_daily_worker_payrolls', contractorService.fetchDailyWorkerPayrolls);
      queueRefresh('btp_planning_tasks', 'btp_planning_tasks', contractorService.fetchPlanningTasks);
      queueRefresh('btp_safety_incidents', 'btp_safety_incidents', contractorService.fetchSafetyIncidents);
      queueRefresh('btp_cacobatph_dossiers', 'btp_cacobatph_dossiers', contractorService.fetchCacobatphDossiers);
      queueRefresh('btp_quick_quotes', 'btp_quick_quotes', contractorService.fetchQuickQuotes);

      if (tasks.length > 0) {
        void syncCoordinator.runSingleFlight(
          `contractor:rt:${activeBranchId}:${[...changedSet].sort().join(',')}`,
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

      refreshOn('btp_projects', 'btp_projects', contractorService.fetchProjects);
      refreshOn('btp_boq_items', 'btp_boq_items', contractorService.fetchBoqItems);
      refreshOn('btp_daily_logs', 'btp_daily_logs', contractorService.fetchDailyLogs);
      refreshOn('btp_daily_logs', 'btp_service_orders', contractorService.fetchServiceOrders);
      refreshOn('btp_concrete_pours', 'btp_concrete_pours', contractorService.fetchConcretePours);
      refreshOn('btp_decomptes', 'btp_dgps', contractorService.fetchDgps);
      refreshOn('btp_subcontractors', 'btp_subcontractors', contractorService.fetchSubcontractors);
      refreshOn('btp_equipment', 'btp_equipment', contractorService.fetchEquipmentLogs);
      refreshOn('btp_avenants', 'btp_avenants', contractorService.fetchAvenants);

      if (tasks.length > 0) {
        void syncCoordinator.runSingleFlight(
          `contractor:res:${activeBranchId}:${evt.table}`,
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
    projects,
    boqItems,
    dailyLogs,
    dgps,
    serviceOrders,
    concretePours,
    subcontractors,
    equipmentLogs,
    avenants,
    tenders,
    bankGuarantees,
    siteMaterials,
    materialRequisitions,
    subStatements,
    dailyWorkerPayrolls,
    planningTasks,
    safetyIncidents,
    cacobatphDossiers,
    quickQuotes,
  });
  latestRef.current = {
    projects,
    boqItems,
    dailyLogs,
    dgps,
    serviceOrders,
    concretePours,
    subcontractors,
    equipmentLogs,
    avenants,
    tenders,
    bankGuarantees,
    siteMaterials,
    materialRequisitions,
    subStatements,
    dailyWorkerPayrolls,
    planningTasks,
    safetyIncidents,
    cacobatphDossiers,
    quickQuotes,
  };

  const restoreAt = <T extends { id: string }>(
    setter: Dispatch<SetStateAction<T[]>>,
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

  const addProject = (project: ContractorProject) => {
    const scoped = withBranch(project);
    const snap = cloneSnapshot(scoped);
    setProjects((prev) => [scoped, ...prev]);
    emitGuideAction('btp_create_project');

    const opId = generateIdempotencyKey('btp');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'construction_contractor',
      operationType: 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: scoped.projectCode || scoped.projectName,
      summary: pickLocalizedText(language, {
        fr: `Chantier ${scoped.projectCode} créé`,
        en: `Project ${scoped.projectCode} created`,
        ar: `تم إنشاء المشروع ${scoped.projectCode}`,
      }),
      undo: () => {
        setProjects((prev) => prev.filter((p) => p.id !== snap.id));
        trackContractorWrite('btp_projects', snap.id, snap.projectCode || snap.projectName, () =>
          contractorService.deleteProject(snap.id, currentStaffId),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setProjects((prev) => (prev.some((p) => p.id === re.id) ? prev : [re, ...prev]));
        trackContractorWrite('btp_projects', re.id, re.projectCode || re.projectName, () =>
          syncCoordinator
            .restoreRow('btp_projects', re.id, currentStaffId)
            .then(() => contractorService.upsertProject(re)),
          { emitPillToast: true }
        );
      },
    });
    trackContractorWrite('btp_projects', scoped.id, scoped.projectCode || scoped.projectName, () =>
      contractorService.upsertProject(scoped),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const updateProject = (project: ContractorProject) => {
    const scoped = withBranch(project);
    const existing = latestRef.current.projects.find((p) => p.id === scoped.id);
    const prevSnap = existing ? cloneSnapshot(existing) : null;
    const nextSnap = cloneSnapshot(scoped);
    setProjects((prev) => prev.map((p) => (p.id === scoped.id ? scoped : p)));

    const opId = generateIdempotencyKey('btp');
    let undoEntryId: string | undefined;
    if (prevSnap) {
      const undoEntry = registerUndoEntry({
        opId,
        syncStatus: 'saving',
        vertical: 'construction_contractor',
        operationType: 'edit',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: nextSnap.projectCode || nextSnap.projectName,
        summary: pickLocalizedText(language, {
          fr: `Chantier ${nextSnap.projectCode} modifié`,
          en: `Project ${nextSnap.projectCode} updated`,
          ar: `تم تعديل المشروع ${nextSnap.projectCode}`,
        }),
        undo: () => {
          const prevCopy = cloneSnapshot(prevSnap);
          setProjects((prev) => prev.map((p) => (p.id === prevCopy.id ? prevCopy : p)));
          trackContractorWrite('btp_projects', prevCopy.id, prevCopy.projectCode || prevCopy.projectName, () =>
            contractorService.upsertProject(withBranch(prevCopy)),
            { emitPillToast: true }
          );
        },
        redo: () => {
          const nextCopy = cloneSnapshot(nextSnap);
          setProjects((prev) => prev.map((p) => (p.id === nextCopy.id ? nextCopy : p)));
          trackContractorWrite('btp_projects', nextCopy.id, nextCopy.projectCode || nextCopy.projectName, () =>
            contractorService.upsertProject(nextCopy),
            { emitPillToast: true }
          );
        },
      });
      undoEntryId = undoEntry?.id;
    }
    trackContractorWrite('btp_projects', scoped.id, scoped.projectCode || scoped.projectName, () =>
      contractorService.upsertProject(scoped),
      undoEntryId ? { opId, undoEntryId } : { emitPillToast: true }
    );
  };

  const deleteProject = (id: string) => {
    const idx = latestRef.current.projects.findIndex((p) => p.id === id);
    const existing = idx >= 0 ? cloneSnapshot(latestRef.current.projects[idx]) : null;
    setProjects((prev) => prev.filter((p) => p.id !== id));

    const opId = generateIdempotencyKey('btp');
    let undoEntryId: string | undefined;
    if (existing) {
      const undoEntry = registerUndoEntry({
        opId,
        syncStatus: 'saving',
        vertical: 'construction_contractor',
        operationType: 'delete',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: existing.projectCode || existing.projectName,
        summary: pickLocalizedText(language, {
          fr: `Chantier ${existing.projectCode} supprimé`,
          en: `Project ${existing.projectCode} deleted`,
          ar: `تم حذف المشروع ${existing.projectCode}`,
        }),
        undo: () => {
          restoreAt(setProjects, existing, idx);
          trackContractorWrite('btp_projects', existing.id, existing.projectCode || existing.projectName, () =>
            syncCoordinator
              .restoreRow('btp_projects', existing.id, currentStaffId)
              .then(() => contractorService.upsertProject(withBranch(cloneSnapshot(existing)))),
            { emitPillToast: true }
          );
        },
        redo: () => {
          setProjects((prev) => prev.filter((p) => p.id !== existing.id));
          trackContractorWrite('btp_projects', existing.id, existing.projectCode || existing.projectName, () =>
            contractorService.deleteProject(existing.id, currentStaffId),
            { emitPillToast: true }
          );
        },
      });
      undoEntryId = undoEntry?.id;
    }
    trackContractorWrite('btp_projects', id, existing?.projectCode || existing?.projectName || id, () =>
      contractorService.deleteProject(id, currentStaffId),
      undoEntryId ? { opId, undoEntryId } : { emitPillToast: true }
    );
  };

  const addBoqItem = (item: ContractorBoqItem) => {
    const scoped = withBranch(item);
    const snap = cloneSnapshot(scoped);
    setBoqItems((prev) => [...prev, scoped]);
    emitGuideAction('btp_add_boq_item');

    const opId = generateIdempotencyKey('btp');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'construction_contractor',
      operationType: 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: scoped.itemCode || scoped.designation,
      summary: pickLocalizedText(language, {
        fr: `Poste DQE ${scoped.itemCode} ajouté`,
        en: `BOQ item ${scoped.itemCode} added`,
        ar: `تمت إضافة بند المقايسة ${scoped.itemCode}`,
      }),
      undo: () => {
        setBoqItems((prev) => prev.filter((b) => b.id !== snap.id));
        trackContractorWrite('btp_boq_items', snap.id, snap.itemCode || snap.designation, () =>
          contractorService.deleteBoqItem(snap.id, currentStaffId),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setBoqItems((prev) => (prev.some((b) => b.id === re.id) ? prev : [...prev, re]));
        trackContractorWrite('btp_boq_items', re.id, re.itemCode || re.designation, () =>
          syncCoordinator
            .restoreRow('btp_boq_items', re.id, currentStaffId)
            .then(() => contractorService.upsertBoqItem(re)),
          { emitPillToast: true }
        );
      },
    });
    trackContractorWrite('btp_boq_items', scoped.id, scoped.itemCode || scoped.designation, () =>
      contractorService.upsertBoqItem(scoped),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const updateBoqItem = (item: ContractorBoqItem) => {
    const scoped = withBranch(item);
    const existing = latestRef.current.boqItems.find((b) => b.id === scoped.id);
    const prevSnap = existing ? cloneSnapshot(existing) : null;
    const nextSnap = cloneSnapshot(scoped);
    setBoqItems((prev) => prev.map((b) => (b.id === scoped.id ? scoped : b)));

    const opId = generateIdempotencyKey('btp');
    let undoEntryId: string | undefined;
    if (prevSnap) {
      const undoEntry = registerUndoEntry({
        opId,
        syncStatus: 'saving',
        vertical: 'construction_contractor',
        operationType: 'edit',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: nextSnap.itemCode || nextSnap.designation,
        summary: pickLocalizedText(language, {
          fr: `Poste DQE ${nextSnap.itemCode} modifié`,
          en: `BOQ item ${nextSnap.itemCode} updated`,
          ar: `تم تعديل بند المقايسة ${nextSnap.itemCode}`,
        }),
        undo: () => {
          const prevCopy = cloneSnapshot(prevSnap);
          setBoqItems((prev) => prev.map((b) => (b.id === prevCopy.id ? prevCopy : b)));
          trackContractorWrite('btp_boq_items', prevCopy.id, prevCopy.itemCode || prevCopy.designation, () =>
            contractorService.upsertBoqItem(withBranch(prevCopy)),
            { emitPillToast: true }
          );
        },
        redo: () => {
          const nextCopy = cloneSnapshot(nextSnap);
          setBoqItems((prev) => prev.map((b) => (b.id === nextCopy.id ? nextCopy : b)));
          trackContractorWrite('btp_boq_items', nextCopy.id, nextCopy.itemCode || nextCopy.designation, () =>
            contractorService.upsertBoqItem(nextCopy),
            { emitPillToast: true }
          );
        },
      });
      undoEntryId = undoEntry?.id;
    }
    trackContractorWrite('btp_boq_items', scoped.id, scoped.itemCode || scoped.designation, () =>
      contractorService.upsertBoqItem(scoped),
      undoEntryId ? { opId, undoEntryId } : { emitPillToast: true }
    );
  };

  const deleteBoqItem = (id: string) => {
    const idx = latestRef.current.boqItems.findIndex((b) => b.id === id);
    const existing = idx >= 0 ? cloneSnapshot(latestRef.current.boqItems[idx]) : null;
    setBoqItems((prev) => prev.filter((b) => b.id !== id));

    const opId = generateIdempotencyKey('btp');
    let undoEntryId: string | undefined;
    if (existing) {
      const undoEntry = registerUndoEntry({
        opId,
        syncStatus: 'saving',
        vertical: 'construction_contractor',
        operationType: 'delete',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: existing.itemCode || existing.designation,
        summary: pickLocalizedText(language, {
          fr: `Poste DQE ${existing.itemCode} supprimé`,
          en: `BOQ item ${existing.itemCode} deleted`,
          ar: `تم حذف بند المقايسة ${existing.itemCode}`,
        }),
        undo: () => {
          restoreAt(setBoqItems, existing, idx);
          trackContractorWrite('btp_boq_items', existing.id, existing.itemCode || existing.designation, () =>
            syncCoordinator
              .restoreRow('btp_boq_items', existing.id, currentStaffId)
              .then(() => contractorService.upsertBoqItem(withBranch(cloneSnapshot(existing)))),
            { emitPillToast: true }
          );
        },
        redo: () => {
          setBoqItems((prev) => prev.filter((b) => b.id !== existing.id));
          trackContractorWrite('btp_boq_items', existing.id, existing.itemCode || existing.designation, () =>
            contractorService.deleteBoqItem(existing.id, currentStaffId),
            { emitPillToast: true }
          );
        },
      });
      undoEntryId = undoEntry?.id;
    }
    trackContractorWrite('btp_boq_items', id, existing?.itemCode || existing?.designation || id, () =>
      contractorService.deleteBoqItem(id, currentStaffId),
      undoEntryId ? { opId, undoEntryId } : { emitPillToast: true }
    );
  };

  const addDailyLog = (log: ContractorDailyLog) => {
    const scoped = withBranch(log);
    const snap = cloneSnapshot(scoped);
    setDailyLogs((prev) => [scoped, ...prev]);
    emitGuideAction('btp_add_daily_log');

    const opId = generateIdempotencyKey('btp');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'construction_contractor',
      operationType: 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: scoped.date || scoped.logDate,
      summary: pickLocalizedText(language, {
        fr: `Journal chantier ${scoped.date} enregistré`,
        en: `Site log ${scoped.date} recorded`,
        ar: `تم تسجيل يومية الورشة ${scoped.date}`,
      }),
      undo: () => {
        setDailyLogs((prev) => prev.filter((l) => l.id !== snap.id));
        trackContractorWrite('btp_daily_logs', snap.id, snap.date || snap.logDate || snap.id, () =>
          contractorService.deleteDailyLog(snap.id, currentStaffId),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setDailyLogs((prev) => (prev.some((l) => l.id === re.id) ? prev : [re, ...prev]));
        trackContractorWrite('btp_daily_logs', re.id, re.date || re.logDate || re.id, () =>
          syncCoordinator
            .restoreRow('btp_daily_logs', re.id, currentStaffId)
            .then(() => contractorService.upsertDailyLog(re)),
          { emitPillToast: true }
        );
      },
    });
    trackContractorWrite('btp_daily_logs', scoped.id, scoped.date || scoped.logDate || scoped.id, () =>
      contractorService.upsertDailyLog(scoped),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const addDgp = (dgp: ContractorDgp) => {
    const proj = latestRef.current.projects.find((p) => p.id === dgp.projectId);
    let resolvedPartyId = dgp.crmPartyId || proj?.crmPartyId;
    if (!resolvedPartyId && proj?.clientName) {
      try {
        const party = atriumActions.ensurePartyForEntity({
          businessId: activeBusinessId,
          branchId: activeBranchId,
          sourceVertical: 'construction_contractor',
          entityType: 'contractor_client',
          entityId: proj.id,
          displayName: proj.clientName,
        });
        resolvedPartyId = party?.party?.id;
      } catch {
        // Store org context may be absent in isolated hook unit tests
      }
    }
    const scoped = withBranch({
      ...dgp,
      crmPartyId: resolvedPartyId || dgp.crmPartyId,
    });
    const snap = cloneSnapshot(scoped);
    setDgps((prev) => [scoped, ...prev]);
    emitGuideAction('btp_add_situation');

    const activeCurrency = (selectCurrentBusinessConfigFromState(getGlobalState())?.currency || 'DZD') as 'DZD';
    const docDate = scoped.issuedDate || new Date().toISOString().slice(0, 10);
    const periodGross = Math.max(0, Number(scoped.periodGrossDzd || 0));
    const tvaAmount = Math.max(0, Number(scoped.tvaAmountDzd || 0));
    const retentionAmount = Math.max(0, Number(scoped.retentionGuaranteeDzd || 0));
    const advanceAmort = Math.max(0, Number(scoped.advanceAmortizationDzd || 0));
    const penalties = Math.max(0, Number(scoped.penaltiesDeductedDzd || 0));

    if (periodGross > 0) {
      try {
        atriumActions.createUnifiedDocument({
          docType: 'facture',
          sourceVertical: 'construction_contractor',
          partyId: resolvedPartyId,
          partyName: proj?.clientName || scoped.dgpNumber,
          docDate,
          paymentMethod: 'bank_transfer',
          currency: activeCurrency,
          fxRate: 1,
          guaranteeRetentionPercent: scoped.retentionGuaranteePercent ?? 5,
          sourceEntityType: 'contractor_dgp',
          sourceEntityId: scoped.id,
          items: [
            {
              description: `${scoped.dgpNumber} — ${scoped.periodLabel || 'Situation de travaux'}`,
              isService: true,
              quantity: 1,
              unitPriceHt: periodGross,
              tvaPercent: scoped.tvaPercent ?? 19,
            },
          ],
          issueImmediately: true,
        });
      } catch {
        // Non-blocking if store context or closed period policy rejects
      }
    }

    const totalCredit = Math.round((periodGross + tvaAmount) * 100) / 100;
    if (totalCredit > 0) {
      const periodGrossC = dzdToCentimes(periodGross);
      const tvaC = dzdToCentimes(tvaAmount);
      const retentionC = dzdToCentimes(retentionAmount);
      const advanceAmortC = dzdToCentimes(advanceAmort);
      const penaltiesC = dzdToCentimes(penalties);
      const debit411C = Math.max(0, periodGrossC + tvaC - retentionC - advanceAmortC - penaltiesC);
      const lines: Array<{ accountCode: string; accountLabel: string; debitCentimes: number; creditCentimes: number }> = [];
      if (debit411C > 0) {
        lines.push({ accountCode: '411000', accountLabel: `Client ${proj?.clientName || scoped.dgpNumber}`, debitCentimes: debit411C, creditCentimes: 0 });
      }
      if (retentionC > 0) {
        lines.push({ accountCode: '411700', accountLabel: `Retenue garantie ${scoped.dgpNumber}`, debitCentimes: retentionC, creditCentimes: 0 });
      }
      if (advanceAmortC > 0) {
        lines.push({ accountCode: '419100', accountLabel: `Remb. avance ${scoped.dgpNumber}`, debitCentimes: advanceAmortC, creditCentimes: 0 });
      }
      if (penaltiesC > 0) {
        lines.push({ accountCode: '658000', accountLabel: `Pénalités ${scoped.dgpNumber}`, debitCentimes: penaltiesC, creditCentimes: 0 });
      }
      lines.push({ accountCode: '704000', accountLabel: `Travaux ${scoped.dgpNumber}`, debitCentimes: 0, creditCentimes: periodGrossC });
      if (tvaC > 0) {
        lines.push({ accountCode: '445710', accountLabel: `TVA collectée ${scoped.dgpNumber}`, debitCentimes: 0, creditCentimes: tvaC });
      }
      try {
        atriumActions.postManualJournalEntry({
          journalCode: 'VE',
          entryDate: docDate,
          pieceRef: scoped.dgpNumber,
          libelle: `Situation de travaux ${scoped.dgpNumber}`,
          sourceVertical: 'construction_contractor',
          sourceEventType: 'sale_invoice',
          sourceDocId: scoped.id,
          idempotencyKey: `btp_dgp_scf_${scoped.id}`,
          currency: activeCurrency,
          fxRate: 1,
          lines,
          silentSuccessToast: true,
        });
      } catch {
        // Non-blocking fallback
      }
    }

    const opId = generateIdempotencyKey('btp');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'construction_contractor',
      operationType: 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: scoped.dgpNumber,
      summary: pickLocalizedText(language, {
        fr: `Décompte ${scoped.dgpNumber} créé`,
        en: `Progress billing ${scoped.dgpNumber} created`,
        ar: `تم إنشاء كشف الحساب ${scoped.dgpNumber}`,
      }),
      undo: () => {
        setDgps((prev) => prev.filter((d) => d.id !== snap.id));
        trackContractorWrite('btp_decomptes', snap.id, snap.dgpNumber, () =>
          contractorService.deleteDgp(snap.id, currentStaffId),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setDgps((prev) => (prev.some((d) => d.id === re.id) ? prev : [re, ...prev]));
        trackContractorWrite('btp_decomptes', re.id, re.dgpNumber, () =>
          syncCoordinator
            .restoreRow('btp_decomptes', re.id, currentStaffId)
            .then(() => contractorService.createDecompteGuarded(re)),
          { emitPillToast: true }
        );
      },
    });
    trackContractorWrite('btp_decomptes', scoped.id, scoped.dgpNumber, () =>
      contractorService.createDecompteGuarded(scoped),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const updateDgpStatus = (id: string, status: ContractorDgp['status']) => {
    const existing = latestRef.current.dgps.find((d) => d.id === id);
    if (!existing) return;
    const prevSnap = cloneSnapshot(existing);
    const updated = withBranch({ ...existing, status });
    const nextSnap = cloneSnapshot(updated);
    setDgps((prev) => prev.map((d) => (d.id === id ? updated : d)));

    if (status === 'Paid' && existing.status !== 'Paid') {
      const proj = latestRef.current.projects.find((p) => p.id === existing.projectId);
      const netPayable = Math.max(0, Number(existing.netPayableDzd || existing.periodGrossDzd || 0));
      const amountCentimes = dzdToCentimes(netPayable);
      if (amountCentimes > 0) {
        atriumActions.emitBusinessRewardEvent({
          eventType: 'btp_decompte_settled',
          sourceVertical: 'construction_contractor',
          partyId: existing.crmPartyId,
          customerLookup: {
            entityType: 'contractor_client',
            entityId: proj?.id || existing.projectId,
            displayName: proj?.clientName || existing.dgpNumber,
          },
          amountCentimes,
          items: [
            {
              itemId: existing.projectId || existing.id,
              name: existing.dgpNumber || proj?.projectName || 'BTP Décompte',
              quantity: 1,
              amountCentimes,
            },
          ],
          sourceRecordType: 'contractor_dgp',
          sourceRecordId: existing.id,
          idempotencyKey: `evt_btp_${existing.id}`,
          businessId: activeBusinessId,
          branchId: activeBranchId,
        });

        const activeCurrency = (selectCurrentBusinessConfigFromState(getGlobalState())?.currency || 'DZD') as 'DZD';
        const paymentDate = new Date().toISOString().slice(0, 10);
        try {
          const st = getGlobalState();
          const matchingDoc = (st.unifiedDocuments || []).find(
            (doc) => doc.sourceEntityType === 'contractor_dgp' && doc.sourceEntityId === existing.id
          );
          atriumActions.recordUnifiedPayment({
            sourceVertical: 'construction_contractor',
            partyId: existing.crmPartyId || proj?.crmPartyId,
            partyName: proj?.clientName || existing.dgpNumber,
            method: 'bank_transfer',
            direction: 'inflow',
            amountDzd: netPayable,
            currency: activeCurrency,
            paymentDate,
            allocations: matchingDoc ? [{ documentId: matchingDoc.id, requestedDzd: netPayable }] : undefined,
            notes: `Encaissement ${existing.dgpNumber}`,
            idempotencyKey: `btp_dgp_pay_${existing.id}`,
            skipRewardEvent: true,
            skipScfPosting: true,
          });
          atriumActions.postManualJournalEntry({
            journalCode: 'BQ',
            entryDate: paymentDate,
            pieceRef: existing.dgpNumber,
            libelle: `Encaissement décompte ${existing.dgpNumber}`,
            sourceVertical: 'construction_contractor',
            sourceEventType: 'payment',
            sourceDocId: existing.id,
            idempotencyKey: `btp_dgp_pay_scf_${existing.id}`,
            currency: activeCurrency,
            fxRate: 1,
            lines: [
              { accountCode: '512000', accountLabel: `Banque — ${existing.dgpNumber}`, debitCentimes: amountCentimes, creditCentimes: 0 },
              { accountCode: '411000', accountLabel: `Client — ${proj?.clientName || existing.dgpNumber}`, debitCentimes: 0, creditCentimes: amountCentimes },
            ],
            silentSuccessToast: true,
          });
        } catch {
          // Non-blocking fallback
        }
      }
    } else if (existing.status === 'Paid' && status !== 'Paid') {
      atriumActions.reverseRewardEventsForSource(
        'contractor_dgp',
        existing.id,
        `DGP status reverted to ${status}`
      );
    }

    const opId = generateIdempotencyKey('btp');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'construction_contractor',
      operationType: 'status',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: existing.dgpNumber,
      summary: pickLocalizedText(language, {
        fr: `Statut décompte ${existing.dgpNumber} → ${status}`,
        en: `Progress billing ${existing.dgpNumber} → ${status}`,
        ar: `تحديث حالة الكشف ${existing.dgpNumber} → ${status}`,
      }),
      undo: () => {
        const prevCopy = cloneSnapshot(prevSnap);
        setDgps((prev) => prev.map((d) => (d.id === prevCopy.id ? prevCopy : d)));
        trackContractorWrite('btp_decomptes', prevCopy.id, prevCopy.dgpNumber, () =>
          contractorService.upsertDgp(withBranch(prevCopy)),
          { emitPillToast: true }
        );
        if (nextSnap.status === 'Paid' && prevCopy.status !== 'Paid') {
          atriumActions.reverseRewardEventsForSource(
            'contractor_dgp',
            prevCopy.id,
            'DGP payment undone'
          );
        }
      },
      redo: () => {
        const nextCopy = cloneSnapshot(nextSnap);
        setDgps((prev) => prev.map((d) => (d.id === nextCopy.id ? nextCopy : d)));
        trackContractorWrite('btp_decomptes', nextCopy.id, nextCopy.dgpNumber, () =>
          contractorService.upsertDgp(nextCopy),
          { emitPillToast: true }
        );
      },
    });
    trackContractorWrite('btp_decomptes', updated.id, existing.dgpNumber, () =>
      contractorService.upsertDgp(updated),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const releaseProjectRetention = (params: {
    project: ContractorProject;
    requestedReleaseDzd: number;
    handoverStage: 'Provisional' | 'Definitive' | 'BankCaution';
  }) => {
    const { project, requestedReleaseDzd, handoverStage } = params;
    const prevSnap = cloneSnapshot(project);
    const nextReleased = Math.min(
      Number(project.retentionAmountDzd || 0),
      Number(project.retentionReleasedDzd || 0) + Math.max(0, Number(requestedReleaseDzd || 0))
    );
    const updated = withBranch({
      ...project,
      handoverStage: handoverStage === 'BankCaution' ? project.handoverStage : handoverStage,
      hasBankCautionReplacement: handoverStage === 'BankCaution' ? true : project.hasBankCautionReplacement,
      retentionReleasedDzd: nextReleased,
    });
    const nextSnap = cloneSnapshot(updated);
    setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));

    const releaseAmount = Math.max(0, Number(requestedReleaseDzd || 0));
    if (releaseAmount > 0) {
      const activeCurrency = (selectCurrentBusinessConfigFromState(getGlobalState())?.currency || 'DZD') as 'DZD';
      const today = new Date().toISOString().slice(0, 10);
      try {
        const releaseCentimes = dzdToCentimes(releaseAmount);
        atriumActions.postManualJournalEntry({
          journalCode: 'BQ',
          entryDate: today,
          pieceRef: `MAINLEVEE-${project.projectCode}`,
          libelle: `Mainlevée retenue de garantie (${handoverStage}) — ${project.projectName}`,
          sourceVertical: 'construction_contractor',
          sourceEventType: 'payment',
          sourceDocId: project.id,
          idempotencyKey: `btp_ret_rel_${project.id}_${handoverStage}_${Math.round(nextReleased)}`,
          currency: activeCurrency,
          fxRate: 1,
          lines: [
            { accountCode: '512000', accountLabel: `Banque — Mainlevée ${project.projectCode}`, debitCentimes: releaseCentimes, creditCentimes: 0 },
            { accountCode: '411700', accountLabel: `Retenue garantie — ${project.projectCode}`, debitCentimes: 0, creditCentimes: releaseCentimes },
          ],
          silentSuccessToast: true,
        });
      } catch {
        // Non-blocking fallback
      }
    }

    const opId = generateIdempotencyKey('btp');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'construction_contractor',
      operationType: 'edit',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: project.projectCode || project.projectName,
      summary: pickLocalizedText(language, {
        fr: `Mainlevée retenue ${project.projectCode}`,
        en: `Retention release ${project.projectCode}`,
        ar: `إفراج الضمان ${project.projectCode}`,
      }),
      undo: () => {
        const prevCopy = cloneSnapshot(prevSnap);
        setProjects((prev) => prev.map((p) => (p.id === prevCopy.id ? prevCopy : p)));
        trackContractorWrite('btp_projects', prevCopy.id, prevCopy.projectCode || prevCopy.projectName, () =>
          contractorService.upsertProject(withBranch(prevCopy)),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const nextCopy = cloneSnapshot(nextSnap);
        setProjects((prev) => prev.map((p) => (p.id === nextCopy.id ? nextCopy : p)));
        trackContractorWrite('btp_projects', nextCopy.id, nextCopy.projectCode || nextCopy.projectName, () =>
          contractorService.releaseRetentionGuarded({ project: nextCopy, requestedReleaseDzd, handoverStage }),
          { emitPillToast: true }
        );
      },
    });
    trackContractorWrite('btp_projects', updated.id, updated.projectCode || updated.projectName, () =>
      contractorService.releaseRetentionGuarded({ project: updated, requestedReleaseDzd, handoverStage }),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const addServiceOrder = (os: ContractorServiceOrder) => {
    const scoped = withBranch(os);
    const snap = cloneSnapshot(scoped);
    setServiceOrders((prev) => [scoped, ...prev]);

    const opId = generateIdempotencyKey('btp');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'construction_contractor',
      operationType: 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: scoped.osNumber,
      summary: pickLocalizedText(language, {
        fr: `Ordre de service ${scoped.osNumber} émis`,
        en: `Service order ${scoped.osNumber} issued`,
        ar: `تم إصدار أمر الخدمة ${scoped.osNumber}`,
      }),
      undo: () => {
        setServiceOrders((prev) => prev.filter((o) => o.id !== snap.id));
        trackContractorWrite('btp_daily_logs', snap.id, snap.osNumber, () =>
          contractorService.deleteServiceOrder(snap.id, currentStaffId),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setServiceOrders((prev) => (prev.some((o) => o.id === re.id) ? prev : [re, ...prev]));
        trackContractorWrite('btp_daily_logs', re.id, re.osNumber, () =>
          syncCoordinator
            .restoreRow('btp_daily_logs', `os_${re.id}`, currentStaffId)
            .then(() => contractorService.upsertServiceOrder(re)),
          { emitPillToast: true }
        );
      },
    });
    trackContractorWrite('btp_daily_logs', scoped.id, scoped.osNumber, () =>
      contractorService.upsertServiceOrder(scoped),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const addConcretePour = (pour: ConcretePourRecord) => {
    const scoped = withBranch(pour);
    const snap = cloneSnapshot(scoped);
    setConcretePours((prev) => [scoped, ...prev]);

    const opId = generateIdempotencyKey('btp');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'construction_contractor',
      operationType: 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: scoped.elementPoured,
      summary: pickLocalizedText(language, {
        fr: `Coulage béton ${scoped.elementPoured} enregistré`,
        en: `Concrete pour ${scoped.elementPoured} recorded`,
        ar: `تم تسجيل صب الخرسانة ${scoped.elementPoured}`,
      }),
      undo: () => {
        setConcretePours((prev) => prev.filter((c) => c.id !== snap.id));
        trackContractorWrite('btp_concrete_pours', snap.id, snap.elementPoured, () =>
          contractorService.deleteConcretePour(snap.id, currentStaffId),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setConcretePours((prev) => (prev.some((c) => c.id === re.id) ? prev : [re, ...prev]));
        trackContractorWrite('btp_concrete_pours', re.id, re.elementPoured, () =>
          syncCoordinator
            .restoreRow('btp_concrete_pours', re.id, currentStaffId)
            .then(() => contractorService.upsertConcretePour(re)),
          { emitPillToast: true }
        );
      },
    });
    trackContractorWrite('btp_concrete_pours', scoped.id, scoped.elementPoured, () =>
      contractorService.upsertConcretePour(scoped),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const updateConcretePour = (pour: ConcretePourRecord) => {
    const existing = latestRef.current.concretePours.find((c) => c.id === pour.id);
    const prevSnap = existing ? cloneSnapshot(existing) : null;
    const scoped = withBranch(pour);
    const nextSnap = cloneSnapshot(scoped);
    setConcretePours((prev) => prev.map((c) => (c.id === scoped.id ? scoped : c)));
    const opId = generateIdempotencyKey('btp');
    let undoEntryId: string | undefined;
    if (prevSnap) {
      const undoEntry = registerUndoEntry({
        opId,
        syncStatus: 'saving',
        vertical: 'construction_contractor',
        operationType: 'edit',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: scoped.elementPoured,
        summary: pickLocalizedText(language, {
          fr: `Lot béton ${scoped.elementPoured} modifié`,
          en: `Concrete pour ${scoped.elementPoured} updated`,
          ar: `تم تعديل صبة الخرسانة ${scoped.elementPoured}`,
        }),
        undo: () => {
          const prevCopy = cloneSnapshot(prevSnap);
          setConcretePours((prev) => prev.map((c) => (c.id === prevCopy.id ? prevCopy : c)));
          trackContractorWrite('btp_concrete_pours', prevCopy.id, prevCopy.elementPoured, () =>
            contractorService.upsertConcretePour(withBranch(prevCopy)),
            { emitPillToast: true }
          );
        },
        redo: () => {
          const nextCopy = cloneSnapshot(nextSnap);
          setConcretePours((prev) => prev.map((c) => (c.id === nextCopy.id ? nextCopy : c)));
          trackContractorWrite('btp_concrete_pours', nextCopy.id, nextCopy.elementPoured, () =>
            contractorService.upsertConcretePour(nextCopy),
            { emitPillToast: true }
          );
        },
      });
      undoEntryId = undoEntry?.id;
    }
    trackContractorWrite('btp_concrete_pours', scoped.id, scoped.elementPoured, () =>
      contractorService.upsertConcretePour(scoped),
      { opId, undoEntryId, emitPillToast: !prevSnap }
    );
  };

  const signoffConcretePour = (pour: ConcretePourRecord) => {
    const existing = latestRef.current.concretePours.find((c) => c.id === pour.id);
    const prevSnap = existing ? cloneSnapshot(existing) : null;
    const scoped = withBranch(pour);
    const nextSnap = cloneSnapshot(scoped);
    setConcretePours((prev) => prev.map((c) => (c.id === scoped.id ? scoped : c)));

    const opId = generateIdempotencyKey('btp');
    let undoEntryId: string | undefined;
    if (prevSnap) {
      const undoEntry = registerUndoEntry({
        opId,
        syncStatus: 'saving',
        vertical: 'construction_contractor',
        operationType: 'edit',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: scoped.elementPoured,
        summary: pickLocalizedText(language, {
          fr: `Lot béton ${scoped.elementPoured} réceptionné`,
          en: `Concrete batch ${scoped.elementPoured} signed off`,
          ar: `تم اعتماد صبة الخرسانة ${scoped.elementPoured}`,
        }),
        undo: () => {
          const prevCopy = cloneSnapshot(prevSnap);
          setConcretePours((prev) => prev.map((c) => (c.id === prevCopy.id ? prevCopy : c)));
          trackContractorWrite('btp_concrete_pours', prevCopy.id, prevCopy.elementPoured, () =>
            contractorService.upsertConcretePour(withBranch(prevCopy)),
            { emitPillToast: true }
          );
        },
        redo: () => {
          const nextCopy = cloneSnapshot(nextSnap);
          setConcretePours((prev) => prev.map((c) => (c.id === nextCopy.id ? nextCopy : c)));
          trackContractorWrite('btp_concrete_pours', nextCopy.id, nextCopy.elementPoured, () =>
            contractorService.signoffConcretePourGuarded(nextCopy),
            { emitPillToast: true }
          );
        },
      });
      undoEntryId = undoEntry?.id;
    }
    trackContractorWrite('btp_concrete_pours', scoped.id, scoped.elementPoured, () =>
      contractorService.signoffConcretePourGuarded(scoped),
      undoEntryId ? { opId, undoEntryId } : { emitPillToast: true }
    );
  };

  const addAvenant = (item: ContractorAvenant) => {
    const scoped = withBranch(item);
    const snap = cloneSnapshot(scoped);
    setAvenants((prev) => [scoped, ...prev]);
    const opId = generateIdempotencyKey('btp');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'construction_contractor',
      operationType: 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: scoped.avenantNumber,
      summary: pickLocalizedText(language, {
        fr: `Avenant ${scoped.avenantNumber} créé`,
        en: `Amendment ${scoped.avenantNumber} created`,
        ar: `تم إنشاء الملحق ${scoped.avenantNumber}`,
      }),
      undo: () => {
        setAvenants((prev) => prev.filter((a) => a.id !== snap.id));
        trackContractorWrite('btp_avenants', snap.id, snap.avenantNumber, () =>
          contractorService.deleteAvenant(snap.id, currentStaffId),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setAvenants((prev) => (prev.some((a) => a.id === re.id) ? prev : [re, ...prev]));
        trackContractorWrite('btp_avenants', re.id, re.avenantNumber, () =>
          syncCoordinator.restoreRow('btp_avenants', re.id, currentStaffId).then(() => contractorService.upsertAvenant(re)),
          { emitPillToast: true }
        );
      },
    });
    trackContractorWrite('btp_avenants', scoped.id, scoped.avenantNumber, () =>
      contractorService.upsertAvenant(scoped),
      { opId, undoEntryId: undoEntry?.id }
    );
    if (scoped.status === 'Approved') {
      const proj = latestRef.current.projects.find((p) => p.id === scoped.projectId);
      if (proj) {
        updateProject({
          ...proj,
          approvedAvenantsDzd: (proj.approvedAvenantsDzd || 0) + (scoped.amountDeltaDzd || 0),
        });
      }
    }
  };

  const approveAvenant = (id: string, approverName: string) => {
    const target = latestRef.current.avenants.find((a) => a.id === id);
    if (!target || target.status === 'Approved') return;
    const prevSnap = cloneSnapshot(target);
    const updated = withBranch({
      ...target,
      status: 'Approved' as const,
      approvedBy: approverName,
      approvedAt: new Date().toISOString(),
    });
    const nextSnap = cloneSnapshot(updated);
    setAvenants((prev) => prev.map((a) => (a.id === id ? updated : a)));
    const opId = generateIdempotencyKey('btp');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'construction_contractor',
      operationType: 'status',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: target.avenantNumber,
      summary: pickLocalizedText(language, {
        fr: `Avenant ${target.avenantNumber} approuvé`,
        en: `Amendment ${target.avenantNumber} approved`,
        ar: `تمت الموافقة على الملحق ${target.avenantNumber}`,
      }),
      undo: () => {
        setAvenants((prev) => prev.map((a) => (a.id === prevSnap.id ? cloneSnapshot(prevSnap) : a)));
        trackContractorWrite('btp_avenants', prevSnap.id, prevSnap.avenantNumber, () =>
          contractorService.upsertAvenant(withBranch(cloneSnapshot(prevSnap))),
          { emitPillToast: true }
        );
      },
      redo: () => {
        setAvenants((prev) => prev.map((a) => (a.id === nextSnap.id ? cloneSnapshot(nextSnap) : a)));
        trackContractorWrite('btp_avenants', nextSnap.id, nextSnap.avenantNumber, () =>
          contractorService.upsertAvenant(cloneSnapshot(nextSnap)),
          { emitPillToast: true }
        );
      },
    });
    trackContractorWrite('btp_avenants', updated.id, updated.avenantNumber, () =>
      contractorService.upsertAvenant(updated),
      { opId, undoEntryId: undoEntry?.id }
    );
    const proj = latestRef.current.projects.find((p) => p.id === target.projectId);
    if (proj) {
      updateProject({
        ...proj,
        approvedAvenantsDzd: (proj.approvedAvenantsDzd || 0) + (target.amountDeltaDzd || 0),
      });
    }
  };

  const addTender = (item: ContractorTender) => {
    const scoped = withBranch(item);
    const snap = cloneSnapshot(scoped);
    setTenders((prev) => [scoped, ...prev]);
    const opId = generateIdempotencyKey('btp');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'construction_contractor',
      operationType: 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: scoped.tenderNumber,
      summary: pickLocalizedText(language, {
        fr: `Appel d'offres ${scoped.tenderNumber} ajouté`,
        en: `Tender ${scoped.tenderNumber} added`,
        ar: `تمت إضافة المناقصة ${scoped.tenderNumber}`,
      }),
      undo: () => {
        setTenders((prev) => prev.filter((t) => t.id !== snap.id));
        trackContractorWrite('btp_tenders', snap.id, snap.tenderNumber, () =>
          contractorService.deleteTender(snap.id, currentStaffId),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setTenders((prev) => (prev.some((t) => t.id === re.id) ? prev : [re, ...prev]));
        trackContractorWrite('btp_tenders', re.id, re.tenderNumber, () =>
          syncCoordinator.restoreRow('btp_tenders', re.id, currentStaffId).then(() => contractorService.upsertTender(re)),
          { emitPillToast: true }
        );
      },
    });
    trackContractorWrite('btp_tenders', scoped.id, scoped.tenderNumber, () =>
      contractorService.upsertTender(scoped),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const updateTenderStatus = (id: string, status: ContractorTender['status']) => {
    const target = latestRef.current.tenders.find((t) => t.id === id);
    if (!target) return;
    const prevSnap = cloneSnapshot(target);
    const updated = withBranch({ ...target, status });
    const nextSnap = cloneSnapshot(updated);
    setTenders((prev) => prev.map((t) => (t.id === id ? updated : t)));
    const opId = generateIdempotencyKey('btp');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'construction_contractor',
      operationType: 'status',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: target.tenderNumber,
      summary: pickLocalizedText(language, {
        fr: `Appel d'offres ${target.tenderNumber} → ${status}`,
        en: `Tender ${target.tenderNumber} → ${status}`,
        ar: `تحديث المناقصة ${target.tenderNumber} → ${status}`,
      }),
      undo: () => {
        setTenders((prev) => prev.map((t) => (t.id === prevSnap.id ? cloneSnapshot(prevSnap) : t)));
        trackContractorWrite('btp_tenders', prevSnap.id, prevSnap.tenderNumber, () =>
          contractorService.upsertTender(withBranch(cloneSnapshot(prevSnap))),
          { emitPillToast: true }
        );
      },
      redo: () => {
        setTenders((prev) => prev.map((t) => (t.id === nextSnap.id ? cloneSnapshot(nextSnap) : t)));
        trackContractorWrite('btp_tenders', nextSnap.id, nextSnap.tenderNumber, () =>
          contractorService.upsertTender(cloneSnapshot(nextSnap)),
          { emitPillToast: true }
        );
      },
    });
    trackContractorWrite('btp_tenders', updated.id, updated.tenderNumber, () =>
      contractorService.upsertTender(updated),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const addBankGuarantee = (item: BankGuaranteeRecord) => {
    const scoped = withBranch(item);
    const snap = cloneSnapshot(scoped);
    setBankGuarantees((prev) => [scoped, ...prev]);
    const opId = generateIdempotencyKey('btp');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'construction_contractor',
      operationType: 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: scoped.guaranteeNumber,
      summary: pickLocalizedText(language, {
        fr: `Caution ${scoped.guaranteeNumber} ajoutée`,
        en: `Bank guarantee ${scoped.guaranteeNumber} added`,
        ar: `تمت إضافة الكفالة ${scoped.guaranteeNumber}`,
      }),
      undo: () => {
        setBankGuarantees((prev) => prev.filter((g) => g.id !== snap.id));
        trackContractorWrite('btp_bank_guarantees', snap.id, snap.guaranteeNumber, () =>
          contractorService.deleteBankGuarantee(snap.id, currentStaffId),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setBankGuarantees((prev) => (prev.some((g) => g.id === re.id) ? prev : [re, ...prev]));
        trackContractorWrite('btp_bank_guarantees', re.id, re.guaranteeNumber, () =>
          syncCoordinator.restoreRow('btp_bank_guarantees', re.id, currentStaffId).then(() => contractorService.upsertBankGuarantee(re)),
          { emitPillToast: true }
        );
      },
    });
    trackContractorWrite('btp_bank_guarantees', scoped.id, scoped.guaranteeNumber, () =>
      contractorService.upsertBankGuarantee(scoped),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const releaseBankGuarantee = (id: string) => {
    const target = latestRef.current.bankGuarantees.find((g) => g.id === id);
    if (!target) return;
    const prevSnap = cloneSnapshot(target);
    const updated = withBranch({ ...target, status: 'Released' as const, releasedAt: new Date().toISOString() });
    const nextSnap = cloneSnapshot(updated);
    setBankGuarantees((prev) => prev.map((g) => (g.id === id ? updated : g)));
    const opId = generateIdempotencyKey('btp');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'construction_contractor',
      operationType: 'status',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: target.guaranteeNumber,
      summary: pickLocalizedText(language, {
        fr: `Mainlevée caution ${target.guaranteeNumber}`,
        en: `Guarantee ${target.guaranteeNumber} released`,
        ar: `إفراج الكفالة ${target.guaranteeNumber}`,
      }),
      undo: () => {
        setBankGuarantees((prev) => prev.map((g) => (g.id === prevSnap.id ? cloneSnapshot(prevSnap) : g)));
        trackContractorWrite('btp_bank_guarantees', prevSnap.id, prevSnap.guaranteeNumber, () =>
          contractorService.upsertBankGuarantee(withBranch(cloneSnapshot(prevSnap))),
          { emitPillToast: true }
        );
      },
      redo: () => {
        setBankGuarantees((prev) => prev.map((g) => (g.id === nextSnap.id ? cloneSnapshot(nextSnap) : g)));
        trackContractorWrite('btp_bank_guarantees', nextSnap.id, nextSnap.guaranteeNumber, () =>
          contractorService.upsertBankGuarantee(cloneSnapshot(nextSnap)),
          { emitPillToast: true }
        );
      },
    });
    trackContractorWrite('btp_bank_guarantees', updated.id, updated.guaranteeNumber, () =>
      contractorService.upsertBankGuarantee(updated),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const addSiteMaterial = (item: SiteMaterialStockRecord) => {
    const scoped = withBranch(item);
    const snap = cloneSnapshot(scoped);
    setSiteMaterials((prev) => [scoped, ...prev]);
    const opId = generateIdempotencyKey('btp');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'construction_contractor',
      operationType: 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: scoped.name,
      summary: pickLocalizedText(language, {
        fr: `Matériau ${scoped.name} ajouté`,
        en: `Material ${scoped.name} added`,
        ar: `تمت إضافة المادة ${scoped.name}`,
      }),
      undo: () => {
        setSiteMaterials((prev) => prev.filter((m) => m.id !== snap.id));
        trackContractorWrite('btp_materials', snap.id, snap.name, () =>
          contractorService.deleteSiteMaterial(snap.id, currentStaffId),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setSiteMaterials((prev) => (prev.some((m) => m.id === re.id) ? prev : [re, ...prev]));
        trackContractorWrite('btp_materials', re.id, re.name, () =>
          syncCoordinator.restoreRow('btp_materials', re.id, currentStaffId).then(() => contractorService.upsertSiteMaterial(re)),
          { emitPillToast: true }
        );
      },
    });
    trackContractorWrite('btp_materials', scoped.id, scoped.name, () =>
      contractorService.upsertSiteMaterial(scoped),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const adjustSiteMaterialStock = (id: string, deltaQty: number) => {
    const target = latestRef.current.siteMaterials.find((m) => m.id === id);
    if (!target) return;
    const prevSnap = cloneSnapshot(target);
    const updated = withBranch({
      ...target,
      stockQuantity: Math.max(0, Number((target.stockQuantity + deltaQty).toFixed(3))),
    });
    const nextSnap = cloneSnapshot(updated);
    setSiteMaterials((prev) => prev.map((m) => (m.id === id ? updated : m)));
    const opId = generateIdempotencyKey('btp');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'construction_contractor',
      operationType: 'edit',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: target.name,
      summary: pickLocalizedText(language, {
        fr: `Stock ${target.name} ajusté (${deltaQty >= 0 ? '+' : ''}${deltaQty})`,
        en: `Stock ${target.name} adjusted (${deltaQty >= 0 ? '+' : ''}${deltaQty})`,
        ar: `تم تعديل مخزون ${target.name}`,
      }),
      undo: () => {
        setSiteMaterials((prev) => prev.map((m) => (m.id === prevSnap.id ? cloneSnapshot(prevSnap) : m)));
        trackContractorWrite('btp_materials', prevSnap.id, prevSnap.name, () =>
          contractorService.upsertSiteMaterial(withBranch(cloneSnapshot(prevSnap))),
          { emitPillToast: true }
        );
      },
      redo: () => {
        setSiteMaterials((prev) => prev.map((m) => (m.id === nextSnap.id ? cloneSnapshot(nextSnap) : m)));
        trackContractorWrite('btp_materials', nextSnap.id, nextSnap.name, () =>
          contractorService.upsertSiteMaterial(cloneSnapshot(nextSnap)),
          { emitPillToast: true }
        );
      },
    });
    trackContractorWrite('btp_materials', updated.id, updated.name, () =>
      contractorService.upsertSiteMaterial(updated),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const addMaterialRequisition = (item: MaterialRequisitionRecord) => {
    const scoped = withBranch(item);
    const snap = cloneSnapshot(scoped);
    setMaterialRequisitions((prev) => [scoped, ...prev]);
    const opId = generateIdempotencyKey('btp');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'construction_contractor',
      operationType: 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: scoped.reqNumber,
      summary: pickLocalizedText(language, {
        fr: `Réquisition ${scoped.reqNumber} créée`,
        en: `Requisition ${scoped.reqNumber} created`,
        ar: `تم إنشاء طلب المواد ${scoped.reqNumber}`,
      }),
      undo: () => {
        setMaterialRequisitions((prev) => prev.filter((r) => r.id !== snap.id));
        trackContractorWrite('btp_material_requisitions', snap.id, snap.reqNumber, () =>
          contractorService.deleteMaterialRequisition(snap.id, currentStaffId),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setMaterialRequisitions((prev) => (prev.some((r) => r.id === re.id) ? prev : [re, ...prev]));
        trackContractorWrite('btp_material_requisitions', re.id, re.reqNumber, () =>
          syncCoordinator.restoreRow('btp_material_requisitions', re.id, currentStaffId).then(() => contractorService.upsertMaterialRequisition(re)),
          { emitPillToast: true }
        );
      },
    });
    trackContractorWrite('btp_material_requisitions', scoped.id, scoped.reqNumber, () =>
      contractorService.upsertMaterialRequisition(scoped),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const deliverMaterialRequisition = (id: string) => {
    const target = latestRef.current.materialRequisitions.find((r) => r.id === id);
    if (!target || target.status === 'Delivered') return;
    const prevSnap = cloneSnapshot(target);
    const updated = withBranch({ ...target, qtyDelivered: target.qtyRequested, status: 'Delivered' as const });
    const nextSnap = cloneSnapshot(updated);
    setMaterialRequisitions((prev) => prev.map((r) => (r.id === id ? updated : r)));
    const opId = generateIdempotencyKey('btp');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'construction_contractor',
      operationType: 'status',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: target.reqNumber,
      summary: pickLocalizedText(language, {
        fr: `Réquisition ${target.reqNumber} réceptionnée`,
        en: `Requisition ${target.reqNumber} delivered`,
        ar: `تم استلام طلب المواد ${target.reqNumber}`,
      }),
      undo: () => {
        setMaterialRequisitions((prev) => prev.map((r) => (r.id === prevSnap.id ? cloneSnapshot(prevSnap) : r)));
        trackContractorWrite('btp_material_requisitions', prevSnap.id, prevSnap.reqNumber, () =>
          contractorService.upsertMaterialRequisition(withBranch(cloneSnapshot(prevSnap))),
          { emitPillToast: true }
        );
      },
      redo: () => {
        setMaterialRequisitions((prev) => prev.map((r) => (r.id === nextSnap.id ? cloneSnapshot(nextSnap) : r)));
        trackContractorWrite('btp_material_requisitions', nextSnap.id, nextSnap.reqNumber, () =>
          contractorService.upsertMaterialRequisition(cloneSnapshot(nextSnap)),
          { emitPillToast: true }
        );
      },
    });
    trackContractorWrite('btp_material_requisitions', updated.id, updated.reqNumber, () =>
      contractorService.upsertMaterialRequisition(updated),
      { opId, undoEntryId: undoEntry?.id }
    );
    if (target.materialId) {
      adjustSiteMaterialStock(target.materialId, target.qtyRequested);
    }
  };

  const addSubcontractorStatement = (item: SubcontractorStatementRecord) => {
    const scoped = withBranch(item);
    const snap = cloneSnapshot(scoped);
    setSubStatements((prev) => [scoped, ...prev]);
    const opId = generateIdempotencyKey('btp');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'construction_contractor',
      operationType: 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: scoped.claimNumber,
      summary: pickLocalizedText(language, {
        fr: `Attachement ${scoped.claimNumber} créé`,
        en: `Subcontractor statement ${scoped.claimNumber} created`,
        ar: `تم إنشاء كشف المقاول الفرعي ${scoped.claimNumber}`,
      }),
      undo: () => {
        setSubStatements((prev) => prev.filter((s) => s.id !== snap.id));
        trackContractorWrite('btp_subcontract_claims', snap.id, snap.claimNumber, () =>
          contractorService.deleteSubcontractorStatement(snap.id, currentStaffId),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setSubStatements((prev) => (prev.some((s) => s.id === re.id) ? prev : [re, ...prev]));
        trackContractorWrite('btp_subcontract_claims', re.id, re.claimNumber, () =>
          syncCoordinator.restoreRow('btp_subcontract_claims', re.id, currentStaffId).then(() => contractorService.upsertSubcontractorStatement(re)),
          { emitPillToast: true }
        );
      },
    });
    trackContractorWrite('btp_subcontract_claims', scoped.id, scoped.claimNumber, () =>
      contractorService.upsertSubcontractorStatement(scoped),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const updateSubcontractorStatementStatus = (id: string, status: SubcontractorStatementRecord['status']) => {
    const target = latestRef.current.subStatements.find((s) => s.id === id);
    if (!target) return;
    const prevSnap = cloneSnapshot(target);
    const updated = withBranch({ ...target, status });
    const nextSnap = cloneSnapshot(updated);
    setSubStatements((prev) => prev.map((s) => (s.id === id ? updated : s)));

    const sub = latestRef.current.subcontractors.find((s) => s.id === target.subcontractorId);
    const activeCurrency = (selectCurrentBusinessConfigFromState(getGlobalState())?.currency || 'DZD') as 'DZD';
    const today = new Date().toISOString().slice(0, 10);

    if (status === 'Verified' && target.status !== 'Verified') {
      const periodGross = Math.max(0, Number(target.periodGrossDzd || 0));
      const retentionHeld = Math.max(0, Number(target.retentionHeldDzd || 0));
      const netPayable = Math.max(0, Number(target.netPayableDzd || periodGross - retentionHeld));
      if (periodGross > 0) {
        const periodGrossC = dzdToCentimes(periodGross);
        const retentionHeldC = dzdToCentimes(retentionHeld);
        const credit401C = Math.max(0, periodGrossC - retentionHeldC);
        const lines: Array<{ accountCode: string; accountLabel: string; debitCentimes: number; creditCentimes: number }> = [
          { accountCode: '611000', accountLabel: `Sous-traitance ${target.claimNumber}`, debitCentimes: periodGrossC, creditCentimes: 0 },
        ];
        if (credit401C > 0) {
          lines.push({ accountCode: '401000', accountLabel: `Fournisseur ${sub?.subcontractorName || target.claimNumber}`, debitCentimes: 0, creditCentimes: credit401C });
        }
        if (retentionHeldC > 0) {
          lines.push({ accountCode: '401700', accountLabel: `Retenue garantie ST ${target.claimNumber}`, debitCentimes: 0, creditCentimes: retentionHeldC });
        }
        try {
          atriumActions.postManualJournalEntry({
            journalCode: 'AC',
            entryDate: today,
            pieceRef: target.claimNumber,
            libelle: `Attachement sous-traitant ${target.claimNumber}`,
            sourceVertical: 'construction_contractor',
            sourceEventType: 'purchase_receipt',
            sourceDocId: target.id,
            idempotencyKey: `btp_sub_ver_scf_${target.id}`,
            currency: activeCurrency,
            fxRate: 1,
            lines,
            silentSuccessToast: true,
          });
        } catch {
          // Non-blocking fallback
        }
        if (netPayable > 0 && periodGross === 0) {
          // Unused guard
        }
      }
    }

    if (status === 'Paid' && target.status !== 'Paid') {
      const netPayable = Math.max(0, Number(target.netPayableDzd || target.periodGrossDzd || 0));
      if (netPayable > 0) {
        const netPayableC = dzdToCentimes(netPayable);
        try {
          atriumActions.recordUnifiedPayment({
            sourceVertical: 'construction_contractor',
            partyName: sub?.subcontractorName || target.claimNumber,
            method: 'bank_transfer',
            direction: 'outflow',
            amountDzd: netPayable,
            currency: activeCurrency,
            paymentDate: today,
            notes: `Règlement attachement ${target.claimNumber}`,
            idempotencyKey: `btp_sub_pay_${target.id}`,
            skipRewardEvent: true,
            skipScfPosting: true,
          });
          atriumActions.postManualJournalEntry({
            journalCode: 'BQ',
            entryDate: today,
            pieceRef: target.claimNumber,
            libelle: `Règlement sous-traitant ${target.claimNumber}`,
            sourceVertical: 'construction_contractor',
            sourceEventType: 'payment',
            sourceDocId: target.id,
            idempotencyKey: `btp_sub_pay_scf_${target.id}`,
            currency: activeCurrency,
            fxRate: 1,
            lines: [
              { accountCode: '401000', accountLabel: `Fournisseur ${sub?.subcontractorName || target.claimNumber}`, debitCentimes: netPayableC, creditCentimes: 0 },
              { accountCode: '512000', accountLabel: `Banque — ${target.claimNumber}`, debitCentimes: 0, creditCentimes: netPayableC },
            ],
            silentSuccessToast: true,
          });
        } catch {
          // Non-blocking fallback
        }
      }
    }

    const opId = generateIdempotencyKey('btp');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'construction_contractor',
      operationType: 'status',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: target.claimNumber,
      summary: pickLocalizedText(language, {
        fr: `Attachement ${target.claimNumber} → ${status}`,
        en: `Statement ${target.claimNumber} → ${status}`,
        ar: `كشف المقاول الفرعي ${target.claimNumber} → ${status}`,
      }),
      undo: () => {
        setSubStatements((prev) => prev.map((s) => (s.id === prevSnap.id ? cloneSnapshot(prevSnap) : s)));
        trackContractorWrite('btp_subcontract_claims', prevSnap.id, prevSnap.claimNumber, () =>
          contractorService.upsertSubcontractorStatement(withBranch(cloneSnapshot(prevSnap))),
          { emitPillToast: true }
        );
      },
      redo: () => {
        setSubStatements((prev) => prev.map((s) => (s.id === nextSnap.id ? cloneSnapshot(nextSnap) : s)));
        trackContractorWrite('btp_subcontract_claims', nextSnap.id, nextSnap.claimNumber, () =>
          contractorService.upsertSubcontractorStatement(cloneSnapshot(nextSnap)),
          { emitPillToast: true }
        );
      },
    });
    trackContractorWrite('btp_subcontract_claims', updated.id, updated.claimNumber, () =>
      contractorService.upsertSubcontractorStatement(updated),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const addDailyWorkerPayroll = (item: DailyWorkerPayrollRecord) => {
    const scoped = withBranch(item);
    const snap = cloneSnapshot(scoped);
    setDailyWorkerPayrolls((prev) => [scoped, ...prev]);
    const opId = generateIdempotencyKey('btp');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'construction_contractor',
      operationType: 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: scoped.workerName,
      summary: pickLocalizedText(language, {
        fr: `Paie ${scoped.workerName} enregistrée`,
        en: `Payroll ${scoped.workerName} recorded`,
        ar: `تم تسجيل أجر ${scoped.workerName}`,
      }),
      undo: () => {
        setDailyWorkerPayrolls((prev) => prev.filter((w) => w.id !== snap.id));
        trackContractorWrite('btp_daily_worker_payrolls', snap.id, snap.workerName, () =>
          contractorService.deleteDailyWorkerPayroll(snap.id, currentStaffId),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setDailyWorkerPayrolls((prev) => (prev.some((w) => w.id === re.id) ? prev : [re, ...prev]));
        trackContractorWrite('btp_daily_worker_payrolls', re.id, re.workerName, () =>
          syncCoordinator.restoreRow('btp_daily_worker_payrolls', re.id, currentStaffId).then(() => contractorService.upsertDailyWorkerPayroll(re)),
          { emitPillToast: true }
        );
      },
    });
    trackContractorWrite('btp_daily_worker_payrolls', scoped.id, scoped.workerName, () =>
      contractorService.upsertDailyWorkerPayroll(scoped),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const markDailyWorkerPayrollPaid = (id: string) => {
    const target = latestRef.current.dailyWorkerPayrolls.find((w) => w.id === id);
    if (!target || target.paidStatus === 'Paid') return;
    const prevSnap = cloneSnapshot(target);
    const updated = withBranch({ ...target, paidStatus: 'Paid' as const });
    const nextSnap = cloneSnapshot(updated);
    setDailyWorkerPayrolls((prev) => prev.map((w) => (w.id === id ? updated : w)));

    const totalGross = Math.max(0, Number(target.totalGrossDzd || 0));
    if (totalGross > 0) {
      const activeCurrency = (selectCurrentBusinessConfigFromState(getGlobalState())?.currency || 'DZD') as 'DZD';
      const today = new Date().toISOString().slice(0, 10);
      try {
        atriumActions.recordUnifiedPayment({
          sourceVertical: 'construction_contractor',
          partyName: target.workerName,
          method: 'cash',
          direction: 'outflow',
          amountDzd: totalGross,
          currency: activeCurrency,
          paymentDate: today,
          notes: `Paie journaliers ${target.workerName}`,
          idempotencyKey: `btp_payroll_pay_${target.id}`,
          skipRewardEvent: true,
          skipScfPosting: true,
        });
        const totalGrossC = dzdToCentimes(totalGross);
        atriumActions.postManualJournalEntry({
          journalCode: 'CA',
          entryDate: today,
          pieceRef: `PAIE-${target.id.slice(0, 8)}`,
          libelle: `Paie main d'œuvre chantier — ${target.workerName}`,
          sourceVertical: 'construction_contractor',
          sourceEventType: 'payroll_run',
          sourceDocId: target.id,
          idempotencyKey: `btp_payroll_scf_${target.id}`,
          currency: activeCurrency,
          fxRate: 1,
          lines: [
            { accountCode: '631000', accountLabel: `Rémunérations ${target.workerName}`, debitCentimes: totalGrossC, creditCentimes: 0 },
            { accountCode: '531000', accountLabel: `Caisse chantier — ${target.workerName}`, debitCentimes: 0, creditCentimes: totalGrossC },
          ],
          silentSuccessToast: true,
        });
      } catch {
        // Non-blocking fallback
      }
    }

    const opId = generateIdempotencyKey('btp');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'construction_contractor',
      operationType: 'status',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: target.workerName,
      summary: pickLocalizedText(language, {
        fr: `Paie ${target.workerName} payée`,
        en: `Payroll ${target.workerName} marked paid`,
        ar: `تم دفع أجر ${target.workerName}`,
      }),
      undo: () => {
        setDailyWorkerPayrolls((prev) => prev.map((w) => (w.id === prevSnap.id ? cloneSnapshot(prevSnap) : w)));
        trackContractorWrite('btp_daily_worker_payrolls', prevSnap.id, prevSnap.workerName, () =>
          contractorService.upsertDailyWorkerPayroll(withBranch(cloneSnapshot(prevSnap))),
          { emitPillToast: true }
        );
      },
      redo: () => {
        setDailyWorkerPayrolls((prev) => prev.map((w) => (w.id === nextSnap.id ? cloneSnapshot(nextSnap) : w)));
        trackContractorWrite('btp_daily_worker_payrolls', nextSnap.id, nextSnap.workerName, () =>
          contractorService.upsertDailyWorkerPayroll(cloneSnapshot(nextSnap)),
          { emitPillToast: true }
        );
      },
    });
    trackContractorWrite('btp_daily_worker_payrolls', updated.id, updated.workerName, () =>
      contractorService.upsertDailyWorkerPayroll(updated),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const addPlanningTask = (item: SitePlanningTask) => {
    const scoped = withBranch(item);
    const snap = cloneSnapshot(scoped);
    setPlanningTasks((prev) => [scoped, ...prev]);
    const opId = generateIdempotencyKey('btp');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'construction_contractor',
      operationType: 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: scoped.taskName,
      summary: pickLocalizedText(language, {
        fr: `Tâche planning ${scoped.taskName} ajoutée`,
        en: `Schedule task ${scoped.taskName} added`,
        ar: `تمت إضافة مهمة الجدول ${scoped.taskName}`,
      }),
      undo: () => {
        setPlanningTasks((prev) => prev.filter((t) => t.id !== snap.id));
        trackContractorWrite('btp_planning_tasks', snap.id, snap.taskName, () =>
          contractorService.deletePlanningTask(snap.id, currentStaffId),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setPlanningTasks((prev) => (prev.some((t) => t.id === re.id) ? prev : [re, ...prev]));
        trackContractorWrite('btp_planning_tasks', re.id, re.taskName, () =>
          syncCoordinator.restoreRow('btp_planning_tasks', re.id, currentStaffId).then(() => contractorService.upsertPlanningTask(re)),
          { emitPillToast: true }
        );
      },
    });
    trackContractorWrite('btp_planning_tasks', scoped.id, scoped.taskName, () =>
      contractorService.upsertPlanningTask(scoped),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const updatePlanningTaskProgress = (id: string, progressPercent: number, photoPath?: string) => {
    const target = latestRef.current.planningTasks.find((t) => t.id === id);
    if (!target) return;
    const prevSnap = cloneSnapshot(target);
    const clamped = Math.max(0, Math.min(100, progressPercent));
    const updated = withBranch({
      ...target,
      progressPercent: clamped,
      photoPath: photoPath ?? target.photoPath,
      status: clamped >= 100 ? ('Completed' as const) : clamped > 0 ? ('InProgress' as const) : ('Planned' as const),
    });
    const nextSnap = cloneSnapshot(updated);
    setPlanningTasks((prev) => prev.map((t) => (t.id === id ? updated : t)));
    const opId = generateIdempotencyKey('btp');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'construction_contractor',
      operationType: 'edit',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: target.taskName,
      summary: pickLocalizedText(language, {
        fr: `Avancement ${target.taskName} → ${clamped}%`,
        en: `Progress ${target.taskName} → ${clamped}%`,
        ar: `تقدم ${target.taskName} → ${clamped}%`,
      }),
      undo: () => {
        setPlanningTasks((prev) => prev.map((t) => (t.id === prevSnap.id ? cloneSnapshot(prevSnap) : t)));
        trackContractorWrite('btp_planning_tasks', prevSnap.id, prevSnap.taskName, () =>
          contractorService.upsertPlanningTask(withBranch(cloneSnapshot(prevSnap))),
          { emitPillToast: true }
        );
      },
      redo: () => {
        setPlanningTasks((prev) => prev.map((t) => (t.id === nextSnap.id ? cloneSnapshot(nextSnap) : t)));
        trackContractorWrite('btp_planning_tasks', nextSnap.id, nextSnap.taskName, () =>
          contractorService.upsertPlanningTask(cloneSnapshot(nextSnap)),
          { emitPillToast: true }
        );
      },
    });
    trackContractorWrite('btp_planning_tasks', updated.id, updated.taskName, () =>
      contractorService.upsertPlanningTask(updated),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const safetyIncidentsContract = useMemo(
    () =>
      createCollectionContract<SafetyIncidentRecord>({
        table: 'btp_safety_incidents',
        vertical: 'construction_contractor',
        getItems: () => latestRef.current.safetyIncidents,
        setItems: setSafetyIncidents,
        scope: {
          getBusinessId: () => activeBusinessId,
          getBranchId: () => activeBranchId,
          getLanguage: () => language,
          getActorStaffId: () => currentStaffId,
          scopeItem: (entry) => withBranch(entry),
        },
        remote: {
          upsert: (entry) => contractorService.upsertSafetyIncident(entry),
          softDelete: (id, actorId) =>
            contractorService.deleteSafetyIncident?.(id, actorId) ??
            syncCoordinator.softDeleteRow('btp_safety_incidents', id, actorId),
        },
      }),
    [activeBusinessId, activeBranchId, currentStaffId, language]
  );

  const addSafetyIncident = (item: SafetyIncidentRecord) => {
    void safetyIncidentsContract.create(item, {
      entityLabel: item.description || item.id,
      summary: {
        fr: `Incident HSE "${item.description || item.id}" enregistré`,
        en: `HSE incident "${item.description || item.id}" recorded`,
        ar: `تم تسجيل حادث السلامة "${item.description || item.id}"`,
      },
    });
  };

  const resolveSafetyIncident = (id: string, correctiveAction?: string) => {
    const target = latestRef.current.safetyIncidents.find((i) => i.id === id);
    if (!target) return;
    void safetyIncidentsContract.update(
      id,
      {
        correctiveAction: correctiveAction || target.correctiveAction,
        status: 'Resolved' as const,
      },
      {
        entityLabel: target.description || id,
        summary: {
          fr: `Incident HSE "${target.description || id}" résolu`,
          en: `HSE incident "${target.description || id}" resolved`,
          ar: `تمت معالجة حادث السلامة "${target.description || id}"`,
        },
      }
    );
  };

  const addCacobatphDossier = (item: CacobatphDossierRecord) => {
    const scoped = withBranch(item);
    const snap = cloneSnapshot(scoped);
    setCacobatphDossiers((prev) => [scoped, ...prev]);
    const opId = generateIdempotencyKey('btp');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'construction_contractor',
      operationType: 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: scoped.periodLabel,
      summary: pickLocalizedText(language, {
        fr: `Dossier CACOBATPH ${scoped.periodLabel} créé`,
        en: `CACOBATPH dossier ${scoped.periodLabel} created`,
        ar: `تم إنشاء ملف كاكوبات ${scoped.periodLabel}`,
      }),
      undo: () => {
        setCacobatphDossiers((prev) => prev.filter((c) => c.id !== snap.id));
        trackContractorWrite('btp_cacobatph_dossiers', snap.id, snap.periodLabel, () =>
          contractorService.deleteCacobatphDossier(snap.id, currentStaffId),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setCacobatphDossiers((prev) => (prev.some((c) => c.id === re.id) ? prev : [re, ...prev]));
        trackContractorWrite('btp_cacobatph_dossiers', re.id, re.periodLabel, () =>
          syncCoordinator.restoreRow('btp_cacobatph_dossiers', re.id, currentStaffId).then(() => contractorService.upsertCacobatphDossier(re)),
          { emitPillToast: true }
        );
      },
    });
    trackContractorWrite('btp_cacobatph_dossiers', scoped.id, scoped.periodLabel, () =>
      contractorService.upsertCacobatphDossier(scoped),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const updateCacobatphDossierStatus = (id: string, status: CacobatphDossierRecord['status']) => {
    const target = latestRef.current.cacobatphDossiers.find((d) => d.id === id);
    if (!target) return;
    const prevSnap = cloneSnapshot(target);
    const updated = withBranch({ ...target, status });
    const nextSnap = cloneSnapshot(updated);
    setCacobatphDossiers((prev) => prev.map((d) => (d.id === id ? updated : d)));
    const opId = generateIdempotencyKey('btp');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'construction_contractor',
      operationType: 'status',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: target.periodLabel,
      summary: pickLocalizedText(language, {
        fr: `Dossier CACOBATPH ${target.periodLabel} → ${status}`,
        en: `CACOBATPH dossier ${target.periodLabel} → ${status}`,
        ar: `ملف كاكوبات ${target.periodLabel} → ${status}`,
      }),
      undo: () => {
        setCacobatphDossiers((prev) => prev.map((d) => (d.id === prevSnap.id ? cloneSnapshot(prevSnap) : d)));
        trackContractorWrite('btp_cacobatph_dossiers', prevSnap.id, prevSnap.periodLabel, () =>
          contractorService.upsertCacobatphDossier(withBranch(cloneSnapshot(prevSnap))),
          { emitPillToast: true }
        );
      },
      redo: () => {
        setCacobatphDossiers((prev) => prev.map((d) => (d.id === nextSnap.id ? cloneSnapshot(nextSnap) : d)));
        trackContractorWrite('btp_cacobatph_dossiers', nextSnap.id, nextSnap.periodLabel, () =>
          contractorService.upsertCacobatphDossier(cloneSnapshot(nextSnap)),
          { emitPillToast: true }
        );
      },
    });
    trackContractorWrite('btp_cacobatph_dossiers', updated.id, updated.periodLabel, () =>
      contractorService.upsertCacobatphDossier(updated),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const addQuickQuote = (item: ContractorQuickQuote) => {
    const scoped = withBranch(item);
    const snap = cloneSnapshot(scoped);
    setQuickQuotes((prev) => [scoped, ...prev]);
    const opId = generateIdempotencyKey('btp');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'construction_contractor',
      operationType: 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: scoped.quoteNumber,
      summary: pickLocalizedText(language, {
        fr: `Devis express ${scoped.quoteNumber} créé`,
        en: `Quick quote ${scoped.quoteNumber} created`,
        ar: `تم إنشاء عرض السعر ${scoped.quoteNumber}`,
      }),
      undo: () => {
        setQuickQuotes((prev) => prev.filter((q) => q.id !== snap.id));
        trackContractorWrite('btp_quick_quotes', snap.id, snap.quoteNumber, () =>
          contractorService.deleteQuickQuote(snap.id, currentStaffId),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setQuickQuotes((prev) => (prev.some((q) => q.id === re.id) ? prev : [re, ...prev]));
        trackContractorWrite('btp_quick_quotes', re.id, re.quoteNumber, () =>
          syncCoordinator.restoreRow('btp_quick_quotes', re.id, currentStaffId).then(() => contractorService.upsertQuickQuote(re)),
          { emitPillToast: true }
        );
      },
    });
    trackContractorWrite('btp_quick_quotes', scoped.id, scoped.quoteNumber, () =>
      contractorService.upsertQuickQuote(scoped),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const updateQuickQuoteStatus = (id: string, status: ContractorQuickQuote['status']) => {
    const target = latestRef.current.quickQuotes.find((q) => q.id === id);
    if (!target) return;
    const prevSnap = cloneSnapshot(target);
    const updated = withBranch({ ...target, status });
    const nextSnap = cloneSnapshot(updated);
    setQuickQuotes((prev) => prev.map((q) => (q.id === id ? updated : q)));
    const opId = generateIdempotencyKey('btp');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'construction_contractor',
      operationType: 'status',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: target.quoteNumber,
      summary: pickLocalizedText(language, {
        fr: `Devis ${target.quoteNumber} → ${status}`,
        en: `Quick quote ${target.quoteNumber} → ${status}`,
        ar: `عرض السعر ${target.quoteNumber} → ${status}`,
      }),
      undo: () => {
        setQuickQuotes((prev) => prev.map((q) => (q.id === prevSnap.id ? cloneSnapshot(prevSnap) : q)));
        trackContractorWrite('btp_quick_quotes', prevSnap.id, prevSnap.quoteNumber, () =>
          contractorService.upsertQuickQuote(withBranch(cloneSnapshot(prevSnap))),
          { emitPillToast: true }
        );
      },
      redo: () => {
        setQuickQuotes((prev) => prev.map((q) => (q.id === nextSnap.id ? cloneSnapshot(nextSnap) : q)));
        trackContractorWrite('btp_quick_quotes', nextSnap.id, nextSnap.quoteNumber, () =>
          contractorService.upsertQuickQuote(cloneSnapshot(nextSnap)),
          { emitPillToast: true }
        );
      },
    });
    trackContractorWrite('btp_quick_quotes', updated.id, updated.quoteNumber, () =>
      contractorService.upsertQuickQuote(updated),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const addSubcontractor = (sub: SubcontractorAgreement) => {
    const scoped = withBranch(sub);
    const snap = cloneSnapshot(scoped);
    setSubcontractors((prev) => [scoped, ...prev]);

    const opId = generateIdempotencyKey('btp');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'construction_contractor',
      operationType: 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: scoped.subcontractorName,
      summary: pickLocalizedText(language, {
        fr: `Sous-traitant ${scoped.subcontractorName} ajouté`,
        en: `Subcontractor ${scoped.subcontractorName} added`,
        ar: `تمت إضافة المقاول الفرعي ${scoped.subcontractorName}`,
      }),
      undo: () => {
        setSubcontractors((prev) => prev.filter((s) => s.id !== snap.id));
        trackContractorWrite('btp_subcontractors', snap.id, snap.subcontractorName, () =>
          contractorService.deleteSubcontractor(snap.id, currentStaffId),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setSubcontractors((prev) => (prev.some((s) => s.id === re.id) ? prev : [re, ...prev]));
        trackContractorWrite('btp_subcontractors', re.id, re.subcontractorName, () =>
          syncCoordinator
            .restoreRow('btp_subcontractors', re.id, currentStaffId)
            .then(() => contractorService.upsertSubcontractor(re)),
          { emitPillToast: true }
        );
      },
    });
    trackContractorWrite('btp_subcontractors', scoped.id, scoped.subcontractorName, () =>
      contractorService.upsertSubcontractor(scoped),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const addEquipmentLog = (log: EquipmentLogRecord) => {
    const scoped = withBranch(log);
    const snap = cloneSnapshot(scoped);
    setEquipmentLogs((prev) => [scoped, ...prev]);

    const opId = generateIdempotencyKey('btp');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'construction_contractor',
      operationType: 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: scoped.equipmentName,
      summary: pickLocalizedText(language, {
        fr: `Pointage engin ${scoped.equipmentName} enregistré`,
        en: `Equipment log ${scoped.equipmentName} recorded`,
        ar: `تم تسجيل سجل المعدة ${scoped.equipmentName}`,
      }),
      undo: () => {
        setEquipmentLogs((prev) => prev.filter((e) => e.id !== snap.id));
        trackContractorWrite('btp_equipment', snap.id, snap.equipmentName, () =>
          contractorService.deleteEquipmentLog(snap.id, currentStaffId),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setEquipmentLogs((prev) => (prev.some((e) => e.id === re.id) ? prev : [re, ...prev]));
        trackContractorWrite('btp_equipment', re.id, re.equipmentName, () =>
          syncCoordinator
            .restoreRow('btp_equipment', re.id, currentStaffId)
            .then(() => contractorService.upsertEquipmentLog(re)),
          { emitPillToast: true }
        );
      },
    });
    trackContractorWrite('btp_equipment', scoped.id, scoped.equipmentName, () =>
      contractorService.upsertEquipmentLog(scoped),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const deleteDailyLog = (id: string) => {
    const idx = latestRef.current.dailyLogs.findIndex((l) => l.id === id);
    const existing = idx >= 0 ? cloneSnapshot(latestRef.current.dailyLogs[idx]) : null;
    setDailyLogs((prev) => prev.filter((l) => l.id !== id));
    const opId = generateIdempotencyKey('btp');
    let undoEntryId: string | undefined;
    if (existing) {
      const undoEntry = registerUndoEntry({
        opId,
        syncStatus: 'saving',
        vertical: 'construction_contractor',
        operationType: 'delete',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: existing.date || existing.logDate,
        summary: pickLocalizedText(language, {
          fr: `Journal chantier ${existing.date || existing.id} supprimé`,
          en: `Site log ${existing.date || existing.id} deleted`,
          ar: `تم حذف يومية الورشة ${existing.date || existing.id}`,
        }),
        undo: () => {
          restoreAt(setDailyLogs, existing, idx);
          trackContractorWrite('btp_daily_logs', existing.id, existing.date || existing.id, () =>
            syncCoordinator.restoreRow('btp_daily_logs', existing.id, currentStaffId).then(() => contractorService.upsertDailyLog(withBranch(cloneSnapshot(existing)))),
            { emitPillToast: true }
          );
        },
        redo: () => {
          setDailyLogs((prev) => prev.filter((l) => l.id !== existing.id));
          trackContractorWrite('btp_daily_logs', existing.id, existing.date || existing.id, () =>
            contractorService.deleteDailyLog(existing.id, currentStaffId),
            { emitPillToast: true }
          );
        },
      });
      undoEntryId = undoEntry?.id;
    }
    trackContractorWrite('btp_daily_logs', id, existing?.date || id, () =>
      contractorService.deleteDailyLog(id, currentStaffId),
      undoEntryId ? { opId, undoEntryId } : { emitPillToast: true }
    );
  };

  const deleteDgp = (id: string) => {
    const idx = latestRef.current.dgps.findIndex((d) => d.id === id);
    const existing = idx >= 0 ? cloneSnapshot(latestRef.current.dgps[idx]) : null;
    setDgps((prev) => prev.filter((d) => d.id !== id));
    const opId = generateIdempotencyKey('btp');
    let undoEntryId: string | undefined;
    if (existing) {
      const undoEntry = registerUndoEntry({
        opId,
        syncStatus: 'saving',
        vertical: 'construction_contractor',
        operationType: 'delete',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: existing.dgpNumber,
        summary: pickLocalizedText(language, {
          fr: `Décompte ${existing.dgpNumber} supprimé`,
          en: `Progress billing ${existing.dgpNumber} deleted`,
          ar: `تم حذف الكشف ${existing.dgpNumber}`,
        }),
        undo: () => {
          restoreAt(setDgps, existing, idx);
          trackContractorWrite('btp_decomptes', existing.id, existing.dgpNumber, () =>
            syncCoordinator.restoreRow('btp_decomptes', existing.id, currentStaffId).then(() => contractorService.upsertDgp(withBranch(cloneSnapshot(existing)))),
            { emitPillToast: true }
          );
        },
        redo: () => {
          setDgps((prev) => prev.filter((d) => d.id !== existing.id));
          trackContractorWrite('btp_decomptes', existing.id, existing.dgpNumber, () =>
            contractorService.deleteDgp(existing.id, currentStaffId),
            { emitPillToast: true }
          );
        },
      });
      undoEntryId = undoEntry?.id;
    }
    trackContractorWrite('btp_decomptes', id, existing?.dgpNumber || id, () =>
      contractorService.deleteDgp(id, currentStaffId),
      undoEntryId ? { opId, undoEntryId } : { emitPillToast: true }
    );
  };

  const deleteServiceOrder = (id: string) => {
    const idx = latestRef.current.serviceOrders.findIndex((o) => o.id === id);
    const existing = idx >= 0 ? cloneSnapshot(latestRef.current.serviceOrders[idx]) : null;
    setServiceOrders((prev) => prev.filter((o) => o.id !== id));
    const opId = generateIdempotencyKey('btp');
    let undoEntryId: string | undefined;
    if (existing) {
      const undoEntry = registerUndoEntry({
        opId,
        syncStatus: 'saving',
        vertical: 'construction_contractor',
        operationType: 'delete',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: existing.osNumber,
        summary: pickLocalizedText(language, {
          fr: `Ordre de service ${existing.osNumber} supprimé`,
          en: `Service order ${existing.osNumber} deleted`,
          ar: `تم حذف أمر الخدمة ${existing.osNumber}`,
        }),
        undo: () => {
          restoreAt(setServiceOrders, existing, idx);
          trackContractorWrite('btp_daily_logs', existing.id, existing.osNumber, () =>
            syncCoordinator.restoreRow('btp_daily_logs', `os_${existing.id}`, currentStaffId).then(() => contractorService.upsertServiceOrder(withBranch(cloneSnapshot(existing)))),
            { emitPillToast: true }
          );
        },
        redo: () => {
          setServiceOrders((prev) => prev.filter((o) => o.id !== existing.id));
          trackContractorWrite('btp_daily_logs', existing.id, existing.osNumber, () =>
            contractorService.deleteServiceOrder(existing.id, currentStaffId),
            { emitPillToast: true }
          );
        },
      });
      undoEntryId = undoEntry?.id;
    }
    trackContractorWrite('btp_daily_logs', id, existing?.osNumber || id, () =>
      contractorService.deleteServiceOrder(id, currentStaffId),
      undoEntryId ? { opId, undoEntryId } : { emitPillToast: true }
    );
  };

  const deleteConcretePour = (id: string) => {
    const idx = latestRef.current.concretePours.findIndex((c) => c.id === id);
    const existing = idx >= 0 ? cloneSnapshot(latestRef.current.concretePours[idx]) : null;
    setConcretePours((prev) => prev.filter((c) => c.id !== id));
    const opId = generateIdempotencyKey('btp');
    let undoEntryId: string | undefined;
    if (existing) {
      const undoEntry = registerUndoEntry({
        opId,
        syncStatus: 'saving',
        vertical: 'construction_contractor',
        operationType: 'delete',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: existing.elementPoured,
        summary: pickLocalizedText(language, {
          fr: `Coulage béton ${existing.elementPoured} supprimé`,
          en: `Concrete pour ${existing.elementPoured} deleted`,
          ar: `تم حذف صب الخرسانة ${existing.elementPoured}`,
        }),
        undo: () => {
          restoreAt(setConcretePours, existing, idx);
          trackContractorWrite('btp_concrete_pours', existing.id, existing.elementPoured, () =>
            syncCoordinator.restoreRow('btp_concrete_pours', existing.id, currentStaffId).then(() => contractorService.upsertConcretePour(withBranch(cloneSnapshot(existing)))),
            { emitPillToast: true }
          );
        },
        redo: () => {
          setConcretePours((prev) => prev.filter((c) => c.id !== existing.id));
          trackContractorWrite('btp_concrete_pours', existing.id, existing.elementPoured, () =>
            contractorService.deleteConcretePour(existing.id, currentStaffId),
            { emitPillToast: true }
          );
        },
      });
      undoEntryId = undoEntry?.id;
    }
    trackContractorWrite('btp_concrete_pours', id, existing?.elementPoured || id, () =>
      contractorService.deleteConcretePour(id, currentStaffId),
      undoEntryId ? { opId, undoEntryId } : { emitPillToast: true }
    );
  };

  const deleteSubcontractor = (id: string) => {
    const idx = latestRef.current.subcontractors.findIndex((s) => s.id === id);
    const existing = idx >= 0 ? cloneSnapshot(latestRef.current.subcontractors[idx]) : null;
    setSubcontractors((prev) => prev.filter((s) => s.id !== id));
    const opId = generateIdempotencyKey('btp');
    let undoEntryId: string | undefined;
    if (existing) {
      const undoEntry = registerUndoEntry({
        opId,
        syncStatus: 'saving',
        vertical: 'construction_contractor',
        operationType: 'delete',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: existing.subcontractorName,
        summary: pickLocalizedText(language, {
          fr: `Sous-traitant ${existing.subcontractorName} supprimé`,
          en: `Subcontractor ${existing.subcontractorName} deleted`,
          ar: `تم حذف المقاول الفرعي ${existing.subcontractorName}`,
        }),
        undo: () => {
          restoreAt(setSubcontractors, existing, idx);
          trackContractorWrite('btp_subcontractors', existing.id, existing.subcontractorName, () =>
            syncCoordinator.restoreRow('btp_subcontractors', existing.id, currentStaffId).then(() => contractorService.upsertSubcontractor(withBranch(cloneSnapshot(existing)))),
            { emitPillToast: true }
          );
        },
        redo: () => {
          setSubcontractors((prev) => prev.filter((s) => s.id !== existing.id));
          trackContractorWrite('btp_subcontractors', existing.id, existing.subcontractorName, () =>
            contractorService.deleteSubcontractor(existing.id, currentStaffId),
            { emitPillToast: true }
          );
        },
      });
      undoEntryId = undoEntry?.id;
    }
    trackContractorWrite('btp_subcontractors', id, existing?.subcontractorName || id, () =>
      contractorService.deleteSubcontractor(id, currentStaffId),
      undoEntryId ? { opId, undoEntryId } : { emitPillToast: true }
    );
  };

  const deleteEquipmentLog = (id: string) => {
    const idx = latestRef.current.equipmentLogs.findIndex((e) => e.id === id);
    const existing = idx >= 0 ? cloneSnapshot(latestRef.current.equipmentLogs[idx]) : null;
    setEquipmentLogs((prev) => prev.filter((e) => e.id !== id));
    const opId = generateIdempotencyKey('btp');
    let undoEntryId: string | undefined;
    if (existing) {
      const undoEntry = registerUndoEntry({
        opId,
        syncStatus: 'saving',
        vertical: 'construction_contractor',
        operationType: 'delete',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: existing.equipmentName,
        summary: pickLocalizedText(language, {
          fr: `Pointage ${existing.equipmentName} supprimé`,
          en: `Equipment log ${existing.equipmentName} deleted`,
          ar: `تم حذف سجل المعدة ${existing.equipmentName}`,
        }),
        undo: () => {
          restoreAt(setEquipmentLogs, existing, idx);
          trackContractorWrite('btp_equipment', existing.id, existing.equipmentName, () =>
            syncCoordinator.restoreRow('btp_equipment', existing.id, currentStaffId).then(() => contractorService.upsertEquipmentLog(withBranch(cloneSnapshot(existing)))),
            { emitPillToast: true }
          );
        },
        redo: () => {
          setEquipmentLogs((prev) => prev.filter((e) => e.id !== existing.id));
          trackContractorWrite('btp_equipment', existing.id, existing.equipmentName, () =>
            contractorService.deleteEquipmentLog(existing.id, currentStaffId),
            { emitPillToast: true }
          );
        },
      });
      undoEntryId = undoEntry?.id;
    }
    trackContractorWrite('btp_equipment', id, existing?.equipmentName || id, () =>
      contractorService.deleteEquipmentLog(id, currentStaffId),
      undoEntryId ? { opId, undoEntryId } : { emitPillToast: true }
    );
  };

  const deleteAvenant = (id: string) => {
    const idx = latestRef.current.avenants.findIndex((a) => a.id === id);
    const existing = idx >= 0 ? cloneSnapshot(latestRef.current.avenants[idx]) : null;
    setAvenants((prev) => prev.filter((a) => a.id !== id));
    const opId = generateIdempotencyKey('btp');
    let undoEntryId: string | undefined;
    if (existing) {
      const undoEntry = registerUndoEntry({
        opId,
        syncStatus: 'saving',
        vertical: 'construction_contractor',
        operationType: 'delete',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: existing.avenantNumber,
        summary: pickLocalizedText(language, {
          fr: `Avenant ${existing.avenantNumber} supprimé`,
          en: `Amendment ${existing.avenantNumber} deleted`,
          ar: `تم حذف الملحق ${existing.avenantNumber}`,
        }),
        undo: () => {
          restoreAt(setAvenants, existing, idx);
          trackContractorWrite('btp_avenants', existing.id, existing.avenantNumber, () =>
            syncCoordinator.restoreRow('btp_avenants', existing.id, currentStaffId).then(() => contractorService.upsertAvenant(withBranch(cloneSnapshot(existing)))),
            { emitPillToast: true }
          );
        },
        redo: () => {
          setAvenants((prev) => prev.filter((a) => a.id !== existing.id));
          trackContractorWrite('btp_avenants', existing.id, existing.avenantNumber, () =>
            contractorService.deleteAvenant(existing.id, currentStaffId),
            { emitPillToast: true }
          );
        },
      });
      undoEntryId = undoEntry?.id;
    }
    trackContractorWrite('btp_avenants', id, existing?.avenantNumber || id, () =>
      contractorService.deleteAvenant(id, currentStaffId),
      undoEntryId ? { opId, undoEntryId } : { emitPillToast: true }
    );
  };

  const deleteTender = (id: string) => {
    const idx = latestRef.current.tenders.findIndex((t) => t.id === id);
    const existing = idx >= 0 ? cloneSnapshot(latestRef.current.tenders[idx]) : null;
    setTenders((prev) => prev.filter((t) => t.id !== id));
    const opId = generateIdempotencyKey('btp');
    let undoEntryId: string | undefined;
    if (existing) {
      const undoEntry = registerUndoEntry({
        opId,
        syncStatus: 'saving',
        vertical: 'construction_contractor',
        operationType: 'delete',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: existing.tenderNumber,
        summary: pickLocalizedText(language, {
          fr: `Appel d'offres ${existing.tenderNumber} supprimé`,
          en: `Tender ${existing.tenderNumber} deleted`,
          ar: `تم حذف المناقصة ${existing.tenderNumber}`,
        }),
        undo: () => {
          restoreAt(setTenders, existing, idx);
          trackContractorWrite('btp_tenders', existing.id, existing.tenderNumber, () =>
            syncCoordinator.restoreRow('btp_tenders', existing.id, currentStaffId).then(() => contractorService.upsertTender(withBranch(cloneSnapshot(existing)))),
            { emitPillToast: true }
          );
        },
        redo: () => {
          setTenders((prev) => prev.filter((t) => t.id !== existing.id));
          trackContractorWrite('btp_tenders', existing.id, existing.tenderNumber, () =>
            contractorService.deleteTender(existing.id, currentStaffId),
            { emitPillToast: true }
          );
        },
      });
      undoEntryId = undoEntry?.id;
    }
    trackContractorWrite('btp_tenders', id, existing?.tenderNumber || id, () =>
      contractorService.deleteTender(id, currentStaffId),
      undoEntryId ? { opId, undoEntryId } : { emitPillToast: true }
    );
  };

  const deleteBankGuarantee = (id: string) => {
    const idx = latestRef.current.bankGuarantees.findIndex((g) => g.id === id);
    const existing = idx >= 0 ? cloneSnapshot(latestRef.current.bankGuarantees[idx]) : null;
    setBankGuarantees((prev) => prev.filter((g) => g.id !== id));
    const opId = generateIdempotencyKey('btp');
    let undoEntryId: string | undefined;
    if (existing) {
      const undoEntry = registerUndoEntry({
        opId,
        syncStatus: 'saving',
        vertical: 'construction_contractor',
        operationType: 'delete',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: existing.guaranteeNumber,
        summary: pickLocalizedText(language, {
          fr: `Caution ${existing.guaranteeNumber} supprimée`,
          en: `Bank guarantee ${existing.guaranteeNumber} deleted`,
          ar: `تم حذف الكفالة ${existing.guaranteeNumber}`,
        }),
        undo: () => {
          restoreAt(setBankGuarantees, existing, idx);
          trackContractorWrite('btp_bank_guarantees', existing.id, existing.guaranteeNumber, () =>
            syncCoordinator.restoreRow('btp_bank_guarantees', existing.id, currentStaffId).then(() => contractorService.upsertBankGuarantee(withBranch(cloneSnapshot(existing)))),
            { emitPillToast: true }
          );
        },
        redo: () => {
          setBankGuarantees((prev) => prev.filter((g) => g.id !== existing.id));
          trackContractorWrite('btp_bank_guarantees', existing.id, existing.guaranteeNumber, () =>
            contractorService.deleteBankGuarantee(existing.id, currentStaffId),
            { emitPillToast: true }
          );
        },
      });
      undoEntryId = undoEntry?.id;
    }
    trackContractorWrite('btp_bank_guarantees', id, existing?.guaranteeNumber || id, () =>
      contractorService.deleteBankGuarantee(id, currentStaffId),
      undoEntryId ? { opId, undoEntryId } : { emitPillToast: true }
    );
  };

  const deleteSiteMaterial = (id: string) => {
    const idx = latestRef.current.siteMaterials.findIndex((m) => m.id === id);
    const existing = idx >= 0 ? cloneSnapshot(latestRef.current.siteMaterials[idx]) : null;
    setSiteMaterials((prev) => prev.filter((m) => m.id !== id));
    const opId = generateIdempotencyKey('btp');
    let undoEntryId: string | undefined;
    if (existing) {
      const undoEntry = registerUndoEntry({
        opId,
        syncStatus: 'saving',
        vertical: 'construction_contractor',
        operationType: 'delete',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: existing.name,
        summary: pickLocalizedText(language, {
          fr: `Matériau ${existing.name} supprimé`,
          en: `Material ${existing.name} deleted`,
          ar: `تم حذف المادة ${existing.name}`,
        }),
        undo: () => {
          restoreAt(setSiteMaterials, existing, idx);
          trackContractorWrite('btp_materials', existing.id, existing.name, () =>
            syncCoordinator.restoreRow('btp_materials', existing.id, currentStaffId).then(() => contractorService.upsertSiteMaterial(withBranch(cloneSnapshot(existing)))),
            { emitPillToast: true }
          );
        },
        redo: () => {
          setSiteMaterials((prev) => prev.filter((m) => m.id !== existing.id));
          trackContractorWrite('btp_materials', existing.id, existing.name, () =>
            contractorService.deleteSiteMaterial(existing.id, currentStaffId),
            { emitPillToast: true }
          );
        },
      });
      undoEntryId = undoEntry?.id;
    }
    trackContractorWrite('btp_materials', id, existing?.name || id, () =>
      contractorService.deleteSiteMaterial(id, currentStaffId),
      undoEntryId ? { opId, undoEntryId } : { emitPillToast: true }
    );
  };

  const deleteMaterialRequisition = (id: string) => {
    const idx = latestRef.current.materialRequisitions.findIndex((r) => r.id === id);
    const existing = idx >= 0 ? cloneSnapshot(latestRef.current.materialRequisitions[idx]) : null;
    setMaterialRequisitions((prev) => prev.filter((r) => r.id !== id));
    const opId = generateIdempotencyKey('btp');
    let undoEntryId: string | undefined;
    if (existing) {
      const undoEntry = registerUndoEntry({
        opId,
        syncStatus: 'saving',
        vertical: 'construction_contractor',
        operationType: 'delete',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: existing.reqNumber,
        summary: pickLocalizedText(language, {
          fr: `Réquisition ${existing.reqNumber} supprimée`,
          en: `Requisition ${existing.reqNumber} deleted`,
          ar: `تم حذف طلب المواد ${existing.reqNumber}`,
        }),
        undo: () => {
          restoreAt(setMaterialRequisitions, existing, idx);
          trackContractorWrite('btp_material_requisitions', existing.id, existing.reqNumber, () =>
            syncCoordinator.restoreRow('btp_material_requisitions', existing.id, currentStaffId).then(() => contractorService.upsertMaterialRequisition(withBranch(cloneSnapshot(existing)))),
            { emitPillToast: true }
          );
        },
        redo: () => {
          setMaterialRequisitions((prev) => prev.filter((r) => r.id !== existing.id));
          trackContractorWrite('btp_material_requisitions', existing.id, existing.reqNumber, () =>
            contractorService.deleteMaterialRequisition(existing.id, currentStaffId),
            { emitPillToast: true }
          );
        },
      });
      undoEntryId = undoEntry?.id;
    }
    trackContractorWrite('btp_material_requisitions', id, existing?.reqNumber || id, () =>
      contractorService.deleteMaterialRequisition(id, currentStaffId),
      undoEntryId ? { opId, undoEntryId } : { emitPillToast: true }
    );
  };

  const deleteSubcontractorStatement = (id: string) => {
    const idx = latestRef.current.subStatements.findIndex((s) => s.id === id);
    const existing = idx >= 0 ? cloneSnapshot(latestRef.current.subStatements[idx]) : null;
    setSubStatements((prev) => prev.filter((s) => s.id !== id));
    const opId = generateIdempotencyKey('btp');
    let undoEntryId: string | undefined;
    if (existing) {
      const undoEntry = registerUndoEntry({
        opId,
        syncStatus: 'saving',
        vertical: 'construction_contractor',
        operationType: 'delete',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: existing.claimNumber,
        summary: pickLocalizedText(language, {
          fr: `Attachement ${existing.claimNumber} supprimé`,
          en: `Statement ${existing.claimNumber} deleted`,
          ar: `تم حذف كشف المقاول الفرعي ${existing.claimNumber}`,
        }),
        undo: () => {
          restoreAt(setSubStatements, existing, idx);
          trackContractorWrite('btp_subcontract_claims', existing.id, existing.claimNumber, () =>
            syncCoordinator.restoreRow('btp_subcontract_claims', existing.id, currentStaffId).then(() => contractorService.upsertSubcontractorStatement(withBranch(cloneSnapshot(existing)))),
            { emitPillToast: true }
          );
        },
        redo: () => {
          setSubStatements((prev) => prev.filter((s) => s.id !== existing.id));
          trackContractorWrite('btp_subcontract_claims', existing.id, existing.claimNumber, () =>
            contractorService.deleteSubcontractorStatement(existing.id, currentStaffId),
            { emitPillToast: true }
          );
        },
      });
      undoEntryId = undoEntry?.id;
    }
    trackContractorWrite('btp_subcontract_claims', id, existing?.claimNumber || id, () =>
      contractorService.deleteSubcontractorStatement(id, currentStaffId),
      undoEntryId ? { opId, undoEntryId } : { emitPillToast: true }
    );
  };

  const deleteDailyWorkerPayroll = (id: string) => {
    const idx = latestRef.current.dailyWorkerPayrolls.findIndex((w) => w.id === id);
    const existing = idx >= 0 ? cloneSnapshot(latestRef.current.dailyWorkerPayrolls[idx]) : null;
    setDailyWorkerPayrolls((prev) => prev.filter((w) => w.id !== id));
    const opId = generateIdempotencyKey('btp');
    let undoEntryId: string | undefined;
    if (existing) {
      const undoEntry = registerUndoEntry({
        opId,
        syncStatus: 'saving',
        vertical: 'construction_contractor',
        operationType: 'delete',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: existing.workerName,
        summary: pickLocalizedText(language, {
          fr: `Paie ${existing.workerName} supprimée`,
          en: `Payroll ${existing.workerName} deleted`,
          ar: `تم حذف أجر ${existing.workerName}`,
        }),
        undo: () => {
          restoreAt(setDailyWorkerPayrolls, existing, idx);
          trackContractorWrite('btp_daily_worker_payrolls', existing.id, existing.workerName, () =>
            syncCoordinator.restoreRow('btp_daily_worker_payrolls', existing.id, currentStaffId).then(() => contractorService.upsertDailyWorkerPayroll(withBranch(cloneSnapshot(existing)))),
            { emitPillToast: true }
          );
        },
        redo: () => {
          setDailyWorkerPayrolls((prev) => prev.filter((w) => w.id !== existing.id));
          trackContractorWrite('btp_daily_worker_payrolls', existing.id, existing.workerName, () =>
            contractorService.deleteDailyWorkerPayroll(existing.id, currentStaffId),
            { emitPillToast: true }
          );
        },
      });
      undoEntryId = undoEntry?.id;
    }
    trackContractorWrite('btp_daily_worker_payrolls', id, existing?.workerName || id, () =>
      contractorService.deleteDailyWorkerPayroll(id, currentStaffId),
      undoEntryId ? { opId, undoEntryId } : { emitPillToast: true }
    );
  };

  const deletePlanningTask = (id: string) => {
    const idx = latestRef.current.planningTasks.findIndex((t) => t.id === id);
    const existing = idx >= 0 ? cloneSnapshot(latestRef.current.planningTasks[idx]) : null;
    setPlanningTasks((prev) => prev.filter((t) => t.id !== id));
    const opId = generateIdempotencyKey('btp');
    let undoEntryId: string | undefined;
    if (existing) {
      const undoEntry = registerUndoEntry({
        opId,
        syncStatus: 'saving',
        vertical: 'construction_contractor',
        operationType: 'delete',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: existing.taskName,
        summary: pickLocalizedText(language, {
          fr: `Tâche ${existing.taskName} supprimée`,
          en: `Schedule task ${existing.taskName} deleted`,
          ar: `تم حذف المهمة ${existing.taskName}`,
        }),
        undo: () => {
          restoreAt(setPlanningTasks, existing, idx);
          trackContractorWrite('btp_planning_tasks', existing.id, existing.taskName, () =>
            syncCoordinator.restoreRow('btp_planning_tasks', existing.id, currentStaffId).then(() => contractorService.upsertPlanningTask(withBranch(cloneSnapshot(existing)))),
            { emitPillToast: true }
          );
        },
        redo: () => {
          setPlanningTasks((prev) => prev.filter((t) => t.id !== existing.id));
          trackContractorWrite('btp_planning_tasks', existing.id, existing.taskName, () =>
            contractorService.deletePlanningTask(existing.id, currentStaffId),
            { emitPillToast: true }
          );
        },
      });
      undoEntryId = undoEntry?.id;
    }
    trackContractorWrite('btp_planning_tasks', id, existing?.taskName || id, () =>
      contractorService.deletePlanningTask(id, currentStaffId),
      undoEntryId ? { opId, undoEntryId } : { emitPillToast: true }
    );
  };

  const deleteSafetyIncident = (id: string) => {
    const target = latestRef.current.safetyIncidents.find((i) => i.id === id);
    void safetyIncidentsContract.delete(id, {
      entityLabel: target?.description || id,
      summary: {
        fr: `Incident HSE "${target?.description || id}" supprimé`,
        en: `HSE incident "${target?.description || id}" deleted`,
        ar: `تم حذف حادث السلامة "${target?.description || id}"`,
      },
    });
  };

  const deleteCacobatphDossier = (id: string) => {
    const idx = latestRef.current.cacobatphDossiers.findIndex((d) => d.id === id);
    const existing = idx >= 0 ? cloneSnapshot(latestRef.current.cacobatphDossiers[idx]) : null;
    setCacobatphDossiers((prev) => prev.filter((d) => d.id !== id));
    const opId = generateIdempotencyKey('btp');
    let undoEntryId: string | undefined;
    if (existing) {
      const undoEntry = registerUndoEntry({
        opId,
        syncStatus: 'saving',
        vertical: 'construction_contractor',
        operationType: 'delete',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: existing.periodLabel,
        summary: pickLocalizedText(language, {
          fr: `Dossier CACOBATPH ${existing.periodLabel} supprimé`,
          en: `CACOBATPH dossier ${existing.periodLabel} deleted`,
          ar: `تم حذف ملف كاكوبات ${existing.periodLabel}`,
        }),
        undo: () => {
          restoreAt(setCacobatphDossiers, existing, idx);
          trackContractorWrite('btp_cacobatph_dossiers', existing.id, existing.periodLabel, () =>
            syncCoordinator.restoreRow('btp_cacobatph_dossiers', existing.id, currentStaffId).then(() => contractorService.upsertCacobatphDossier(withBranch(cloneSnapshot(existing)))),
            { emitPillToast: true }
          );
        },
        redo: () => {
          setCacobatphDossiers((prev) => prev.filter((d) => d.id !== existing.id));
          trackContractorWrite('btp_cacobatph_dossiers', existing.id, existing.periodLabel, () =>
            contractorService.deleteCacobatphDossier(existing.id, currentStaffId),
            { emitPillToast: true }
          );
        },
      });
      undoEntryId = undoEntry?.id;
    }
    trackContractorWrite('btp_cacobatph_dossiers', id, existing?.periodLabel || id, () =>
      contractorService.deleteCacobatphDossier(id, currentStaffId),
      undoEntryId ? { opId, undoEntryId } : { emitPillToast: true }
    );
  };

  const deleteQuickQuote = (id: string) => {
    const idx = latestRef.current.quickQuotes.findIndex((q) => q.id === id);
    const existing = idx >= 0 ? cloneSnapshot(latestRef.current.quickQuotes[idx]) : null;
    setQuickQuotes((prev) => prev.filter((q) => q.id !== id));
    const opId = generateIdempotencyKey('btp');
    let undoEntryId: string | undefined;
    if (existing) {
      const undoEntry = registerUndoEntry({
        opId,
        syncStatus: 'saving',
        vertical: 'construction_contractor',
        operationType: 'delete',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: existing.quoteNumber,
        summary: pickLocalizedText(language, {
          fr: `Devis ${existing.quoteNumber} supprimé`,
          en: `Quick quote ${existing.quoteNumber} deleted`,
          ar: `تم حذف عرض السعر ${existing.quoteNumber}`,
        }),
        undo: () => {
          restoreAt(setQuickQuotes, existing, idx);
          trackContractorWrite('btp_quick_quotes', existing.id, existing.quoteNumber, () =>
            syncCoordinator.restoreRow('btp_quick_quotes', existing.id, currentStaffId).then(() => contractorService.upsertQuickQuote(withBranch(cloneSnapshot(existing)))),
            { emitPillToast: true }
          );
        },
        redo: () => {
          setQuickQuotes((prev) => prev.filter((q) => q.id !== existing.id));
          trackContractorWrite('btp_quick_quotes', existing.id, existing.quoteNumber, () =>
            contractorService.deleteQuickQuote(existing.id, currentStaffId),
            { emitPillToast: true }
          );
        },
      });
      undoEntryId = undoEntry?.id;
    }
    trackContractorWrite('btp_quick_quotes', id, existing?.quoteNumber || id, () =>
      contractorService.deleteQuickQuote(id, currentStaffId),
      undoEntryId ? { opId, undoEntryId } : { emitPillToast: true }
    );
  };

  const resetContractorDemoData = () => {
    const snap = cloneSnapshot(latestRef.current);
    setProjects((prev) => prev.filter((p) => !belongsToActiveBranch(p)));
    setBoqItems((prev) => prev.filter((b) => !belongsToActiveBranch(b)));
    setDailyLogs((prev) => prev.filter((l) => !belongsToActiveBranch(l)));
    setDgps((prev) => prev.filter((d) => !belongsToActiveBranch(d)));
    setServiceOrders((prev) => prev.filter((s) => !belongsToActiveBranch(s)));
    setConcretePours((prev) => prev.filter((c) => !belongsToActiveBranch(c)));
    setSubcontractors((prev) => prev.filter((s) => !belongsToActiveBranch(s)));
    setEquipmentLogs((prev) => prev.filter((e) => !belongsToActiveBranch(e)));
    setAvenants((prev) => prev.filter((e) => !belongsToActiveBranch(e)));
    setTenders((prev) => prev.filter((e) => !belongsToActiveBranch(e)));
    setBankGuarantees((prev) => prev.filter((e) => !belongsToActiveBranch(e)));
    setSiteMaterials((prev) => prev.filter((e) => !belongsToActiveBranch(e)));
    setMaterialRequisitions((prev) => prev.filter((e) => !belongsToActiveBranch(e)));
    setSubStatements((prev) => prev.filter((e) => !belongsToActiveBranch(e)));
    setDailyWorkerPayrolls((prev) => prev.filter((e) => !belongsToActiveBranch(e)));
    setPlanningTasks((prev) => prev.filter((e) => !belongsToActiveBranch(e)));
    setSafetyIncidents((prev) => prev.filter((e) => !belongsToActiveBranch(e)));
    setCacobatphDossiers((prev) => prev.filter((e) => !belongsToActiveBranch(e)));
    setQuickQuotes((prev) => prev.filter((e) => !belongsToActiveBranch(e)));

    registerUndoEntry({
      vertical: 'construction_contractor',
      operationType: 'bulk',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      summary: pickLocalizedText(language, {
        fr: 'Données chantier BTP réinitialisées',
        en: 'Contractor data reset',
        ar: 'تمت إعادة ضبط بيانات المقاولات',
      }),
      undo: () => {
        const s = cloneSnapshot(snap);
        setProjects(s.projects);
        setBoqItems(s.boqItems);
        setDailyLogs(s.dailyLogs);
        setDgps(s.dgps);
        setServiceOrders(s.serviceOrders);
        setConcretePours(s.concretePours);
        setSubcontractors(s.subcontractors);
        setEquipmentLogs(s.equipmentLogs);
        setAvenants(s.avenants);
        setTenders(s.tenders);
        setBankGuarantees(s.bankGuarantees);
        setSiteMaterials(s.siteMaterials);
        setMaterialRequisitions(s.materialRequisitions);
        setSubStatements(s.subStatements);
        setDailyWorkerPayrolls(s.dailyWorkerPayrolls);
        setPlanningTasks(s.planningTasks);
        setSafetyIncidents(s.safetyIncidents);
        setCacobatphDossiers(s.cacobatphDossiers);
        setQuickQuotes(s.quickQuotes);
      },
    });
  };

  const scopedProjects = useMemo(() => projects.filter(belongsToActiveBranch), [projects, belongsToActiveBranch]);
  const scopedBoqItems = useMemo(() => boqItems.filter(belongsToActiveBranch), [boqItems, belongsToActiveBranch]);
  const scopedDailyLogs = useMemo(() => dailyLogs.filter(belongsToActiveBranch), [dailyLogs, belongsToActiveBranch]);
  const scopedDgps = useMemo(() => dgps.filter(belongsToActiveBranch), [dgps, belongsToActiveBranch]);
  const scopedServiceOrders = useMemo(() => serviceOrders.filter(belongsToActiveBranch), [serviceOrders, belongsToActiveBranch]);
  const scopedConcretePours = useMemo(() => concretePours.filter(belongsToActiveBranch), [concretePours, belongsToActiveBranch]);
  const scopedSubcontractors = useMemo(() => subcontractors.filter(belongsToActiveBranch), [subcontractors, belongsToActiveBranch]);
  const scopedEquipmentLogs = useMemo(() => equipmentLogs.filter(belongsToActiveBranch), [equipmentLogs, belongsToActiveBranch]);
  const scopedAvenants = useMemo(() => avenants.filter(belongsToActiveBranch), [avenants, belongsToActiveBranch]);
  const scopedTenders = useMemo(() => tenders.filter(belongsToActiveBranch), [tenders, belongsToActiveBranch]);
  const scopedBankGuarantees = useMemo(() => bankGuarantees.filter(belongsToActiveBranch), [bankGuarantees, belongsToActiveBranch]);
  const scopedSiteMaterials = useMemo(() => siteMaterials.filter(belongsToActiveBranch), [siteMaterials, belongsToActiveBranch]);
  const scopedCaisseExpenses = useMemo(() => caisseExpenses.filter(belongsToActiveBranch), [caisseExpenses, belongsToActiveBranch]);
  const scopedMaterialRequisitions = useMemo(() => materialRequisitions.filter(belongsToActiveBranch), [materialRequisitions, belongsToActiveBranch]);
  const scopedSubStatements = useMemo(() => subStatements.filter(belongsToActiveBranch), [subStatements, belongsToActiveBranch]);
  const scopedDailyWorkerPayrolls = useMemo(() => dailyWorkerPayrolls.filter(belongsToActiveBranch), [dailyWorkerPayrolls, belongsToActiveBranch]);
  const scopedPlanningTasks = useMemo(() => planningTasks.filter(belongsToActiveBranch), [planningTasks, belongsToActiveBranch]);
  const scopedSafetyIncidents = useMemo(() => safetyIncidents.filter(belongsToActiveBranch), [safetyIncidents, belongsToActiveBranch]);
  const scopedCacobatphDossiers = useMemo(() => cacobatphDossiers.filter(belongsToActiveBranch), [cacobatphDossiers, belongsToActiveBranch]);
  const scopedQuickQuotes = useMemo(() => quickQuotes.filter(belongsToActiveBranch), [quickQuotes, belongsToActiveBranch]);

  return guardCategoryHookApi({
    category: 'construction_contractor',
    getPermissionState: () => buildPermissionStateFromAppState(getGlobalState()),
    readOnlyKeys: new Set(['setSelectedProjectId']),
    onBlocked: () => {
      const st = getGlobalState();
      const msg = getAuditorBlockedMessage(st.language);
      atriumActions.showToast({ type: 'error', title: msg.title, message: msg.message, category: 'construction_contractor' });
    },
    api: {
      projects: scopedProjects,
      boqItems: scopedBoqItems,
      dailyLogs: scopedDailyLogs,
      dgps: scopedDgps,
      serviceOrders: scopedServiceOrders,
      concretePours: scopedConcretePours,
      subcontractors: scopedSubcontractors,
      equipmentLogs: scopedEquipmentLogs,
      avenants: scopedAvenants,
      tenders: scopedTenders,
      bankGuarantees: scopedBankGuarantees,
      siteMaterials: scopedSiteMaterials,
      caisseExpenses: scopedCaisseExpenses,
      materialRequisitions: scopedMaterialRequisitions,
      subStatements: scopedSubStatements,
      dailyWorkerPayrolls: scopedDailyWorkerPayrolls,
      planningTasks: scopedPlanningTasks,
      safetyIncidents: scopedSafetyIncidents,
      cacobatphDossiers: scopedCacobatphDossiers,
      quickQuotes: scopedQuickQuotes,
      selectedProjectId,
      setSelectedProjectId,
      addProject,
      updateProject,
      deleteProject,
      addBoqItem,
      updateBoqItem,
      deleteBoqItem,
      addDailyLog,
      deleteDailyLog,
      addDgp,
      updateDgpStatus,
      deleteDgp,
      releaseProjectRetention,
      addServiceOrder,
      deleteServiceOrder,
      addConcretePour,
      updateConcretePour,
      signoffConcretePour,
      deleteConcretePour,
      addSubcontractor,
      deleteSubcontractor,
      addEquipmentLog,
      deleteEquipmentLog,
      addAvenant,
      approveAvenant,
      deleteAvenant,
      addTender,
      updateTenderStatus,
      deleteTender,
      addBankGuarantee,
      releaseBankGuarantee,
      deleteBankGuarantee,
      addSiteMaterial,
      adjustSiteMaterialStock,
      deleteSiteMaterial,
      addMaterialRequisition,
      deliverMaterialRequisition,
      deleteMaterialRequisition,
      addSubcontractorStatement,
      updateSubcontractorStatementStatus,
      deleteSubcontractorStatement,
      addDailyWorkerPayroll,
      markDailyWorkerPayrollPaid,
      deleteDailyWorkerPayroll,
      addPlanningTask,
      updatePlanningTaskProgress,
      deletePlanningTask,
      addSafetyIncident,
      resolveSafetyIncident,
      deleteSafetyIncident,
      addCacobatphDossier,
      updateCacobatphDossierStatus,
      deleteCacobatphDossier,
      addQuickQuote,
      updateQuickQuoteStatus,
      deleteQuickQuote,
      resetContractorDemoData,
    },
  });
};
