import { useMemo, useCallback, useEffect, useRef } from 'react';
import {
  LegalMatter,
  LegalHearing,
  CPCADeadline,
  NotaryDeed,
  EscrowAccount,
  SCFJournalEntry,
  CashReceipt,
  DailyCashClosure,
  LegalClientEntity,
  LegalTimeEntry,
  LegalFeeInvoice,
  LegalHolidayEntry,
  LegalDocTemplate,
  LegalBailiffAct,
  LegalArbitrationTimeline,
  LegalClientLedgerBook,
} from '../../../types';
import { calculateCPCADeadline, calculateNotaryDecret08243, calculateArticle317Stamp } from '../../../utils/legalRules';
import {
  DEFAULT_ALGERIAN_HOLIDAY_CALENDAR,
  DEFAULT_LEGAL_DOC_TEMPLATES,
  buildFeeInvoiceFromTimeEntries,
  recalculateDeadlinesWithHolidays,
  validateEscrowGuardedRelease,
  createDefaultArbitrationMilestones,
} from '../../../utils/legalDepth';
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
import { isSupabaseConfigured, legalService, realtimeService, syncCoordinator, subscribeConcurrencyResolutions, runWithConcurrency } from '../../../lib/supabase';
import { generateIdempotencyKey } from '../../../lib/supabase/offlineQueue';
import { isDemoModeEnabled } from '../../../lib/supabase/tenantContext';
import { DEMO_SEED_ACCOUNT_ID, DEMO_SEED_STAFF_ID } from '../../../services/seedData';
import { createCollectionContract, runTrackedSyncWrite } from '../../../lib/dataAccessContract';
import { isPhase2_5TableQuarantined } from '../../../config/featureFlags';
import {
  hydrateUnifiedSliceFromRemote,
  pruneUnifiedBranchSlice,
  registerUnifiedCategoryHydrator,
  setUnifiedSliceValue,
  useUnifiedBranchSlice,
} from '../../../lib/unifiedCategoryStore';

export const INITIAL_LEGAL_ENTITIES: LegalClientEntity[] = [];
export const INITIAL_MATTERS: LegalMatter[] = [];
export const INITIAL_HEARINGS: LegalHearing[] = [];
export const INITIAL_CPCA_DEADLINES: CPCADeadline[] = [];
export const INITIAL_NOTARY_DEEDS: NotaryDeed[] = [];
export const INITIAL_ESCROW_ACCOUNTS: EscrowAccount[] = [];
export const INITIAL_SCF_ENTRIES: SCFJournalEntry[] = [];
export const INITIAL_CASH_RECEIPTS: CashReceipt[] = [];
export const INITIAL_DAILY_CLOSURE: DailyCashClosure = {
  id: "",
  accountId: "",
  businessId: "",
  branchId: "",
  staffId: "",
  closureDate: "",
  openingFloatDzd: 0,
  totalCashReceivedDzd: 0,
  totalCashDisbursedDzd: 0,
  theoreticalCashDzd: 0,
  actualPhysicalCashCountedDzd: 0,
  discrepancyDzd: 0,
  totalTimbreAccruedDzd: 0,
  status: "balanced",
  notes: "",
};

registerUnifiedCategoryHydrator('legal_accounting', ({ branchId, updatedAfter, onlyTables }) => {
  const should = (tbl: string) => !onlyTables || onlyTables.has(tbl);
  const tier1Tasks: Array<() => Promise<void>> = [];
  const tier2Tasks: Array<() => Promise<void>> = [];

  if (should('legal_clients')) {
    tier1Tasks.push(async () => {
      const rows = await legalService.fetchClients(branchId, updatedAfter);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'legal_entities', rows as LegalClientEntity[], {
          legacyLocalStorageKey: 'atrium_legal_entities',
        });
      }
    });
  }
  if (should('legal_matters')) {
    tier1Tasks.push(async () => {
      const rows = await legalService.fetchMatters(branchId, updatedAfter);
      if (Array.isArray(rows) && rows.length > 0) {
        const next = hydrateUnifiedSliceFromRemote(branchId, 'legal_matters', rows as LegalMatter[], {
          legacyLocalStorageKey: 'atrium_legal_matters',
        });
        atriumActions.syncGroupBEntities({ legalMatters: next }, branchId);
      }
    });
  }
  if (should('legal_hearings')) {
    tier1Tasks.push(async () => {
      const rows = await legalService.fetchHearings(branchId, updatedAfter);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'legal_hearings', rows as LegalHearing[], {
          legacyLocalStorageKey: 'atrium_legal_hearings',
        });
      }
    });
  }
  if (should('legal_deadlines')) {
    tier1Tasks.push(async () => {
      const rows = await legalService.fetchCpcaDeadlines(branchId, updatedAfter);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'legal_deadlines', rows as CPCADeadline[], {
          legacyLocalStorageKey: 'atrium_legal_cpca_deadlines',
        });
      }
    });
  }
  if (should('legal_documents')) {
    tier1Tasks.push(async () => {
      const rows = await legalService.fetchNotaryDeeds(branchId, updatedAfter);
      if (Array.isArray(rows) && rows.length > 0) {
        const next = hydrateUnifiedSliceFromRemote(branchId, 'legal_notary_deeds', rows as NotaryDeed[], {
          legacyLocalStorageKey: 'atrium_legal_notary_deeds',
        });
        atriumActions.syncGroupBEntities({ notaryDeeds: next }, branchId);
      }
    });
  }

  if (should('legal_time_entries') || should('legal_scf_entries')) {
    tier2Tasks.push(async () => {
      const rows = await legalService.fetchScfEntries(branchId, updatedAfter);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'legal_scf_entries', rows as SCFJournalEntry[], {
          legacyLocalStorageKey: 'atrium_legal_scf_entries',
        });
      }
    });
    tier2Tasks.push(async () => {
      const rows = await legalService.fetchTimeEntries(branchId, updatedAfter);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'legal_time_entries', rows as LegalTimeEntry[], {
          legacyLocalStorageKey: 'atrium_legal_time_entries_v2',
        });
      }
    });
  }
  if (should('legal_cash_receipts')) {
    tier2Tasks.push(async () => {
      const rows = await legalService.fetchCashReceipts(branchId, updatedAfter);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'legal_cash_receipts', rows as CashReceipt[], {
          legacyLocalStorageKey: 'atrium_legal_cash_receipts',
        });
      }
    });
  }
  if (should('legal_invoices')) {
    tier2Tasks.push(async () => {
      const rows = await legalService.fetchFeeInvoices(branchId, updatedAfter);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'legal_fee_invoices', rows as LegalFeeInvoice[], {
          legacyLocalStorageKey: 'atrium_legal_fee_invoices_v2',
        });
      }
    });
  }
  if (should('legal_holiday_calendars') && !isPhase2_5TableQuarantined('legal_holiday_calendars')) {
    tier2Tasks.push(async () => {
      const rows = await legalService.fetchHolidays(branchId);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'legal_holidays', rows as LegalHolidayEntry[], {
          legacyLocalStorageKey: 'atrium_legal_holidays_v2',
        });
      }
    });
  }
  if (should('legal_bailiff_acts') && !isPhase2_5TableQuarantined('legal_bailiff_acts')) {
    tier2Tasks.push(async () => {
      const rows = await legalService.fetchBailiffActs(branchId);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'legal_bailiff_acts', rows as LegalBailiffAct[], {
          legacyLocalStorageKey: 'atrium_legal_bailiff_acts_v2',
        });
      }
    });
  }
  if (should('legal_arbitration_timelines') && !isPhase2_5TableQuarantined('legal_arbitration_timelines')) {
    tier2Tasks.push(async () => {
      const rows = await legalService.fetchArbitrationTimelines(branchId);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'legal_arbitration', rows as LegalArbitrationTimeline[], {
          legacyLocalStorageKey: 'atrium_legal_arbitration_v2',
        });
      }
    });
  }
  if (should('legal_client_ledgers') && !isPhase2_5TableQuarantined('legal_client_ledgers')) {
    tier2Tasks.push(async () => {
      const rows = await legalService.fetchClientLedgers(branchId);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'legal_client_ledgers', rows as LegalClientLedgerBook[], {
          legacyLocalStorageKey: 'atrium_legal_client_ledgers_v2',
        });
      }
    });
  }

  if (should('legal_daily_closures') && !isPhase2_5TableQuarantined('legal_daily_closures')) {
    tier2Tasks.push(async () => {
      const rows = await legalService.fetchDailyClosures(branchId);
      if (Array.isArray(rows) && rows.length > 0) {
        setUnifiedSliceValue<DailyCashClosure>(
          branchId,
          'legal_daily_closure',
          rows[0],
          undefined,
          'atrium_legal_daily_closure'
        );
      }
    });
  }

  return { tier1Tasks, tier2Tasks };
});

/**
 * Universal React Hook managing persistent state across the 4 Legal/Notary/Accounting personas.
 */
export const useLegalData = () => {
  const currentBranchId = useAtriumSelector((s) => s.currentBranchId);
  const currentBusinessId = useAtriumSelector((s) => s.currentBusinessId);
  const currentAccountId = useAtriumSelector((s) => s.account.id);
  const currentStaffId = useAtriumSelector((s) => s.currentUser.id);
  const language = useAtriumSelector((s) => s.language);
  const activeBranchId = currentBranchId || 'branch_legal_main';
  const activeBusinessId = currentBusinessId || 'biz_legal';
  const belongsToActiveBranch = useCallback(
    (item: { branchId?: string; facilityId?: string }) =>
      (item.branchId || item.facilityId || 'branch_legal_main') === activeBranchId,
    [activeBranchId]
  );
  const withBranch = <T extends object>(item: T): T =>
    ({
      ...item,
      accountId:
        (item as { accountId?: string }).accountId ||
        currentAccountId ||
        '',
      businessId: (item as { businessId?: string }).businessId || currentBusinessId || 'biz_legal',
      branchId: (item as { branchId?: string }).branchId || activeBranchId,
      staffId: (item as { staffId?: string }).staffId || currentStaffId || '',
    }) as T;

  const [entities, setEntities] = useUnifiedBranchSlice<LegalClientEntity[]>(
    'legal_entities',
    activeBranchId,
    [],
    'atrium_legal_entities'
  );
  const [matters, setMatters] = useUnifiedBranchSlice<LegalMatter[]>(
    'legal_matters',
    activeBranchId,
    [],
    'atrium_legal_matters'
  );
  const [hearings, setHearings] = useUnifiedBranchSlice<LegalHearing[]>(
    'legal_hearings',
    activeBranchId,
    [],
    'atrium_legal_hearings'
  );
  const [deadlines, setDeadlines] = useUnifiedBranchSlice<CPCADeadline[]>(
    'legal_deadlines',
    activeBranchId,
    [],
    'atrium_legal_cpca_deadlines'
  );
  const [notaryDeeds, setNotaryDeeds] = useUnifiedBranchSlice<NotaryDeed[]>(
    'legal_notary_deeds',
    activeBranchId,
    [],
    'atrium_legal_notary_deeds'
  );
  const [escrowAccounts, setEscrowAccounts] = useUnifiedBranchSlice<EscrowAccount[]>(
    'legal_escrow_accounts',
    activeBranchId,
    [],
    'atrium_legal_escrow_accounts'
  );
  const [scfEntries, setScfEntries] = useUnifiedBranchSlice<SCFJournalEntry[]>(
    'legal_scf_entries',
    activeBranchId,
    [],
    'atrium_legal_scf_entries'
  );
  const [cashReceipts, setCashReceipts] = useUnifiedBranchSlice<CashReceipt[]>(
    'legal_cash_receipts',
    activeBranchId,
    [],
    'atrium_legal_cash_receipts'
  );
  const [dailyClosure, setDailyClosure] = useUnifiedBranchSlice<DailyCashClosure>(
    'legal_daily_closure',
    activeBranchId,
    () =>
      isDemoModeEnabled()
        ? INITIAL_DAILY_CLOSURE
        : {
            id: `close_${activeBranchId}`,
            accountId: currentAccountId || '',
            businessId: activeBusinessId,
            branchId: activeBranchId,
            staffId: currentStaffId || '',
            closureDate: new Date().toISOString().slice(0, 10),
            openingFloatDzd: 0,
            totalCashReceivedDzd: 0,
            totalCashDisbursedDzd: 0,
            theoreticalCashDzd: 0,
            actualPhysicalCashCountedDzd: 0,
            discrepancyDzd: 0,
            totalTimbreAccruedDzd: 0,
            status: 'balanced',
            notes: '',
          },
    'atrium_legal_daily_closure'
  );
  const [timeEntries, setTimeEntries] = useUnifiedBranchSlice<LegalTimeEntry[]>(
    'legal_time_entries',
    activeBranchId,
    [],
    'atrium_legal_time_entries_v2'
  );
  const [feeInvoices, setFeeInvoices] = useUnifiedBranchSlice<LegalFeeInvoice[]>(
    'legal_fee_invoices',
    activeBranchId,
    [],
    'atrium_legal_fee_invoices_v2'
  );
  const [holidays, setHolidays] = useUnifiedBranchSlice<LegalHolidayEntry[]>(
    'legal_holidays',
    activeBranchId,
    [],
    'atrium_legal_holidays_v2'
  );
  const [docTemplates, setDocTemplates] = useUnifiedBranchSlice<LegalDocTemplate[]>(
    'legal_doc_templates',
    activeBranchId,
    [],
    'atrium_legal_doc_templates_v2'
  );
  const [bailiffActs, setBailiffActs] = useUnifiedBranchSlice<LegalBailiffAct[]>(
    'legal_bailiff_acts',
    activeBranchId,
    [],
    'atrium_legal_bailiff_acts_v2'
  );
  const [arbitrationTimelines, setArbitrationTimelines] = useUnifiedBranchSlice<LegalArbitrationTimeline[]>(
    'legal_arbitration',
    activeBranchId,
    [],
    'atrium_legal_arbitration_v2'
  );
  const [clientLedgers, setClientLedgers] = useUnifiedBranchSlice<LegalClientLedgerBook[]>(
    'legal_client_ledgers',
    activeBranchId,
    [],
    'atrium_legal_client_ledgers_v2'
  );

  const trackLegalWrite = useCallback(
    <TResult,>(
      table: string,
      recordId: string,
      entityLabel: string,
      write: () => Promise<TResult>,
      opts?: { opId?: string; undoEntryId?: string; emitPillToast?: boolean; pillTitle?: string }
    ) =>
      runTrackedSyncWrite<TResult>({
        branchId: activeBranchId,
        category: 'legal_accounting',
        vertical: 'legal_accounting',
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
    atriumActions.syncGroupBEntities({ legalMatters: matters, notaryDeeds }, activeBranchId);
  }, [matters, notaryDeeds, activeBranchId]);

  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    void atriumActions.ensureCategoryHydrated(activeBranchId, 'legal_accounting');
  }, [activeBranchId]);

  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    let cancelled = false;
    const watchedTables = [
      'legal_clients',
      'legal_matters',
      'legal_hearings',
      'legal_deadlines',
      'legal_documents',
      'legal_time_entries',
      'legal_invoices',
      'legal_cash_receipts',
      'legal_holiday_calendars',
      'legal_bailiff_acts',
      'legal_arbitration_timelines',
      'legal_client_ledgers',
    ].filter((tbl) => !isPhase2_5TableQuarantined(tbl));

    return realtimeService.subscribeTableChanges(watchedTables, (changedTables, deletedIdsByTable) => {
      const prune = (table: string, sliceKey: string) => {
        const ids = deletedIdsByTable[table];
        if (!ids || ids.length === 0) return;
        pruneUnifiedBranchSlice(activeBranchId, sliceKey, ids);
      };

      prune('legal_clients', 'legal_entities');
      prune('legal_matters', 'legal_matters');
      prune('legal_hearings', 'legal_hearings');
      prune('legal_deadlines', 'legal_deadlines');
      prune('legal_documents', 'legal_notary_deeds');
      prune('legal_time_entries', 'legal_scf_entries');
      prune('legal_time_entries', 'legal_time_entries');
      prune('legal_cash_receipts', 'legal_cash_receipts');
      prune('legal_invoices', 'legal_fee_invoices');

      const changedSet = new Set(changedTables);
      const tasks: Array<() => Promise<void>> = [];

      if (changedSet.has('legal_clients')) {
        tasks.push(async () => {
          const rows = await legalService.fetchClients(activeBranchId);
          if (!cancelled && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, 'legal_entities', rows as LegalClientEntity[]);
          }
        });
      }
      if (changedSet.has('legal_matters')) {
        tasks.push(async () => {
          const rows = await legalService.fetchMatters(activeBranchId);
          if (!cancelled && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, 'legal_matters', rows as LegalMatter[]);
          }
        });
      }
      if (changedSet.has('legal_hearings')) {
        tasks.push(async () => {
          const rows = await legalService.fetchHearings(activeBranchId);
          if (!cancelled && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, 'legal_hearings', rows as LegalHearing[]);
          }
        });
      }
      if (changedSet.has('legal_deadlines')) {
        tasks.push(async () => {
          const rows = await legalService.fetchCpcaDeadlines(activeBranchId);
          if (!cancelled && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, 'legal_deadlines', rows as CPCADeadline[]);
          }
        });
      }
      if (changedSet.has('legal_documents')) {
        tasks.push(async () => {
          const rows = await legalService.fetchNotaryDeeds(activeBranchId);
          if (!cancelled && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, 'legal_notary_deeds', rows as NotaryDeed[]);
          }
        });
      }
      if (changedSet.has('legal_time_entries')) {
        tasks.push(async () => {
          const rows = await legalService.fetchScfEntries(activeBranchId);
          if (!cancelled && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, 'legal_scf_entries', rows as SCFJournalEntry[]);
          }
        });
        tasks.push(async () => {
          const rows = await legalService.fetchTimeEntries(activeBranchId);
          if (!cancelled && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, 'legal_time_entries', rows as LegalTimeEntry[]);
          }
        });
      }
      if (changedSet.has('legal_cash_receipts')) {
        tasks.push(async () => {
          const rows = await legalService.fetchCashReceipts(activeBranchId);
          if (!cancelled && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, 'legal_cash_receipts', rows as CashReceipt[]);
          }
        });
      }
      if (changedSet.has('legal_invoices')) {
        tasks.push(async () => {
          const rows = await legalService.fetchFeeInvoices(activeBranchId);
          if (!cancelled && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, 'legal_fee_invoices', rows as LegalFeeInvoice[]);
          }
        });
      }

      if (tasks.length > 0) {
        void syncCoordinator.runSingleFlight(
          `legal:rt:${activeBranchId}:${[...changedSet].sort().join(',')}`,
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
      if (evt.table === 'legal_clients') {
        tasks.push(async () => {
          const rows = await legalService.fetchClients(activeBranchId);
          if (!cancelled && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, 'legal_entities', rows as LegalClientEntity[]);
          }
        });
      } else if (evt.table === 'legal_matters') {
        tasks.push(async () => {
          const rows = await legalService.fetchMatters(activeBranchId);
          if (!cancelled && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, 'legal_matters', rows as LegalMatter[]);
          }
        });
      } else if (evt.table === 'legal_hearings') {
        tasks.push(async () => {
          const rows = await legalService.fetchHearings(activeBranchId);
          if (!cancelled && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, 'legal_hearings', rows as LegalHearing[]);
          }
        });
      } else if (evt.table === 'legal_deadlines') {
        tasks.push(async () => {
          const rows = await legalService.fetchCpcaDeadlines(activeBranchId);
          if (!cancelled && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, 'legal_deadlines', rows as CPCADeadline[]);
          }
        });
      } else if (evt.table === 'legal_documents') {
        tasks.push(async () => {
          const rows = await legalService.fetchNotaryDeeds(activeBranchId);
          if (!cancelled && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, 'legal_notary_deeds', rows as NotaryDeed[]);
          }
        });
      } else if (evt.table === 'legal_time_entries') {
        tasks.push(async () => {
          const rows = await legalService.fetchScfEntries(activeBranchId);
          if (!cancelled && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, 'legal_scf_entries', rows as SCFJournalEntry[]);
          }
        });
        tasks.push(async () => {
          const rows = await legalService.fetchTimeEntries(activeBranchId);
          if (!cancelled && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, 'legal_time_entries', rows as LegalTimeEntry[]);
          }
        });
      } else if (evt.table === 'legal_cash_receipts') {
        tasks.push(async () => {
          const rows = await legalService.fetchCashReceipts(activeBranchId);
          if (!cancelled && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, 'legal_cash_receipts', rows as CashReceipt[]);
          }
        });
      } else if (evt.table === 'legal_invoices') {
        tasks.push(async () => {
          const rows = await legalService.fetchFeeInvoices(activeBranchId);
          if (!cancelled && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, 'legal_fee_invoices', rows as LegalFeeInvoice[]);
          }
        });
      }

      if (tasks.length > 0) {
        void syncCoordinator.runSingleFlight(
          `legal:res:${activeBranchId}:${evt.table}`,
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
    entities,
    matters,
    hearings,
    deadlines,
    notaryDeeds,
    escrowAccounts,
    scfEntries,
    cashReceipts,
    feeInvoices,
    dailyClosure,
    bailiffActs,
    arbitrationTimelines,
    clientLedgers,
  });
  latestRef.current = {
    entities,
    matters,
    hearings,
    deadlines,
    notaryDeeds,
    escrowAccounts,
    scfEntries,
    cashReceipts,
    feeInvoices,
    dailyClosure,
    bailiffActs,
    arbitrationTimelines,
    clientLedgers,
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

  // Operational action handlers
  const addEntity = (entity: LegalClientEntity) => {
    const scoped = withBranch(entity);
    const snap = cloneSnapshot(scoped);
    setEntities((prev) => [scoped, ...prev]);

    const opId = generateIdempotencyKey('legal');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'legal_accounting',
      operationType: 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: scoped.nameFr,
      summary: pickLocalizedText(language, {
        fr: `Client ${scoped.nameFr} ajouté`,
        en: `Client ${scoped.nameFr} added`,
        ar: `تمت إضافة الموكل ${scoped.nameFr}`,
      }),
      undo: () => {
        setEntities((prev) => prev.filter((e) => e.id !== snap.id));
        trackLegalWrite('legal_clients', snap.id, snap.nameFr, () =>
          legalService.deleteClient(snap.id, currentStaffId),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setEntities((prev) => (prev.some((e) => e.id === re.id) ? prev : [re, ...prev]));
        trackLegalWrite('legal_clients', re.id, re.nameFr, () =>
          syncCoordinator
            .restoreRow('legal_clients', re.id, currentStaffId)
            .then(() => legalService.upsertClient(re)),
          { emitPillToast: true }
        );
      },
    });
    trackLegalWrite('legal_clients', scoped.id, scoped.nameFr, () =>
      legalService.upsertClient(scoped),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const addMatter = (matter: LegalMatter) => {
    const scoped = withBranch(matter);
    const snap = cloneSnapshot(scoped);
    setMatters((prev) => [scoped, ...prev]);
    emitGuideAction('legal_create_matter');

    const opId = generateIdempotencyKey('legal');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'legal_accounting',
      operationType: 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: scoped.matterNumber,
      summary: pickLocalizedText(language, {
        fr: `Dossier ${scoped.matterNumber} créé`,
        en: `Matter ${scoped.matterNumber} created`,
        ar: `تم فتح الملف ${scoped.matterNumber}`,
      }),
      undo: () => {
        setMatters((prev) => prev.filter((m) => m.id !== snap.id));
        trackLegalWrite('legal_matters', snap.id, snap.matterNumber, () =>
          legalService.deleteMatter(snap.id, currentStaffId),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setMatters((prev) => (prev.some((m) => m.id === re.id) ? prev : [re, ...prev]));
        trackLegalWrite('legal_matters', re.id, re.matterNumber, () =>
          syncCoordinator
            .restoreRow('legal_matters', re.id, currentStaffId)
            .then(() => legalService.upsertMatter(re)),
          { emitPillToast: true }
        );
      },
    });
    trackLegalWrite('legal_matters', scoped.id, scoped.matterNumber, () =>
      legalService.upsertMatter(scoped),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const updateMatter = (matter: LegalMatter) => {
    const scoped = withBranch(matter);
    const existing = latestRef.current.matters.find((m) => m.id === scoped.id);
    const prevSnap = existing ? cloneSnapshot(existing) : null;
    const nextSnap = cloneSnapshot(scoped);
    setMatters((prev) => prev.map((m) => (m.id === scoped.id ? scoped : m)));

    const opId = generateIdempotencyKey('legal');
    let undoEntryId: string | undefined;
    if (prevSnap) {
      const undoEntry = registerUndoEntry({
        opId,
        syncStatus: 'saving',
        vertical: 'legal_accounting',
        operationType: 'edit',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: nextSnap.matterNumber,
        summary: pickLocalizedText(language, {
          fr: `Dossier ${nextSnap.matterNumber} modifié`,
          en: `Matter ${nextSnap.matterNumber} updated`,
          ar: `تم تعديل الملف ${nextSnap.matterNumber}`,
        }),
        undo: () => {
          const prevCopy = cloneSnapshot(prevSnap);
          setMatters((prev) => prev.map((m) => (m.id === prevCopy.id ? prevCopy : m)));
          trackLegalWrite('legal_matters', prevCopy.id, prevCopy.matterNumber, () =>
            legalService.upsertMatter(withBranch(prevCopy)),
            { emitPillToast: true }
          );
        },
        redo: () => {
          const nextCopy = cloneSnapshot(nextSnap);
          setMatters((prev) => prev.map((m) => (m.id === nextCopy.id ? nextCopy : m)));
          trackLegalWrite('legal_matters', nextCopy.id, nextCopy.matterNumber, () =>
            legalService.upsertMatter(nextCopy),
            { emitPillToast: true }
          );
        },
      });
      undoEntryId = undoEntry?.id;
    }
    trackLegalWrite('legal_matters', scoped.id, scoped.matterNumber, () =>
      legalService.upsertMatter(scoped),
      prevSnap ? { opId, undoEntryId } : { emitPillToast: true }
    );
  };

  const deleteMatter = (id: string) => {
    const idx = latestRef.current.matters.findIndex((m) => m.id === id);
    const existing = idx >= 0 ? cloneSnapshot(latestRef.current.matters[idx]) : null;
    setMatters((prev) => prev.filter((m) => m.id !== id));

    const opId = generateIdempotencyKey('legal');
    let undoEntryId: string | undefined;
    if (existing) {
      const undoEntry = registerUndoEntry({
        opId,
        syncStatus: 'saving',
        vertical: 'legal_accounting',
        operationType: 'delete',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: existing.matterNumber,
        summary: pickLocalizedText(language, {
          fr: `Dossier ${existing.matterNumber} supprimé`,
          en: `Matter ${existing.matterNumber} deleted`,
          ar: `تم حذف الملف ${existing.matterNumber}`,
        }),
        undo: () => {
          restoreAt(setMatters, existing, idx);
          trackLegalWrite('legal_matters', existing.id, existing.matterNumber, () =>
            syncCoordinator
              .restoreRow('legal_matters', existing.id, currentStaffId)
              .then(() => legalService.upsertMatter(withBranch(cloneSnapshot(existing)))),
            { emitPillToast: true }
          );
        },
        redo: () => {
          setMatters((prev) => prev.filter((m) => m.id !== existing.id));
          trackLegalWrite('legal_matters', existing.id, existing.matterNumber, () =>
            legalService.deleteMatter(existing.id, currentStaffId),
            { emitPillToast: true }
          );
        },
      });
      undoEntryId = undoEntry?.id;
    }
    trackLegalWrite('legal_matters', id, existing?.matterNumber || id, () =>
      legalService.deleteMatter(id, currentStaffId),
      existing ? { opId, undoEntryId } : { emitPillToast: true }
    );
  };

  const addHearing = (hearing: LegalHearing) => {
    const scoped = withBranch(hearing);
    const snap = cloneSnapshot(scoped);
    setHearings((prev) => [scoped, ...prev]);
    emitGuideAction('legal_add_hearing');

    const hearingLabel = scoped.matterTitle || scoped.matterNumber || scoped.courtName;
    const opId = generateIdempotencyKey('legal');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'legal_accounting',
      operationType: 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: hearingLabel,
      summary: pickLocalizedText(language, {
        fr: `Audience ${scoped.hearingDate} programmée`,
        en: `Hearing ${scoped.hearingDate} scheduled`,
        ar: `تمت برمجة جلسة ${scoped.hearingDate}`,
      }),
      undo: () => {
        setHearings((prev) => prev.filter((h) => h.id !== snap.id));
        trackLegalWrite('legal_hearings', snap.id, snap.matterTitle || snap.matterNumber || snap.courtName || snap.id, () =>
          legalService.deleteHearing(snap.id, currentStaffId),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setHearings((prev) => (prev.some((h) => h.id === re.id) ? prev : [re, ...prev]));
        trackLegalWrite('legal_hearings', re.id, re.matterTitle || re.matterNumber || re.courtName || re.id, () =>
          syncCoordinator
            .restoreRow('legal_hearings', re.id, currentStaffId)
            .then(() => legalService.upsertHearing(re)),
          { emitPillToast: true }
        );
      },
    });
    trackLegalWrite('legal_hearings', scoped.id, hearingLabel || scoped.id, () =>
      legalService.upsertHearing(scoped),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const updateHearing = (hearing: LegalHearing) => {
    const scoped = withBranch(hearing);
    const existing = latestRef.current.hearings.find((h) => h.id === scoped.id);
    const prevSnap = existing ? cloneSnapshot(existing) : null;
    const nextSnap = cloneSnapshot(scoped);
    setHearings((prev) => prev.map((h) => (h.id === scoped.id ? scoped : h)));

    const hearingLabel = nextSnap.matterTitle || nextSnap.matterNumber || nextSnap.courtName || nextSnap.id;
    const opId = generateIdempotencyKey('legal');
    let undoEntryId: string | undefined;
    if (prevSnap) {
      const undoEntry = registerUndoEntry({
        opId,
        syncStatus: 'saving',
        vertical: 'legal_accounting',
        operationType: 'edit',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: hearingLabel,
        summary: pickLocalizedText(language, {
          fr: `Audience ${nextSnap.hearingDate} mise à jour`,
          en: `Hearing ${nextSnap.hearingDate} updated`,
          ar: `تم تحديث الجلسة ${nextSnap.hearingDate}`,
        }),
        undo: () => {
          const prevCopy = cloneSnapshot(prevSnap);
          setHearings((prev) => prev.map((h) => (h.id === prevCopy.id ? prevCopy : h)));
          trackLegalWrite('legal_hearings', prevCopy.id, prevCopy.matterTitle || prevCopy.matterNumber || prevCopy.courtName || prevCopy.id, () =>
            legalService.upsertHearing(withBranch(prevCopy)),
            { emitPillToast: true }
          );
        },
        redo: () => {
          const nextCopy = cloneSnapshot(nextSnap);
          setHearings((prev) => prev.map((h) => (h.id === nextCopy.id ? nextCopy : h)));
          trackLegalWrite('legal_hearings', nextCopy.id, nextCopy.matterTitle || nextCopy.matterNumber || nextCopy.courtName || nextCopy.id, () =>
            legalService.upsertHearing(nextCopy),
            { emitPillToast: true }
          );
        },
      });
      undoEntryId = undoEntry?.id;
    }
    trackLegalWrite('legal_hearings', scoped.id, hearingLabel, () =>
      legalService.upsertHearing(scoped),
      prevSnap ? { opId, undoEntryId } : { emitPillToast: true }
    );
  };

  const deleteHearing = (id: string) => {
    const idx = latestRef.current.hearings.findIndex((h) => h.id === id);
    const existing = idx >= 0 ? cloneSnapshot(latestRef.current.hearings[idx]) : null;
    setHearings((prev) => prev.filter((h) => h.id !== id));

    const existingLabel = (existing ? existing.matterTitle || existing.matterNumber || existing.courtName : id) || id;
    const opId = generateIdempotencyKey('legal');
    let undoEntryId: string | undefined;
    if (existing) {
      const undoEntry = registerUndoEntry({
        opId,
        syncStatus: 'saving',
        vertical: 'legal_accounting',
        operationType: 'delete',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: existingLabel,
        summary: pickLocalizedText(language, {
          fr: `Audience ${existing.hearingDate} supprimée`,
          en: `Hearing ${existing.hearingDate} deleted`,
          ar: `تم حذف الجلسة ${existing.hearingDate}`,
        }),
        undo: () => {
          restoreAt(setHearings, existing, idx);
          trackLegalWrite('legal_hearings', existing.id, existingLabel, () =>
            syncCoordinator
              .restoreRow('legal_hearings', existing.id, currentStaffId)
              .then(() => legalService.upsertHearing(withBranch(cloneSnapshot(existing)))),
            { emitPillToast: true }
          );
        },
        redo: () => {
          setHearings((prev) => prev.filter((h) => h.id !== existing.id));
          trackLegalWrite('legal_hearings', existing.id, existingLabel, () =>
            legalService.deleteHearing(existing.id, currentStaffId),
            { emitPillToast: true }
          );
        },
      });
      undoEntryId = undoEntry?.id;
    }
    trackLegalWrite('legal_hearings', id, existingLabel, () =>
      legalService.deleteHearing(id, currentStaffId),
      existing ? { opId, undoEntryId } : { emitPillToast: true }
    );
  };

  const addCPCADeadline = (dl: CPCADeadline) => {
    const scoped = withBranch(dl);
    const snap = cloneSnapshot(scoped);
    setDeadlines((prev) => [scoped, ...prev]);
    emitGuideAction('legal_add_hearing');

    const opId = generateIdempotencyKey('legal');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'legal_accounting',
      operationType: 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: scoped.caseNumber,
      summary: pickLocalizedText(language, {
        fr: `Délai CPCA ${scoped.caseNumber} ajouté`,
        en: `CPCA deadline ${scoped.caseNumber} added`,
        ar: `تمت إضافة أجل ${scoped.caseNumber}`,
      }),
      undo: () => {
        setDeadlines((prev) => prev.filter((d) => d.id !== snap.id));
        trackLegalWrite('legal_deadlines', snap.id, snap.caseNumber, () =>
          legalService.deleteCpcaDeadline(snap.id, currentStaffId),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setDeadlines((prev) => (prev.some((d) => d.id === re.id) ? prev : [re, ...prev]));
        trackLegalWrite('legal_deadlines', re.id, re.caseNumber, () =>
          syncCoordinator
            .restoreRow('legal_deadlines', re.id, currentStaffId)
            .then(() => legalService.upsertCpcaDeadline(re)),
          { emitPillToast: true }
        );
      },
    });
    trackLegalWrite('legal_deadlines', scoped.id, scoped.caseNumber, () =>
      legalService.upsertCpcaDeadline(scoped),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const updateCPCADeadline = (dl: CPCADeadline) => {
    const scoped = withBranch(dl);
    const existing = latestRef.current.deadlines.find((d) => d.id === scoped.id);
    const prevSnap = existing ? cloneSnapshot(existing) : null;
    const nextSnap = cloneSnapshot(scoped);
    setDeadlines((prev) => prev.map((d) => (d.id === scoped.id ? scoped : d)));

    const opId = generateIdempotencyKey('legal');
    let undoEntryId: string | undefined;
    if (prevSnap) {
      const undoEntry = registerUndoEntry({
        opId,
        syncStatus: 'saving',
        vertical: 'legal_accounting',
        operationType: 'edit',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: nextSnap.caseNumber,
        summary: pickLocalizedText(language, {
          fr: `Délai CPCA ${nextSnap.caseNumber} mis à jour`,
          en: `CPCA deadline ${nextSnap.caseNumber} updated`,
          ar: `تم تحديث الأجل ${nextSnap.caseNumber}`,
        }),
        undo: () => {
          const prevCopy = cloneSnapshot(prevSnap);
          setDeadlines((prev) => prev.map((d) => (d.id === prevCopy.id ? prevCopy : d)));
          trackLegalWrite('legal_deadlines', prevCopy.id, prevCopy.caseNumber, () =>
            legalService.upsertCpcaDeadline(withBranch(prevCopy)),
            { emitPillToast: true }
          );
        },
        redo: () => {
          const nextCopy = cloneSnapshot(nextSnap);
          setDeadlines((prev) => prev.map((d) => (d.id === nextCopy.id ? nextCopy : d)));
          trackLegalWrite('legal_deadlines', nextCopy.id, nextCopy.caseNumber, () =>
            legalService.upsertCpcaDeadline(nextCopy),
            { emitPillToast: true }
          );
        },
      });
      undoEntryId = undoEntry?.id;
    }
    trackLegalWrite('legal_deadlines', scoped.id, scoped.caseNumber, () =>
      legalService.upsertCpcaDeadline(scoped),
      prevSnap ? { opId, undoEntryId } : { emitPillToast: true }
    );
  };

  const addNotaryDeed = (deed: NotaryDeed) => {
    const scoped = withBranch(deed);
    const snap = cloneSnapshot(scoped);
    const defaultMatterId = latestRef.current.matters[0]?.id;
    setNotaryDeeds((prev) => [scoped, ...prev]);
    emitGuideAction('legal_add_document');

    const deedLabel = scoped.repertoireNumber || scoped.title;
    const opId = generateIdempotencyKey('legal');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'legal_accounting',
      operationType: 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: deedLabel,
      summary: pickLocalizedText(language, {
        fr: `Acte notarié ${scoped.repertoireNumber} créé`,
        en: `Notarial deed ${scoped.repertoireNumber} created`,
        ar: `تم إنشاء العقد التوثيقي ${scoped.repertoireNumber}`,
      }),
      undo: () => {
        setNotaryDeeds((prev) => prev.filter((n) => n.id !== snap.id));
        trackLegalWrite('legal_documents', snap.id, snap.repertoireNumber || snap.title, () =>
          legalService.deleteNotaryDeed(snap.id, currentStaffId),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setNotaryDeeds((prev) => (prev.some((n) => n.id === re.id) ? prev : [re, ...prev]));
        trackLegalWrite('legal_documents', re.id, re.repertoireNumber || re.title, () =>
          syncCoordinator
            .restoreRow('legal_documents', re.id, currentStaffId)
            .then(() => legalService.upsertNotaryDeed(re, defaultMatterId)),
          { emitPillToast: true }
        );
      },
    });
    trackLegalWrite('legal_documents', scoped.id, deedLabel, () =>
      legalService.upsertNotaryDeed(scoped, defaultMatterId),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const updateNotaryDeed = (deed: NotaryDeed) => {
    const scoped = withBranch(deed);
    const existing = latestRef.current.notaryDeeds.find((d) => d.id === scoped.id);
    const prevSnap = existing ? cloneSnapshot(existing) : null;
    const nextSnap = cloneSnapshot(scoped);
    const defaultMatterId = latestRef.current.matters[0]?.id;
    setNotaryDeeds((prev) => prev.map((d) => (d.id === scoped.id ? scoped : d)));

    const deedLabel = nextSnap.repertoireNumber || nextSnap.title;
    const opId = generateIdempotencyKey('legal');
    let undoEntryId: string | undefined;
    if (prevSnap) {
      const undoEntry = registerUndoEntry({
        opId,
        syncStatus: 'saving',
        vertical: 'legal_accounting',
        operationType: 'edit',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: deedLabel,
        summary: pickLocalizedText(language, {
          fr: `Acte notarié ${nextSnap.repertoireNumber} modifié`,
          en: `Notarial deed ${nextSnap.repertoireNumber} updated`,
          ar: `تم تعديل العقد التوثيقي ${nextSnap.repertoireNumber}`,
        }),
        undo: () => {
          const prevCopy = cloneSnapshot(prevSnap);
          setNotaryDeeds((prev) => prev.map((d) => (d.id === prevCopy.id ? prevCopy : d)));
          trackLegalWrite('legal_documents', prevCopy.id, prevCopy.repertoireNumber || prevCopy.title, () =>
            legalService.upsertNotaryDeed(withBranch(prevCopy), defaultMatterId),
            { emitPillToast: true }
          );
        },
        redo: () => {
          const nextCopy = cloneSnapshot(nextSnap);
          setNotaryDeeds((prev) => prev.map((d) => (d.id === nextCopy.id ? nextCopy : d)));
          trackLegalWrite('legal_documents', nextCopy.id, nextCopy.repertoireNumber || nextCopy.title, () =>
            legalService.upsertNotaryDeed(nextCopy, defaultMatterId),
            { emitPillToast: true }
          );
        },
      });
      undoEntryId = undoEntry?.id;
    }
    trackLegalWrite('legal_documents', scoped.id, deedLabel, () =>
      legalService.upsertNotaryDeed(scoped, defaultMatterId),
      prevSnap ? { opId, undoEntryId } : { emitPillToast: true }
    );
  };

  const updateEscrowAccount = (acc: EscrowAccount) => {
    const scoped = withBranch(acc);
    const prevAcc = latestRef.current.escrowAccounts.find((a) => a.id === scoped.id);
    const prevSnap = prevAcc ? cloneSnapshot(prevAcc) : null;
    const nextSnap = cloneSnapshot(scoped);
    setEscrowAccounts((prev) => prev.map((a) => (a.id === scoped.id ? scoped : a)));

    if (scoped.transactions.length > (prevAcc?.transactions.length ?? 0)) {
      emitGuideAction('legal_add_escrow');
      const existingIds = new Set((prevAcc?.transactions || []).map((t) => t.id));
      const newTxs = scoped.transactions.filter((t) => !existingIds.has(t.id));
      const normalizedClientName = (scoped.clientName || '').trim().toLowerCase();
      const resolvedClientId =
        scoped.clientId ||
        latestRef.current.entities.find(
          (e) => e.nameFr?.trim().toLowerCase() === normalizedClientName
        )?.id ||
        latestRef.current.matters.find((m) => m.id === scoped.matterId)?.crmPartyId ||
        scoped.id;
      newTxs.forEach((tx) => {
        trackLegalWrite('legal_escrow_movements', tx.id, tx.bankReference || scoped.matterReference || tx.id, () =>
          legalService.recordEscrowMovement({
            clientId: resolvedClientId,
            matterId: scoped.matterId,
            movementType: tx.type === 'deposit_received' ? 'deposit' : 'withdrawal',
            amountDzd: tx.amountDzd,
            reference: tx.bankReference || tx.id,
            notes: tx.notes,
          })
        );
      });
    }

    const escrowLabel = nextSnap.matterReference || nextSnap.clientName;
    const opId = generateIdempotencyKey('legal');
    let undoEntryId: string | undefined;
    if (prevSnap) {
      const undoEntry = registerUndoEntry({
        opId,
        syncStatus: 'saving',
        vertical: 'legal_accounting',
        operationType: 'edit',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: escrowLabel,
        summary: pickLocalizedText(language, {
          fr: `Compte séquestre ${nextSnap.matterReference} mis à jour`,
          en: `Escrow account ${nextSnap.matterReference} updated`,
          ar: `تم تحديث حساب الأمانات ${nextSnap.matterReference}`,
        }),
        undo: () => {
          const prevCopy = cloneSnapshot(prevSnap);
          setEscrowAccounts((prev) => prev.map((a) => (a.id === prevCopy.id ? prevCopy : a)));
          trackLegalWrite('legal_escrow_accounts', prevCopy.id, prevCopy.matterReference || prevCopy.clientName, () =>
            legalService.upsertEscrowSnapshot(withBranch(prevCopy)),
            { emitPillToast: true }
          );
        },
        redo: () => {
          const nextCopy = cloneSnapshot(nextSnap);
          setEscrowAccounts((prev) => prev.map((a) => (a.id === nextCopy.id ? nextCopy : a)));
          trackLegalWrite('legal_escrow_accounts', nextCopy.id, nextCopy.matterReference || nextCopy.clientName, () =>
            legalService.upsertEscrowSnapshot(nextCopy),
            { emitPillToast: true }
          );
        },
      });
      undoEntryId = undoEntry?.id;
    }
    trackLegalWrite('legal_escrow_accounts', scoped.id, escrowLabel, () =>
      legalService.upsertEscrowSnapshot(scoped),
      prevSnap ? { opId, undoEntryId } : { emitPillToast: true }
    );
  };

  const addSCFEntry = (entry: SCFJournalEntry) => {
    const scoped = withBranch(entry);
    const snap = cloneSnapshot(scoped);
    const defaultMatterId = latestRef.current.matters[0]?.id;
    setScfEntries((prev) => [scoped, ...prev]);
    emitGuideAction('add_finance_entry');

    const opId = generateIdempotencyKey('legal');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'legal_accounting',
      operationType: 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: scoped.entryNumber,
      summary: pickLocalizedText(language, {
        fr: `Écriture SCF ${scoped.entryNumber} enregistrée`,
        en: `SCF entry ${scoped.entryNumber} recorded`,
        ar: `تم تسجيل القيد المحاسبي ${scoped.entryNumber}`,
      }),
      undo: () => {
        setScfEntries((prev) => prev.filter((s) => s.id !== snap.id));
        trackLegalWrite('legal_time_entries', snap.id, snap.entryNumber, () =>
          legalService.deleteScfEntry(snap.id, currentStaffId),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setScfEntries((prev) => (prev.some((s) => s.id === re.id) ? prev : [re, ...prev]));
        trackLegalWrite('legal_time_entries', re.id, re.entryNumber, () =>
          syncCoordinator
            .restoreRow('legal_time_entries', re.id, currentStaffId)
            .then(() => legalService.upsertScfEntry(re, defaultMatterId)),
          { emitPillToast: true }
        );
      },
    });
    trackLegalWrite('legal_time_entries', scoped.id, scoped.entryNumber, () =>
      legalService.upsertScfEntry(scoped, defaultMatterId),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const addCashReceipt = (rc: CashReceipt) => {
    const scopedRc = withBranch(rc);

    // Bridge fiduciary cash receipt to Unified Finance & SCF
    const collectedDzd = Number(scopedRc.netCollectedDzd || 0);
    if (collectedDzd > 0 && activeBusinessId && activeBranchId) {
      try {
        const matchedEntity = latestRef.current.entities.find(
          (e) =>
            (scopedRc.clientId && e.id === scopedRc.clientId) ||
            e.nameFr?.trim().toLowerCase() === (scopedRc.clientName || '').trim().toLowerCase()
        );
        const mappedMethod =
          scopedRc.paymentMethod === 'cheque'
            ? 'cheque'
            : scopedRc.paymentMethod === 'virement' || scopedRc.paymentMethod === 'baridimob'
            ? 'bank_transfer'
            : 'cash';
        const receiptDate = (scopedRc.createdAt || new Date().toISOString()).slice(0, 10);
        const partyRes = atriumActions.ensurePartyForEntity({
          businessId: activeBusinessId,
          branchId: activeBranchId,
          sourceVertical: 'legal_accounting',
          entityType: 'legal_client',
          entityId: matchedEntity?.id || scopedRc.clientId || scopedRc.id,
          partyKind: matchedEntity?.clientType === 'personne_morale' ? 'company' : 'person',
          displayName: scopedRc.clientName || 'Client Cabinet',
          phone: matchedEntity?.phone,
          nif: matchedEntity?.ninOrNif,
        });
        const partyId = partyRes.party.id;
        const htDzd = Number(scopedRc.totalHtDzd || collectedDzd);
        const tvaDzd = Number(scopedRc.tvaDzd || 0);
        const tvaPercent = htDzd > 0 && tvaDzd > 0 ? Math.round((tvaDzd / htDzd) * 100) : 0;
        if (!scopedRc.unifiedDocumentId) {
          const createdDoc = atriumActions.createUnifiedDocument({
            docType: 'facture',
            sourceVertical: 'legal_accounting',
            partyId,
            partyName: scopedRc.clientName || 'Client Cabinet',
            partyPhone: matchedEntity?.phone,
            docDate: receiptDate,
            paymentMethod: mappedMethod,
            isCashFiscalStampEnabled: Number(scopedRc.timbreFiscalDzd || 0) > 0,
            sourceEntityType: 'legal_cash_receipt',
            sourceEntityId: scopedRc.id,
            items: [
              {
                description: `Reçu honoraires ${scopedRc.receiptNumber} · ${scopedRc.matterTitle || scopedRc.clientName}`,
                isService: true,
                quantity: 1,
                unit: 'prestation',
                unitPriceHt: htDzd,
                tvaPercent,
              },
            ],
            issueImmediately: true,
          });
          scopedRc.unifiedDocumentId = createdDoc.id;
        }
        if (!scopedRc.unifiedPaymentId) {
          const pay = atriumActions.recordUnifiedPayment({
            sourceVertical: 'legal_accounting',
            partyId,
            partyName: scopedRc.clientName || 'Client Cabinet',
            method: mappedMethod,
            direction: 'inflow',
            amountDzd: collectedDzd,
            paymentDate: receiptDate,
            allocations: scopedRc.unifiedDocumentId
              ? [{ documentId: scopedRc.unifiedDocumentId, requestedDzd: collectedDzd }]
              : [],
            idempotencyKey: `legal_rc_pay_${scopedRc.id}`,
          });
          if (pay?.id) scopedRc.unifiedPaymentId = pay.id;
        }
        if (!scopedRc.journalEntryId) {
          const activeCurrency = selectCurrentBusinessConfigFromState(getGlobalState())?.currency || 'DZD';
          const debitCentimes = dzdToCentimes(collectedDzd);
          const htCentimes = dzdToCentimes(htDzd);
          const tvaCentimes = dzdToCentimes(tvaDzd);
          const timbreCentimes = Math.max(0, debitCentimes - htCentimes - tvaCentimes);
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
              partyName: scopedRc.clientName || 'Client Cabinet',
              debitCentimes,
              creditCentimes: 0,
            },
            {
              accountCode: '706000',
              accountLabel: 'Honoraires & prestations juridiques',
              partyName: scopedRc.clientName || 'Client Cabinet',
              debitCentimes: 0,
              creditCentimes: Math.min(htCentimes, debitCentimes),
            },
          ];
          if (tvaCentimes > 0 && htCentimes + tvaCentimes <= debitCentimes) {
            lines.push({
              accountCode: '445710',
              accountLabel: 'TVA collectée',
              partyName: scopedRc.clientName || 'Client Cabinet',
              debitCentimes: 0,
              creditCentimes: tvaCentimes,
            });
          }
          if (timbreCentimes > 0) {
            lines.push({
              accountCode: '447000',
              accountLabel: 'Droits de timbre perçus',
              partyName: scopedRc.clientName || 'Client Cabinet',
              debitCentimes: 0,
              creditCentimes: timbreCentimes,
            });
          }
          const scfRes = atriumActions.postManualJournalEntry({
            journalCode: mappedMethod === 'cash' ? 'CA' : 'BQ',
            entryDate: receiptDate,
            pieceRef: scopedRc.receiptNumber,
            libelle: `Encaissement reçu ${scopedRc.receiptNumber} · ${scopedRc.clientName}`,
            sourceVertical: 'legal_accounting',
            sourceEventType: 'payment',
            sourceDocId: scopedRc.id,
            idempotencyKey: `legal_rc_scf_${scopedRc.id}`,
            currency: activeCurrency,
            fxRate: 1,
            lines,
            silentSuccessToast: true,
          });
          if (scfRes?.ok && scfRes.entry?.id) {
            scopedRc.journalEntryId = scfRes.entry.id;
          }
        }
      } catch {
        // Non-blocking in isolated/offline environments without initialized store org
      }
    }

    const snapRc = cloneSnapshot(scopedRc);
    const prevClosure = cloneSnapshot(latestRef.current.dailyClosure);
    const nextClosure: DailyCashClosure = {
      ...prevClosure,
      totalCashReceivedDzd: (prevClosure.totalCashReceivedDzd || 0) + scopedRc.netCollectedDzd,
      theoreticalCashDzd: (prevClosure.theoreticalCashDzd || 0) + scopedRc.netCollectedDzd,
      totalTimbreAccruedDzd: (prevClosure.totalTimbreAccruedDzd || 0) + scopedRc.timbreFiscalDzd,
      actualPhysicalCashCountedDzd: (prevClosure.actualPhysicalCashCountedDzd || 0) + scopedRc.netCollectedDzd,
    };
    const nextClosureSnap = cloneSnapshot(nextClosure);

    setCashReceipts((prev) => [scopedRc, ...prev]);
    emitGuideAction('add_finance_entry');
    setDailyClosure(nextClosure);

    // Fiduciary fee receipt only (CARPA escrow updates never emit reward events)
    if (Number(scopedRc.netCollectedDzd || 0) > 0) {
      atriumActions.emitBusinessRewardEvent({
        eventType: 'invoice_paid_on_time',
        sourceVertical: 'legal_accounting',
        customerLookup: {
          entityType: 'legal_client',
          entityId: scopedRc.clientName || scopedRc.id,
          displayName: scopedRc.clientName,
        },
        amountCentimes: dzdToCentimes(Number(scopedRc.netCollectedDzd || 0)),
        items: [
          {
            itemId: scopedRc.matterId || scopedRc.id,
            name: scopedRc.matterTitle || 'Legal Fee Receipt',
            quantity: 1,
            amountCentimes: dzdToCentimes(Number(scopedRc.netCollectedDzd || 0)),
          },
        ],
        sourceRecordType: 'legal_cash_receipt',
        sourceRecordId: scopedRc.id,
        idempotencyKey: `evt_legal_rc_${scopedRc.id}`,
        businessId: activeBusinessId,
        branchId: activeBranchId,
      });
    }

    const opId = generateIdempotencyKey('legal');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'legal_accounting',
      operationType: 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: scopedRc.receiptNumber,
      summary: pickLocalizedText(language, {
        fr: `Reçu caisse ${scopedRc.receiptNumber} encaissé`,
        en: `Cash receipt ${scopedRc.receiptNumber} recorded`,
        ar: `تم تسجيل وصل الدفع ${scopedRc.receiptNumber}`,
      }),
      undo: () => {
        setCashReceipts((prev) => prev.filter((r) => r.id !== snapRc.id));
        setDailyClosure(cloneSnapshot(prevClosure));
        trackLegalWrite('legal_cash_receipts', snapRc.id, snapRc.receiptNumber, () =>
          legalService.deleteCashReceipt(snapRc.id, currentStaffId),
          { emitPillToast: true }
        );
        atriumActions.reverseRewardEventsForSource(
          'legal_cash_receipt',
          snapRc.id,
          'Legal cash receipt undone'
        );
      },
      redo: () => {
        const re = cloneSnapshot(snapRc);
        setCashReceipts((prev) => (prev.some((r) => r.id === re.id) ? prev : [re, ...prev]));
        setDailyClosure(cloneSnapshot(nextClosureSnap));
        trackLegalWrite('legal_cash_receipts', re.id, re.receiptNumber, () =>
          syncCoordinator
            .restoreRow('legal_cash_receipts', re.id, currentStaffId)
            .then(() => legalService.upsertCashReceipt(re)),
          { emitPillToast: true }
        );
      },
    });
    trackLegalWrite('legal_cash_receipts', scopedRc.id, scopedRc.receiptNumber, () =>
      legalService.upsertCashReceipt(scopedRc),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const updateDailyClosure = (cl: DailyCashClosure) => {
    const scoped = withBranch(cl);
    const prevSnap = cloneSnapshot(latestRef.current.dailyClosure);
    const nextSnap = cloneSnapshot(scoped);
    const closureLabel = nextSnap.closureDate || nextSnap.date || nextSnap.id;
    setDailyClosure(scoped);

    const opId = generateIdempotencyKey('legal');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'legal_accounting',
      operationType: 'edit',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: closureLabel,
      summary: pickLocalizedText(language, {
        fr: `Clôture caisse ${closureLabel} mise à jour`,
        en: `Cash closure ${closureLabel} updated`,
        ar: `تم تحديث إغلاق الصندوق ${closureLabel}`,
      }),
      undo: () => {
        const prevCopy = withBranch(cloneSnapshot(prevSnap));
        setDailyClosure(prevCopy);
        trackLegalWrite('legal_daily_closures', prevCopy.id, closureLabel, () =>
          legalService.upsertDailyClosure(prevCopy),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const nextCopy = cloneSnapshot(nextSnap);
        setDailyClosure(nextCopy);
        trackLegalWrite('legal_daily_closures', nextCopy.id, closureLabel, () =>
          legalService.upsertDailyClosure(nextCopy),
          { emitPillToast: true }
        );
      },
    });
    trackLegalWrite('legal_daily_closures', scoped.id, closureLabel, () =>
      legalService.upsertDailyClosure(scoped),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const resetLegalMockData = () => {
    const snap = cloneSnapshot(latestRef.current);
    setEntities((prev) => prev.filter((e) => !belongsToActiveBranch(e)));
    setMatters((prev) => prev.filter((m) => !belongsToActiveBranch(m)));
    setHearings((prev) => prev.filter((h) => !belongsToActiveBranch(h)));
    setDeadlines((prev) => prev.filter((d) => !belongsToActiveBranch(d)));
    setNotaryDeeds((prev) => prev.filter((n) => !belongsToActiveBranch(n)));
    setEscrowAccounts((prev) => prev.filter((a) => !belongsToActiveBranch(a)));
    setScfEntries((prev) => prev.filter((s) => !belongsToActiveBranch(s)));
    setCashReceipts((prev) => prev.filter((c) => !belongsToActiveBranch(c)));
    setDailyClosure({
        id: `close_${activeBranchId}`,
        accountId: currentAccountId || '',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        staffId: currentStaffId || '',
        closureDate: new Date().toISOString().slice(0, 10),
        openingFloatDzd: 0,
        totalCashReceivedDzd: 0,
        totalCashDisbursedDzd: 0,
        theoreticalCashDzd: 0,
        actualPhysicalCashCountedDzd: 0,
        discrepancyDzd: 0,
        totalTimbreAccruedDzd: 0,
        status: 'balanced',
        notes: '',
      });

    registerUndoEntry({
      vertical: 'legal_accounting',
      operationType: 'bulk',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      summary: pickLocalizedText(language, {
        fr: 'Données cabinet juridique réinitialisées',
        en: 'Legal practice data reset',
        ar: 'تمت إعادة ضبط بيانات المكتب القانوني',
      }),
      undo: () => {
        const s = cloneSnapshot(snap);
        setEntities(s.entities);
        setMatters(s.matters);
        setHearings(s.hearings);
        setDeadlines(s.deadlines);
        setNotaryDeeds(s.notaryDeeds);
        setEscrowAccounts(s.escrowAccounts);
        setScfEntries(s.scfEntries);
        setCashReceipts(s.cashReceipts);
        setDailyClosure(s.dailyClosure);
      },
    });
  };

  const addTimeEntry = (entry: LegalTimeEntry) => {
    const scoped = withBranch(entry);
    const snap = cloneSnapshot(scoped);
    setTimeEntries((prev) => [scoped, ...prev]);

    const opId = generateIdempotencyKey('legal');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'legal_accounting',
      operationType: 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: scoped.description,
      summary: pickLocalizedText(language, {
        fr: `Temps facturable enregistré (${scoped.durationMinutes} min)`,
        en: `Billable time logged (${scoped.durationMinutes} min)`,
        ar: `تم تسجيل وقت عمل (${scoped.durationMinutes} د)`,
      }),
      undo: () => {
        setTimeEntries((prev) => prev.filter((t) => t.id !== snap.id));
        trackLegalWrite('legal_time_entries', snap.id, snap.description, () =>
          legalService.deleteTimeEntry(snap.id, currentStaffId),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setTimeEntries((prev) => (prev.some((t) => t.id === re.id) ? prev : [re, ...prev]));
        trackLegalWrite('legal_time_entries', re.id, re.description, () =>
          legalService.upsertTimeEntry(re),
          { emitPillToast: true }
        );
      },
    });
    trackLegalWrite('legal_time_entries', scoped.id, scoped.description, () =>
      legalService.upsertTimeEntry(scoped),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const deleteTimeEntry = (id: string) => {
    const existing = timeEntries.find((t) => t.id === id);
    if (!existing) return;
    const snap = cloneSnapshot(existing);
    setTimeEntries((prev) => prev.filter((t) => t.id !== id));

    const opId = generateIdempotencyKey('legal');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'legal_accounting',
      operationType: 'delete',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: snap.description,
      summary: pickLocalizedText(language, {
        fr: `Saisie de temps supprimée`,
        en: `Time entry deleted`,
        ar: `تم حذف سجل الوقت`,
      }),
      undo: () => {
        const re = cloneSnapshot(snap);
        setTimeEntries((prev) => [re, ...prev]);
        trackLegalWrite('legal_time_entries', re.id, re.description, () =>
          legalService.upsertTimeEntry(re),
          { emitPillToast: true }
        );
      },
    });
    trackLegalWrite('legal_time_entries', id, snap.description, () =>
      legalService.deleteTimeEntry(id, currentStaffId),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const generateFeeInvoiceFromEntries = (params: {
    selectedIds: string[];
    matterId?: string;
    matterNumber?: string;
    clientId?: string;
    clientName: string;
    tvaRate: 0 | 9 | 19;
    disbursementDzd?: number;
    paymentMethod?: 'especes' | 'cheque' | 'virement' | 'baridimob';
    notes?: string;
  }) => {
    const selectedEntries = timeEntries.filter(
      (e) => belongsToActiveBranch(e) && params.selectedIds.includes(e.id)
    );
    const nextIdx = feeInvoices.filter(belongsToActiveBranch).length + 1;
    const invoiceNumber = `HNR-${new Date().getFullYear()}-${String(nextIdx).padStart(5, '0')}`;

    const built = buildFeeInvoiceFromTimeEntries({
      accountId: currentAccountId || '',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      staffId: currentStaffId || '',
      matterId: params.matterId,
      matterNumber: params.matterNumber,
      clientId: params.clientId,
      clientName: params.clientName,
      selectedEntries,
      tvaRate: params.tvaRate,
      disbursementDzd: params.disbursementDzd,
      paymentMethod: params.paymentMethod,
      invoiceNumber,
      notes: params.notes,
    });

    if (!built.ok) {
      return built;
    }

    // Bridge generated fee invoice to Unified Finance & SCF
    const invoiceToSave: LegalFeeInvoice = { ...built.invoice };
    if (Number(invoiceToSave.totalTtcDzd || 0) > 0 && activeBusinessId && activeBranchId) {
      try {
        const matchedEntity = latestRef.current.entities.find(
          (e) =>
            (invoiceToSave.clientId && e.id === invoiceToSave.clientId) ||
            e.nameFr?.trim().toLowerCase() === (invoiceToSave.clientName || '').trim().toLowerCase()
        );
        const mappedMethod =
          params.paymentMethod === 'especes'
            ? 'cash'
            : params.paymentMethod === 'cheque'
            ? 'cheque'
            : 'bank_transfer';
        const partyRes = atriumActions.ensurePartyForEntity({
          businessId: activeBusinessId,
          branchId: activeBranchId,
          sourceVertical: 'legal_accounting',
          entityType: 'legal_client',
          entityId: matchedEntity?.id || invoiceToSave.clientId || invoiceToSave.id,
          partyKind: matchedEntity?.clientType === 'personne_morale' ? 'company' : 'person',
          displayName: invoiceToSave.clientName || 'Client Cabinet',
          phone: matchedEntity?.phone,
          nif: matchedEntity?.ninOrNif,
        });
        const partyId = partyRes.party.id;
        invoiceToSave.crmPartyId = invoiceToSave.crmPartyId || partyId;
        const createdDoc = atriumActions.createUnifiedDocument({
          docType: 'facture',
          sourceVertical: 'legal_accounting',
          partyId,
          partyName: invoiceToSave.clientName || 'Client Cabinet',
          partyPhone: matchedEntity?.phone,
          docDate: (invoiceToSave.issueDate || new Date().toISOString()).slice(0, 10),
          paymentMethod: mappedMethod,
          isCashFiscalStampEnabled: Number(invoiceToSave.timbreDzd || 0) > 0,
          sourceEntityType: 'legal_fee_invoice',
          sourceEntityId: invoiceToSave.id,
          items: [
            {
              description: `Note d'honoraires ${invoiceToSave.invoiceNumber}${invoiceToSave.matterNumber ? ` · ${invoiceToSave.matterNumber}` : ''}`,
              isService: true,
              quantity: 1,
              unit: 'forfait',
              unitPriceHt: Number(invoiceToSave.feesHtDzd || 0) + Number(invoiceToSave.disbursementsDzd || 0),
              tvaPercent: Number(invoiceToSave.tvaRate || 0),
            },
          ],
          issueImmediately: true,
        });
        invoiceToSave.unifiedDocumentId = createdDoc.id;

        const activeCurrency = selectCurrentBusinessConfigFromState(getGlobalState())?.currency || 'DZD';
        const ttcCentimes = dzdToCentimes(Number(invoiceToSave.totalTtcDzd || 0));
        const htCentimes = dzdToCentimes(Number(invoiceToSave.feesHtDzd || 0) + Number(invoiceToSave.disbursementsDzd || 0));
        const tvaCentimes = dzdToCentimes(Number(invoiceToSave.tvaDzd || 0));
        const timbreCentimes = Math.max(0, ttcCentimes - htCentimes - tvaCentimes);
        const lines: Array<{
          accountCode: string;
          accountLabel: string;
          partyName: string;
          debitCentimes: number;
          creditCentimes: number;
        }> = [
          {
            accountCode: '411000',
            accountLabel: 'Clients — Honoraires à recouvrer',
            partyName: invoiceToSave.clientName || 'Client Cabinet',
            debitCentimes: ttcCentimes,
            creditCentimes: 0,
          },
          {
            accountCode: '706000',
            accountLabel: 'Honoraires & prestations juridiques',
            partyName: invoiceToSave.clientName || 'Client Cabinet',
            debitCentimes: 0,
            creditCentimes: Math.min(htCentimes, ttcCentimes),
          },
        ];
        if (tvaCentimes > 0 && htCentimes + tvaCentimes <= ttcCentimes) {
          lines.push({
            accountCode: '445710',
            accountLabel: 'TVA collectée',
            partyName: invoiceToSave.clientName || 'Client Cabinet',
            debitCentimes: 0,
            creditCentimes: tvaCentimes,
          });
        }
        if (timbreCentimes > 0) {
          lines.push({
            accountCode: '447000',
            accountLabel: 'Droits de timbre perçus',
            partyName: invoiceToSave.clientName || 'Client Cabinet',
            debitCentimes: 0,
            creditCentimes: timbreCentimes,
          });
        }
        const scfRes = atriumActions.postManualJournalEntry({
          journalCode: 'VE',
          entryDate: (invoiceToSave.issueDate || new Date().toISOString()).slice(0, 10),
          pieceRef: invoiceToSave.invoiceNumber,
          libelle: `Note d'honoraires ${invoiceToSave.invoiceNumber} · ${invoiceToSave.clientName}`,
          sourceVertical: 'legal_accounting',
          sourceEventType: 'sale_invoice',
          sourceDocId: invoiceToSave.id,
          idempotencyKey: `legal_inv_scf_${invoiceToSave.id}`,
          currency: activeCurrency,
          fxRate: 1,
          lines,
          silentSuccessToast: true,
        });
        if (scfRes?.ok && scfRes.entry?.id) {
          invoiceToSave.journalEntryId = scfRes.entry.id;
        }
      } catch {
        // Non-blocking in isolated/offline environments without initialized store org
      }
    }

    const updatedMap = new Map(built.updatedTimeEntries.map((u) => [u.id, u]));
    setTimeEntries((prev) => prev.map((t) => updatedMap.get(t.id) || t));

    const feeInvoicesContract = createCollectionContract<LegalFeeInvoice>({
      table: 'legal_invoices',
      vertical: 'legal_accounting',
      getItems: () => latestRef.current.feeInvoices,
      setItems: setFeeInvoices,
      scope: {
        getBusinessId: () => activeBusinessId,
        getBranchId: () => activeBranchId,
        getLanguage: () => language,
        getActorStaffId: () => currentStaffId,
        scopeItem: (entry) => withBranch(entry),
      },
      remote: {
        upsert: (entry) => legalService.upsertFeeInvoice(entry),
      },
    });
    emitGuideAction('add_finance_entry');
    void feeInvoicesContract.create(invoiceToSave, {
      entityLabel: invoiceToSave.invoiceNumber,
      summary: {
        fr: `Note d'honoraires ${invoiceToSave.invoiceNumber} créée`,
        en: `Fee invoice ${invoiceToSave.invoiceNumber} created`,
        ar: `تم إنشاء فاتورة الأتعاب ${invoiceToSave.invoiceNumber}`,
      },
    });

    built.updatedTimeEntries.forEach((te) => {
      trackLegalWrite('legal_time_entries', te.id, te.description || te.id, () =>
        legalService.upsertTimeEntry(te)
      );
    });

    return { ...built, invoice: invoiceToSave };
  };

  const deleteFeeInvoice = (id: string) => {
    const existing = latestRef.current.feeInvoices.find((inv) => inv.id === id);
    if (!existing) return;
    const snap = cloneSnapshot(existing);
    setFeeInvoices((prev) => prev.filter((inv) => inv.id !== id));
    const opId = generateIdempotencyKey('legal');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'legal_accounting',
      operationType: 'delete',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: snap.invoiceNumber,
      summary: pickLocalizedText(language, {
        fr: `Note d'honoraires ${snap.invoiceNumber} supprimée`,
        en: `Fee invoice ${snap.invoiceNumber} deleted`,
        ar: `تم حذف فاتورة الأتعاب ${snap.invoiceNumber}`,
      }),
      undo: () => {
        const re = cloneSnapshot(snap);
        setFeeInvoices((prev) => (prev.some((inv) => inv.id === re.id) ? prev : [re, ...prev]));
        trackLegalWrite('legal_invoices', re.id, re.invoiceNumber, () =>
          syncCoordinator
            .restoreRow('legal_invoices', re.id, currentStaffId)
            .then(() => legalService.upsertFeeInvoice(re)),
          { emitPillToast: true }
        );
      },
      redo: () => {
        setFeeInvoices((prev) => prev.filter((inv) => inv.id !== snap.id));
        trackLegalWrite('legal_invoices', snap.id, snap.invoiceNumber, () =>
          legalService.deleteFeeInvoice(snap.id, currentStaffId),
          { emitPillToast: true }
        );
      },
    });
    trackLegalWrite('legal_invoices', id, snap.invoiceNumber, () =>
      legalService.deleteFeeInvoice(id, currentStaffId),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const updateFeeInvoiceStatus = (
    id: string,
    status: LegalFeeInvoice['status'],
    paidAmountDzd?: number
  ) => {
    const existing = latestRef.current.feeInvoices.find((inv) => inv.id === id);
    if (!existing) return;
    const prevSnap = cloneSnapshot(existing);
    const next: LegalFeeInvoice = {
      ...existing,
      status,
      paidAmountDzd:
        paidAmountDzd !== undefined
          ? paidAmountDzd
          : status === 'Paid'
          ? existing.totalTtcDzd
          : existing.paidAmountDzd,
      version: (existing.version || 1) + 1,
    };
    const nextSnap = cloneSnapshot(next);
    setFeeInvoices((prev) => prev.map((inv) => (inv.id === id ? next : inv)));

    if (status === 'Paid' && existing.status !== 'Paid' && Number(next.totalTtcDzd || 0) > 0 && activeBusinessId && activeBranchId) {
      try {
        const partyId =
          next.crmPartyId ||
          atriumActions.ensurePartyForEntity({
            businessId: activeBusinessId,
            branchId: activeBranchId,
            sourceVertical: 'legal_accounting',
            entityType: 'legal_client',
            entityId: next.clientId || next.id,
            partyKind: 'person',
            displayName: next.clientName || 'Client Cabinet',
          }).party.id;
        atriumActions.recordUnifiedPayment({
          sourceVertical: 'legal_accounting',
          partyId,
          partyName: next.clientName || 'Client Cabinet',
          method: 'bank_transfer',
          direction: 'inflow',
          amountDzd: Math.max(0, Number(next.paidAmountDzd || 0) - Number(existing.paidAmountDzd || 0)) || next.totalTtcDzd,
          paymentDate: new Date().toISOString().slice(0, 10),
          allocations: next.unifiedDocumentId
            ? [{ documentId: next.unifiedDocumentId, requestedDzd: next.totalTtcDzd }]
            : [],
          idempotencyKey: `legal_inv_paid_${next.id}`,
        });
      } catch {
        // Non-blocking in isolated/offline environments
      }
    }

    const opId = generateIdempotencyKey('legal');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'legal_accounting',
      operationType: 'edit',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: nextSnap.invoiceNumber,
      summary: pickLocalizedText(language, {
        fr: `Statut facture ${nextSnap.invoiceNumber} → ${status}`,
        en: `Invoice ${nextSnap.invoiceNumber} status → ${status}`,
        ar: `تم تحديث حالة الفاتورة ${nextSnap.invoiceNumber}`,
      }),
      undo: () => {
        setFeeInvoices((prev) => prev.map((inv) => (inv.id === prevSnap.id ? cloneSnapshot(prevSnap) : inv)));
        trackLegalWrite('legal_invoices', prevSnap.id, prevSnap.invoiceNumber, () =>
          legalService.upsertFeeInvoice(prevSnap),
          { emitPillToast: true }
        );
      },
      redo: () => {
        setFeeInvoices((prev) => prev.map((inv) => (inv.id === nextSnap.id ? cloneSnapshot(nextSnap) : inv)));
        trackLegalWrite('legal_invoices', nextSnap.id, nextSnap.invoiceNumber, () =>
          legalService.upsertFeeInvoice(nextSnap),
          { emitPillToast: true }
        );
      },
    });
    trackLegalWrite('legal_invoices', id, nextSnap.invoiceNumber, () =>
      legalService.upsertFeeInvoice(nextSnap),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const addHoliday = (entry: Omit<LegalHolidayEntry, 'id' | 'accountId' | 'businessId' | 'branchId' | 'createdAt'>) => {
    const newHoliday = withBranch<LegalHolidayEntry>({
      ...entry,
      id: `hol_${Date.now().toString(36)}`,
      accountId: currentAccountId || '',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      createdAt: new Date().toISOString(),
    });
    const snap = cloneSnapshot(newHoliday);
    setHolidays((prev) => [newHoliday, ...prev]);
    const opId = generateIdempotencyKey('leg');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'legal_accounting',
      operationType: 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: newHoliday.label || newHoliday.holidayDate,
      summary: pickLocalizedText(language, {
        fr: `Jour férié ${newHoliday.label || newHoliday.holidayDate} ajouté`,
        en: `Holiday ${newHoliday.label || newHoliday.holidayDate} added`,
        ar: `تمت إضافة العطلة ${newHoliday.label || newHoliday.holidayDate}`,
      }),
      undo: () => {
        setHolidays((prev) => prev.filter((h) => h.id !== snap.id));
        trackLegalWrite('legal_holiday_calendars', snap.id, snap.label || snap.holidayDate, () =>
          legalService.deleteHoliday(snap.id, currentStaffId),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setHolidays((prev) => (prev.some((h) => h.id === re.id) ? prev : [re, ...prev]));
        trackLegalWrite('legal_holiday_calendars', re.id, re.label || re.holidayDate, () =>
          syncCoordinator.restoreRow('legal_holiday_calendars', re.id, currentStaffId).then(() => legalService.upsertHoliday(re)),
          { emitPillToast: true }
        );
      },
    });
    trackLegalWrite('legal_holiday_calendars', newHoliday.id, newHoliday.label || newHoliday.holidayDate, () =>
      legalService.upsertHoliday(newHoliday),
      { opId, undoEntryId: undoEntry?.id }
    );
    return newHoliday;
  };

  const deleteHoliday = (id: string) => {
    const idx = holidays.findIndex((h) => h.id === id);
    const existing = idx >= 0 ? cloneSnapshot(holidays[idx]) : undefined;
    setHolidays((prev) => prev.filter((h) => h.id !== id));
    const opId = generateIdempotencyKey('leg');
    let undoEntryId: string | undefined;
    if (existing) {
      const undoEntry = registerUndoEntry({
        opId,
        syncStatus: 'saving',
        vertical: 'legal_accounting',
        operationType: 'delete',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: existing.label || existing.holidayDate,
        summary: pickLocalizedText(language, {
          fr: `Jour férié ${existing.label || existing.holidayDate} supprimé`,
          en: `Holiday ${existing.label || existing.holidayDate} deleted`,
          ar: `تم حذف العطلة ${existing.label || existing.holidayDate}`,
        }),
        undo: () => {
          restoreAt(setHolidays, existing, idx);
          trackLegalWrite('legal_holiday_calendars', existing.id, existing.label || existing.holidayDate, () =>
            syncCoordinator.restoreRow('legal_holiday_calendars', existing.id, currentStaffId).then(() => legalService.upsertHoliday(cloneSnapshot(existing))),
            { emitPillToast: true }
          );
        },
        redo: () => {
          setHolidays((prev) => prev.filter((h) => h.id !== existing.id));
          trackLegalWrite('legal_holiday_calendars', existing.id, existing.label || existing.holidayDate, () =>
            legalService.deleteHoliday(existing.id, currentStaffId),
            { emitPillToast: true }
          );
        },
      });
      undoEntryId = undoEntry?.id;
    }
    trackLegalWrite('legal_holiday_calendars', id, existing?.label || existing?.holidayDate || id, () =>
      legalService.deleteHoliday(id, currentStaffId),
      { opId, undoEntryId, emitPillToast: !existing }
    );
  };

  const recalculateDeadlinesByHolidays = () => {
    const branchHolidays = holidays.filter((h) => belongsToActiveBranch(h) && h.isActive);
    const activeDates = branchHolidays.map((h) => h.holidayDate);
    const result = recalculateDeadlinesWithHolidays(
      deadlines.filter(belongsToActiveBranch),
      branchHolidays
    );
    if (result.recalculatedCount > 0) {
      const updatedMap = new Map(result.updated.map((u) => [u.id, u]));
      setDeadlines((prev) => prev.map((d) => updatedMap.get(d.id) || d));
      result.updated.forEach((d) => {
        trackLegalWrite('legal_deadlines', d.id, d.caseNumber, () =>
          legalService.upsertCpcaDeadline(d)
        );
      });
    }
    trackLegalWrite('legal_deadlines', activeBranchId, 'CPCA Holidays Recalc', () =>
      legalService.recalculateDeadlinesOnHolidaysRpc(activeBranchId, activeDates),
      { emitPillToast: true }
    );
    return result.recalculatedCount;
  };

  const executeGuardedEscrowRelease = (params: {
    escrowId: string;
    payoutAmountDzd: number;
    pinEntered: string;
    actorName: string;
    notes?: string;
    requireCadastre?: boolean;
  }): { ok: boolean; reason?: string; escrow?: EscrowAccount } => {
    const account = escrowAccounts.find((a) => a.id === params.escrowId);
    if (!account) {
      return { ok: false, reason: 'Compte séquestre introuvable.' };
    }
    const validation = validateEscrowGuardedRelease({
      account,
      payoutAmountDzd: params.payoutAmountDzd,
      pinEntered: params.pinEntered,
      requireCadastre: params.requireCadastre ?? true,
    });
    if (!validation.allowed) {
      return { ok: false, reason: validation.reason };
    }

    const newBalance = Math.max(0, account.currentBalanceDzd - params.payoutAmountDzd);
    const updated: EscrowAccount = {
      ...account,
      totalDisbursedDzd: account.totalDisbursedDzd + params.payoutAmountDzd,
      currentBalanceDzd: newBalance,
      isLocked: newBalance > 0,
      transactions: [
        {
          id: `tx_${Date.now().toString(36)}`,
          escrowAccountId: account.id,
          date: new Date().toISOString().split('T')[0],
          type: 'seller_final_payout',
          amountDzd: params.payoutAmountDzd,
          paymentMode: 'virement_bancaire',
          bankReference: `VIR-ESC-${Date.now().toString().slice(-6)}`,
          authorizedByStaff: params.actorName,
          notes: params.notes || 'Déblocage contrôlé CARPA',
        },
        ...account.transactions,
      ],
      version: (account.version || 1) + 1,
    };

    updateEscrowAccount(updated);
    trackLegalWrite('legal_escrow_accounts', updated.id, updated.matterReference || updated.clientName, () =>
      legalService.upsertEscrowLedger(updated)
    );
    trackLegalWrite('legal_escrow_accounts', account.id, account.matterReference || account.clientName, () =>
      legalService.releaseEscrowGuardedRpc({
        escrowId: account.id,
        payoutDzd: params.payoutAmountDzd,
        pinEntered: params.pinEntered,
        requiredPinHash: account.releasePinHash,
        requireCadastre: params.requireCadastre ?? true,
        actorName: params.actorName,
        notes: params.notes,
      }),
      { emitPillToast: true }
    );

    return { ok: true, escrow: updated };
  };

  const addDocTemplate = (tpl: Omit<LegalDocTemplate, 'id' | 'accountId' | 'businessId' | 'branchId' | 'createdAt'>) => {
    const created = withBranch<LegalDocTemplate>({
      ...tpl,
      id: `tpl_${Date.now().toString(36)}`,
      accountId: currentAccountId || '',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      createdAt: new Date().toISOString(),
    });
    const snap = cloneSnapshot(created);
    setDocTemplates((prev) => [created, ...prev]);
    const opId = generateIdempotencyKey('leg');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'legal_accounting',
      operationType: 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: created.title || created.id,
      summary: pickLocalizedText(language, {
        fr: `Modèle ${created.title || created.id} ajouté`,
        en: `Template ${created.title || created.id} added`,
        ar: `تمت إضافة النموذج ${created.title || created.id}`,
      }),
      undo: () => {
        setDocTemplates((prev) => prev.filter((t) => t.id !== snap.id));
        trackLegalWrite('legal_doc_templates', snap.id, snap.title || snap.id, () =>
          syncCoordinator.softDeleteRow('legal_doc_templates', snap.id, currentStaffId).then((r) => r.success),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setDocTemplates((prev) => (prev.some((t) => t.id === re.id) ? prev : [re, ...prev]));
        trackLegalWrite('legal_doc_templates', re.id, re.title || re.id, () =>
          syncCoordinator.restoreRow('legal_doc_templates', re.id, currentStaffId).then(() => legalService.upsertDocTemplate(re)),
          { emitPillToast: true }
        );
      },
    });
    trackLegalWrite('legal_doc_templates', created.id, created.title || created.id, () =>
      legalService.upsertDocTemplate(created),
      { opId, undoEntryId: undoEntry?.id }
    );
    return created;
  };

  const addBailiffAct = (act: LegalBailiffAct) => {
    const scoped = withBranch(act);
    const snap = cloneSnapshot(scoped);
    setBailiffActs((prev) => [scoped, ...prev]);
    const opId = generateIdempotencyKey('leg');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'legal_accounting',
      operationType: 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: scoped.actNumber || scoped.recipientName || scoped.id,
      summary: pickLocalizedText(language, {
        fr: `Acte huissier ${scoped.actNumber || scoped.recipientName} ajouté`,
        en: `Bailiff act ${scoped.actNumber || scoped.recipientName} added`,
        ar: `تمت إضافة محضر المحضر القضائي ${scoped.actNumber || scoped.recipientName}`,
      }),
      undo: () => {
        setBailiffActs((prev) => prev.filter((a) => a.id !== snap.id));
        trackLegalWrite('legal_bailiff_acts', snap.id, snap.actNumber || snap.recipientName || snap.id, () =>
          syncCoordinator.softDeleteRow('legal_bailiff_acts', snap.id, currentStaffId).then((r) => r.success),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setBailiffActs((prev) => (prev.some((a) => a.id === re.id) ? prev : [re, ...prev]));
        trackLegalWrite('legal_bailiff_acts', re.id, re.actNumber || re.recipientName || re.id, () =>
          syncCoordinator.restoreRow('legal_bailiff_acts', re.id, currentStaffId).then(() => legalService.upsertBailiffAct(re)),
          { emitPillToast: true }
        );
      },
    });
    trackLegalWrite('legal_bailiff_acts', scoped.id, scoped.actNumber || scoped.recipientName || scoped.id, () =>
      legalService.upsertBailiffAct(scoped),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const updateBailiffAct = (act: LegalBailiffAct) => {
    const existing = latestRef.current.bailiffActs.find((a) => a.id === act.id);
    const prevSnap = existing ? cloneSnapshot(existing) : null;
    const scoped = withBranch(act);
    const nextSnap = cloneSnapshot(scoped);
    setBailiffActs((prev) => prev.map((a) => (a.id === scoped.id ? scoped : a)));
    const opId = generateIdempotencyKey('leg');
    let undoEntryId: string | undefined;
    if (prevSnap) {
      const undoEntry = registerUndoEntry({
        opId,
        syncStatus: 'saving',
        vertical: 'legal_accounting',
        operationType: 'edit',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: scoped.actNumber || scoped.recipientName || scoped.id,
        summary: pickLocalizedText(language, {
          fr: `Acte huissier ${scoped.actNumber || scoped.recipientName} modifié`,
          en: `Bailiff act ${scoped.actNumber || scoped.recipientName} updated`,
          ar: `تم تعديل محضر المحضر القضائي ${scoped.actNumber || scoped.recipientName}`,
        }),
        undo: () => {
          const prevCopy = cloneSnapshot(prevSnap);
          setBailiffActs((prev) => prev.map((a) => (a.id === prevCopy.id ? prevCopy : a)));
          trackLegalWrite('legal_bailiff_acts', prevCopy.id, prevCopy.actNumber || prevCopy.recipientName || prevCopy.id, () =>
            legalService.upsertBailiffAct(prevCopy),
            { emitPillToast: true }
          );
        },
        redo: () => {
          const nextCopy = cloneSnapshot(nextSnap);
          setBailiffActs((prev) => prev.map((a) => (a.id === nextCopy.id ? nextCopy : a)));
          trackLegalWrite('legal_bailiff_acts', nextCopy.id, nextCopy.actNumber || nextCopy.recipientName || nextCopy.id, () =>
            legalService.upsertBailiffAct(nextCopy),
            { emitPillToast: true }
          );
        },
      });
      undoEntryId = undoEntry?.id;
    }
    trackLegalWrite('legal_bailiff_acts', scoped.id, scoped.actNumber || scoped.recipientName || scoped.id, () =>
      legalService.upsertBailiffAct(scoped),
      { opId, undoEntryId, emitPillToast: !prevSnap }
    );
  };

  const addArbitrationTimeline = (params: {
    matterId?: string;
    matterNumber?: string;
    arbitrationSeat: string;
    rulesFramework: string;
    tribunalChair?: string;
    claimantName: string;
    respondentName: string;
    amountInDisputeDzd: number;
    startDate: string;
  }) => {
    const nextIdx = arbitrationTimelines.filter(belongsToActiveBranch).length + 1;
    const created = withBranch<LegalArbitrationTimeline>({
      id: `arb_${Date.now().toString(36)}`,
      accountId: currentAccountId || '',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      staffId: currentStaffId || '',
      caseCode: `ARB-${new Date().getFullYear()}-${String(nextIdx).padStart(5, '0')}`,
      matterId: params.matterId,
      matterNumber: params.matterNumber,
      arbitrationSeat: params.arbitrationSeat,
      rulesFramework: params.rulesFramework,
      tribunalChair: params.tribunalChair,
      claimantName: params.claimantName,
      respondentName: params.respondentName,
      amountInDisputeCentimes: Math.round((Number(params.amountInDisputeDzd) || 0) * 100),
      phase: 'Constitution du Tribunal',
      milestones: createDefaultArbitrationMilestones(params.startDate),
      status: 'active',
      version: 1,
      createdAt: new Date().toISOString(),
    });
    const snap = cloneSnapshot(created);
    setArbitrationTimelines((prev) => [created, ...prev]);
    const opId = generateIdempotencyKey('leg');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'legal_accounting',
      operationType: 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: created.caseCode,
      summary: pickLocalizedText(language, {
        fr: `Arbitrage ${created.caseCode} créé`,
        en: `Arbitration ${created.caseCode} created`,
        ar: `تم إنشاء التحكيم ${created.caseCode}`,
      }),
      undo: () => {
        setArbitrationTimelines((prev) => prev.filter((a) => a.id !== snap.id));
        trackLegalWrite('legal_arbitration_timelines', snap.id, snap.caseCode, () =>
          syncCoordinator.softDeleteRow('legal_arbitration_timelines', snap.id, currentStaffId).then((r) => r.success),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setArbitrationTimelines((prev) => (prev.some((a) => a.id === re.id) ? prev : [re, ...prev]));
        trackLegalWrite('legal_arbitration_timelines', re.id, re.caseCode, () =>
          syncCoordinator.restoreRow('legal_arbitration_timelines', re.id, currentStaffId).then(() => legalService.upsertArbitrationTimeline(re)),
          { emitPillToast: true }
        );
      },
    });
    trackLegalWrite('legal_arbitration_timelines', created.id, created.caseCode, () =>
      legalService.upsertArbitrationTimeline(created),
      { opId, undoEntryId: undoEntry?.id }
    );
    return created;
  };

  const updateArbitrationTimeline = (arb: LegalArbitrationTimeline) => {
    const existing = latestRef.current.arbitrationTimelines.find((a) => a.id === arb.id);
    const prevSnap = existing ? cloneSnapshot(existing) : null;
    const scoped = withBranch(arb);
    const nextSnap = cloneSnapshot(scoped);
    setArbitrationTimelines((prev) => prev.map((a) => (a.id === scoped.id ? scoped : a)));
    const opId = generateIdempotencyKey('leg');
    let undoEntryId: string | undefined;
    if (prevSnap) {
      const undoEntry = registerUndoEntry({
        opId,
        syncStatus: 'saving',
        vertical: 'legal_accounting',
        operationType: 'edit',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: scoped.caseCode,
        summary: pickLocalizedText(language, {
          fr: `Arbitrage ${scoped.caseCode} mis à jour`,
          en: `Arbitration ${scoped.caseCode} updated`,
          ar: `تم تحديث التحكيم ${scoped.caseCode}`,
        }),
        undo: () => {
          const prevCopy = cloneSnapshot(prevSnap);
          setArbitrationTimelines((prev) => prev.map((a) => (a.id === prevCopy.id ? prevCopy : a)));
          trackLegalWrite('legal_arbitration_timelines', prevCopy.id, prevCopy.caseCode, () =>
            legalService.upsertArbitrationTimeline(prevCopy),
            { emitPillToast: true }
          );
        },
        redo: () => {
          const nextCopy = cloneSnapshot(nextSnap);
          setArbitrationTimelines((prev) => prev.map((a) => (a.id === nextCopy.id ? nextCopy : a)));
          trackLegalWrite('legal_arbitration_timelines', nextCopy.id, nextCopy.caseCode, () =>
            legalService.upsertArbitrationTimeline(nextCopy),
            { emitPillToast: true }
          );
        },
      });
      undoEntryId = undoEntry?.id;
    }
    trackLegalWrite('legal_arbitration_timelines', scoped.id, scoped.caseCode, () =>
      legalService.upsertArbitrationTimeline(scoped),
      { opId, undoEntryId, emitPillToast: !prevSnap }
    );
  };

  const addClientLedger = (book: LegalClientLedgerBook) => {
    const scoped = withBranch(book);
    const snap = cloneSnapshot(scoped);
    setClientLedgers((prev) => [scoped, ...prev]);
    const opId = generateIdempotencyKey('leg');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'legal_accounting',
      operationType: 'create',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      entityLabel: scoped.clientName || scoped.id,
      summary: pickLocalizedText(language, {
        fr: `Grand livre client ${scoped.clientName || scoped.id} ajouté`,
        en: `Client ledger ${scoped.clientName || scoped.id} added`,
        ar: `تمت إضافة دفتر العميل ${scoped.clientName || scoped.id}`,
      }),
      undo: () => {
        setClientLedgers((prev) => prev.filter((b) => b.id !== snap.id));
        trackLegalWrite('legal_client_ledgers', snap.id, snap.clientName || snap.id, () =>
          syncCoordinator.softDeleteRow('legal_client_ledgers', snap.id, currentStaffId).then((r) => r.success),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setClientLedgers((prev) => (prev.some((b) => b.id === re.id) ? prev : [re, ...prev]));
        trackLegalWrite('legal_client_ledgers', re.id, re.clientName || re.id, () =>
          syncCoordinator.restoreRow('legal_client_ledgers', re.id, currentStaffId).then(() => legalService.upsertClientLedger(re)),
          { emitPillToast: true }
        );
      },
    });
    trackLegalWrite('legal_client_ledgers', scoped.id, scoped.clientName || scoped.id, () =>
      legalService.upsertClientLedger(scoped),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const updateClientLedger = (book: LegalClientLedgerBook) => {
    const existing = latestRef.current.clientLedgers.find((b) => b.id === book.id);
    const prevSnap = existing ? cloneSnapshot(existing) : null;
    const scoped = withBranch(book);
    const nextSnap = cloneSnapshot(scoped);
    setClientLedgers((prev) => prev.map((b) => (b.id === scoped.id ? scoped : b)));
    const opId = generateIdempotencyKey('leg');
    let undoEntryId: string | undefined;
    if (prevSnap) {
      const undoEntry = registerUndoEntry({
        opId,
        syncStatus: 'saving',
        vertical: 'legal_accounting',
        operationType: 'edit',
        businessId: activeBusinessId,
        branchId: activeBranchId,
        entityLabel: scoped.clientName || scoped.id,
        summary: pickLocalizedText(language, {
          fr: `Grand livre client ${scoped.clientName || scoped.id} modifié`,
          en: `Client ledger ${scoped.clientName || scoped.id} updated`,
          ar: `تم تعديل دفتر العميل ${scoped.clientName || scoped.id}`,
        }),
        undo: () => {
          const prevCopy = cloneSnapshot(prevSnap);
          setClientLedgers((prev) => prev.map((b) => (b.id === prevCopy.id ? prevCopy : b)));
          trackLegalWrite('legal_client_ledgers', prevCopy.id, prevCopy.clientName || prevCopy.id, () =>
            legalService.upsertClientLedger(prevCopy),
            { emitPillToast: true }
          );
        },
        redo: () => {
          const nextCopy = cloneSnapshot(nextSnap);
          setClientLedgers((prev) => prev.map((b) => (b.id === nextCopy.id ? nextCopy : b)));
          trackLegalWrite('legal_client_ledgers', nextCopy.id, nextCopy.clientName || nextCopy.id, () =>
            legalService.upsertClientLedger(nextCopy),
            { emitPillToast: true }
          );
        },
      });
      undoEntryId = undoEntry?.id;
    }
    trackLegalWrite('legal_client_ledgers', scoped.id, scoped.clientName || scoped.id, () =>
      legalService.upsertClientLedger(scoped),
      { opId, undoEntryId, emitPillToast: !prevSnap }
    );
  };

  const scopedEntities = useMemo(() => entities.filter(belongsToActiveBranch), [entities, belongsToActiveBranch]);
  const scopedMatters = useMemo(() => matters.filter(belongsToActiveBranch), [matters, belongsToActiveBranch]);
  const scopedHearings = useMemo(() => hearings.filter(belongsToActiveBranch), [hearings, belongsToActiveBranch]);
  const scopedDeadlines = useMemo(() => deadlines.filter(belongsToActiveBranch), [deadlines, belongsToActiveBranch]);
  const scopedNotaryDeeds = useMemo(() => notaryDeeds.filter(belongsToActiveBranch), [notaryDeeds, belongsToActiveBranch]);
  const scopedEscrowAccounts = useMemo(() => escrowAccounts.filter(belongsToActiveBranch), [escrowAccounts, belongsToActiveBranch]);
  const scopedScfEntries = useMemo(() => scfEntries.filter(belongsToActiveBranch), [scfEntries, belongsToActiveBranch]);
  const scopedCashReceipts = useMemo(() => cashReceipts.filter(belongsToActiveBranch), [cashReceipts, belongsToActiveBranch]);
  const scopedTimeEntries = useMemo(() => timeEntries.filter(belongsToActiveBranch), [timeEntries, belongsToActiveBranch]);
  const scopedFeeInvoices = useMemo(() => feeInvoices.filter(belongsToActiveBranch), [feeInvoices, belongsToActiveBranch]);
  const scopedHolidays = useMemo(() => {
    const filtered = holidays.filter(belongsToActiveBranch);
    if (filtered.length > 0) return filtered;
    const nowIso = new Date().toISOString();
    return DEFAULT_ALGERIAN_HOLIDAY_CALENDAR.map((h, idx) => ({
      id: `hol_dz_${activeBranchId}_${idx + 1}`,
      accountId: currentAccountId || '',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      holidayDate: h.holidayDate,
      label: h.label,
      labelAr: h.labelAr,
      holidayKind: h.holidayKind,
      isActive: true,
      createdAt: nowIso,
    }));
  }, [holidays, belongsToActiveBranch, activeBranchId, activeBusinessId, currentAccountId]);
  const scopedDocTemplates = useMemo(() => {
    const filtered = docTemplates.filter(belongsToActiveBranch);
    if (filtered.length > 0) return filtered;
    const nowIso = new Date().toISOString();
    return DEFAULT_LEGAL_DOC_TEMPLATES.map((tpl) => ({
      ...tpl,
      accountId: currentAccountId || '',
      businessId: activeBusinessId,
      branchId: activeBranchId,
      createdAt: nowIso,
    }));
  }, [docTemplates, belongsToActiveBranch, activeBranchId, activeBusinessId, currentAccountId]);
  const scopedBailiffActs = useMemo(() => bailiffActs.filter(belongsToActiveBranch), [bailiffActs, belongsToActiveBranch]);
  const scopedArbitrationTimelines = useMemo(() => arbitrationTimelines.filter(belongsToActiveBranch), [arbitrationTimelines, belongsToActiveBranch]);
  const scopedClientLedgers = useMemo(() => clientLedgers.filter(belongsToActiveBranch), [clientLedgers, belongsToActiveBranch]);

  return guardCategoryHookApi({
    category: 'legal_accounting',
    getPermissionState: () => buildPermissionStateFromAppState(getGlobalState()),
    onBlocked: () => {
      const st = getGlobalState();
      const msg = getAuditorBlockedMessage(st.language);
      atriumActions.showToast({ type: 'error', title: msg.title, message: msg.message, category: 'legal_accounting' });
    },
    api: {
      entities: scopedEntities,
      matters: scopedMatters,
      hearings: scopedHearings,
      deadlines: scopedDeadlines,
      notaryDeeds: scopedNotaryDeeds,
      escrowAccounts: scopedEscrowAccounts,
      scfEntries: scopedScfEntries,
      cashReceipts: scopedCashReceipts,
      timeEntries: scopedTimeEntries,
      feeInvoices: scopedFeeInvoices,
      holidays: scopedHolidays,
      docTemplates: scopedDocTemplates,
      bailiffActs: scopedBailiffActs,
      arbitrationTimelines: scopedArbitrationTimelines,
      clientLedgers: scopedClientLedgers,
      dailyClosure,
      addEntity,
      addMatter,
      updateMatter,
      deleteMatter,
      addHearing,
      updateHearing,
      deleteHearing,
      addCPCADeadline,
      updateCPCADeadline,
      addNotaryDeed,
      updateNotaryDeed,
      updateEscrowAccount,
      executeGuardedEscrowRelease,
      addSCFEntry,
      addCashReceipt,
      updateDailyClosure,
      addTimeEntry,
      deleteTimeEntry,
      generateFeeInvoiceFromEntries,
      deleteFeeInvoice,
      updateFeeInvoiceStatus,
      addHoliday,
      deleteHoliday,
      recalculateDeadlinesByHolidays,
      addDocTemplate,
      addBailiffAct,
      updateBailiffAct,
      addArbitrationTimeline,
      updateArbitrationTimeline,
      addClientLedger,
      updateClientLedger,
      resetLegalMockData,
    },
  });
};

