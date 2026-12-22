import { useMemo, useCallback, useEffect, useRef } from 'react';
import {
  MedicalPatient,
  MedicalConsultation,
  MedicalPrescription,
  MedicalPractitioner,
  DoctorOrdonnanceConfig,
  MedicalAppointmentSlot,
  MedicalLabRecord,
  MedicalCertificateRecord,
  ChifaClaimRecord,
  ClinicConsumableItem,
  DailyCashClosure,
  MedicalChifaBordereau,
  MedicalDoctorPayout,
} from '../../../types';
import {
  atriumActions,
  getGlobalState,
  selectCurrentBusinessConfigFromState,
  showToast,
  useAtriumSelector,
} from '../../../services/store';
import { buildPermissionStateFromAppState, getAuditorBlockedMessage, guardCategoryHookApi } from '../../../utils/auditorGuard';
import { centimesToDzd, dzdToCentimes } from '../../../utils/money';
import { emitGuideAction } from '../../../guide/guideStore';
import {
  cloneSnapshot,
  pickLocalizedText,
  registerUndoEntry,
} from '../../../services/undoEngine';
import {
  isSupabaseConfigured,
  medicalService,
  realtimeService,
  syncCoordinator,
  subscribeConcurrencyResolutions,
  runWithConcurrency,
  toValidUuid,
} from '../../../lib/supabase/index';
import { isDemoModeEnabled, requireTenantAccountId } from '../../../lib/supabase/tenantContext';
import { createCollectionContract, runTrackedSyncWrite } from '../../../lib/dataAccessContract';
import { isPhase2_5TableQuarantined } from '../../../config/featureFlags';
import { generateIdempotencyKey } from '../../../lib/supabase/syncStatusStore';
import { DEMO_SEED_ACCOUNT_ID } from '../../../services/seedData';
import {
  hydrateUnifiedSliceFromRemote,
  pruneUnifiedBranchSlice,
  registerUnifiedCategoryHydrator,
  setUnifiedSliceValue,
  useUnifiedBranchSlice,
} from '../../../lib/unifiedCategoryStore';
import {
  NgapActDefinition,
  NGAP_ACT_DEFINITIONS,
  aggregatePractitionerTurnovers,
  buildChifaBordereauBatch,
  buildChifaSettlementScfDraft,
  buildDoctorPayoutScfDraft,
  consumeConsumableFefo,
  evaluateAppointmentConflict,
  getNgapActDefinition,
  restockConsumableLot,
} from '../../../utils/medicalDepth';

export const INITIAL_PRACTITIONERS: MedicalPractitioner[] = [];
export const DEFAULT_ORDONNANCE_CONFIGS: Record<string, DoctorOrdonnanceConfig> = {};
export const INITIAL_PATIENTS: MedicalPatient[] = [];
export const INITIAL_CONSULTATIONS: MedicalConsultation[] = [];
export const INITIAL_APPOINTMENTS: MedicalAppointmentSlot[] = [];
export const INITIAL_PRESCRIPTIONS: MedicalPrescription[] = [];
export const INITIAL_LAB_RECORDS: MedicalLabRecord[] = [];
export const INITIAL_CERTIFICATES: MedicalCertificateRecord[] = [];
export const INITIAL_CHIFA_CLAIMS: ChifaClaimRecord[] = [];
export const INITIAL_CONSUMABLES: ClinicConsumableItem[] = [];
export const INITIAL_CASH_CLOSURES: DailyCashClosure[] = [];

registerUnifiedCategoryHydrator('medical_clinic', ({ branchId, updatedAfter, onlyTables }) => {
  const should = (tbl: string) => !onlyTables || onlyTables.has(tbl);
  const tier1Tasks: Array<() => Promise<void>> = [];
  const tier2Tasks: Array<() => Promise<void>> = [];

  if (should('medical_staff')) {
    tier1Tasks.push(async () => {
      const rows = await medicalService.fetchPractitioners(branchId, updatedAfter);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'medical_practitioners', rows as MedicalPractitioner[], {
          defaultValue: isDemoModeEnabled() ? INITIAL_PRACTITIONERS : [],
          legacyLocalStorageKey: 'atrium_medical_practitioners_v2',
        });
      }
    });
  }
  if (should('medical_patients')) {
    tier1Tasks.push(async () => {
      const rows = await medicalService.fetchPatients(branchId, updatedAfter);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'patients', rows as MedicalPatient[], {
          legacyLocalStorageKey: 'atrium_medical_patients_v2',
        });
      }
    });
  }
  if (should('medical_appointments')) {
    tier1Tasks.push(async () => {
      const rows = await medicalService.fetchAppointments(branchId, updatedAfter);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'medical_appointments', rows as MedicalAppointmentSlot[], {
          legacyLocalStorageKey: 'atrium_medical_appointments_v2',
        });
      }
    });
  }
  if (should('medical_consultations')) {
    tier1Tasks.push(
      async () => {
        const rows = await medicalService.fetchConsultations(branchId, updatedAfter);
        if (Array.isArray(rows) && rows.length > 0) {
          hydrateUnifiedSliceFromRemote(branchId, 'consultations', rows as MedicalConsultation[], {
            legacyLocalStorageKey: 'atrium_medical_consultations_v2',
          });
        }
      },
      async () => {
        const rows = await medicalService.fetchPrescriptions(branchId, updatedAfter);
        if (Array.isArray(rows) && rows.length > 0) {
          const next = hydrateUnifiedSliceFromRemote(
            branchId,
            'medical_prescriptions',
            rows as MedicalPrescription[],
            { legacyLocalStorageKey: 'atrium_medical_prescriptions_v2' }
          );
          atriumActions.syncGroupBEntities({ medicalPrescriptions: next }, branchId);
        }
      }
    );
    tier2Tasks.push(
      async () => {
        const rows = await medicalService.fetchLabRecords(branchId, updatedAfter);
        if (Array.isArray(rows) && rows.length > 0) {
          hydrateUnifiedSliceFromRemote(branchId, 'medical_labs', rows as MedicalLabRecord[], {
            legacyLocalStorageKey: 'atrium_medical_labs_v2',
          });
        }
      },
      async () => {
        const rows = await medicalService.fetchCertificates(branchId, updatedAfter);
        if (Array.isArray(rows) && rows.length > 0) {
          hydrateUnifiedSliceFromRemote(branchId, 'medical_certificates', rows as MedicalCertificateRecord[], {
            legacyLocalStorageKey: 'atrium_medical_certificates_v2',
          });
        }
      }
    );
  }
  if (should('medical_departments')) {
    tier2Tasks.push(async () => {
      const configs = await medicalService.fetchOrdonnanceConfigs(branchId);
      if (configs && typeof configs === 'object' && Object.keys(configs).length > 0) {
        setUnifiedSliceValue<Record<string, DoctorOrdonnanceConfig>>(
          branchId,
          'medical_doctor_configs',
          (prev) => ({ ...prev, ...(configs as Record<string, DoctorOrdonnanceConfig>) }),
          isDemoModeEnabled() ? DEFAULT_ORDONNANCE_CONFIGS : {},
          'atrium_medical_doctor_configs_v2'
        );
      }
    });
  }
  if (should('medical_consumables')) {
    tier2Tasks.push(async () => {
      const rows = await medicalService.fetchConsumables(branchId, updatedAfter);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'medical_consumables', rows as ClinicConsumableItem[], {
          legacyLocalStorageKey: 'atrium_medical_consumables_v2',
        });
      }
    });
  }
  if (should('medical_invoices')) {
    tier2Tasks.push(
      async () => {
        const rows = await medicalService.fetchChifaClaims(branchId, updatedAfter);
        if (Array.isArray(rows) && rows.length > 0) {
          const next = hydrateUnifiedSliceFromRemote(branchId, 'medical_chifa', rows as ChifaClaimRecord[], {
            legacyLocalStorageKey: 'atrium_medical_chifa_v2',
          });
          atriumActions.syncGroupBEntities({ chifaClaims: next }, branchId);
        }
      },
      async () => {
        const rows = await medicalService.fetchCashClosures(branchId, updatedAfter);
        if (Array.isArray(rows) && rows.length > 0) {
          hydrateUnifiedSliceFromRemote(branchId, 'medical_cash_closures', rows as DailyCashClosure[], {
            legacyLocalStorageKey: 'atrium_medical_cash_closures_v2',
          });
        }
      }
    );
  }
  if (should('medical_cash_closures') && !isPhase2_5TableQuarantined('medical_cash_closures')) {
    tier2Tasks.push(async () => {
      const rows = await medicalService.fetchCashClosures(branchId, updatedAfter);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'medical_cash_closures', rows as DailyCashClosure[], {
          legacyLocalStorageKey: 'atrium_medical_cash_closures_v2',
        });
      }
    });
  }
  if (should('medical_chifa_bordereaux') && !isPhase2_5TableQuarantined('medical_chifa_bordereaux')) {
    tier2Tasks.push(async () => {
      const rows = await medicalService.fetchChifaBordereaux(branchId, updatedAfter);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(
          branchId,
          'medical_chifa_bordereaux',
          rows as MedicalChifaBordereau[],
          { legacyLocalStorageKey: 'atrium_medical_bordereaux_v2' }
        );
      }
    });
  }
  if (should('medical_doctor_payouts') && !isPhase2_5TableQuarantined('medical_doctor_payouts')) {
    tier2Tasks.push(async () => {
      const rows = await medicalService.fetchDoctorPayouts(branchId, updatedAfter);
      if (Array.isArray(rows) && rows.length > 0) {
        hydrateUnifiedSliceFromRemote(branchId, 'medical_doctor_payouts', rows as MedicalDoctorPayout[], {
          legacyLocalStorageKey: 'atrium_medical_doctor_payouts_v2',
        });
      }
    });
  }
  if (should('medical_ngap_acts') && !isPhase2_5TableQuarantined('medical_ngap_acts')) {
    tier2Tasks.push(async () => {
      const rows = await medicalService.fetchNgapActs(branchId);
      if (Array.isArray(rows) && rows.length > 0) {
        setUnifiedSliceValue<NgapActDefinition[]>(
          branchId,
          'medical_ngap_acts',
          rows as NgapActDefinition[],
          () => [...NGAP_ACT_DEFINITIONS],
          'atrium_medical_ngap_acts_v2'
        );
      }
    });
  }

  return { tier1Tasks, tier2Tasks };
});

export const useMedicalData = () => {
  const currentBranchId = useAtriumSelector((s) => s.currentBranchId);
  const currentBusinessId = useAtriumSelector((s) => s.currentBusinessId);
  const currentAccountId = useAtriumSelector((s) => s.account.id);
  const currentStaffId = useAtriumSelector((s) => s.currentUser.id);
  const storeStaff = useAtriumSelector((s) => s.staff);
  const language = useAtriumSelector((s) => s.language);
  const activeBranchId = currentBranchId || 'branch_medical_main';
  const medCtx = useMemo(
    () => ({
      accountId: currentAccountId || '',
      businessId: currentBusinessId || 'biz_medical',
      branchId: activeBranchId,
      staffId: currentStaffId || '',
    }),
    [currentAccountId, currentBusinessId, activeBranchId, currentStaffId]
  );
  const belongsToActiveBranch = useCallback(
    (item: unknown) => {
      const rec = item as { branchId?: string; facilityId?: string } | null | undefined;
      return (rec?.branchId || rec?.facilityId || 'branch_medical_main') === activeBranchId;
    },
    [activeBranchId]
  );
  const withBranch = <T extends object>(item: T): T =>
    ({
      ...item,
      branchId: (item as { branchId?: string }).branchId || activeBranchId,
      businessId: (item as { businessId?: string }).businessId || medCtx.businessId,
      accountId: (item as { accountId?: string }).accountId || medCtx.accountId,
    }) as T;

  const [practitioners, setPractitioners] = useUnifiedBranchSlice<MedicalPractitioner[]>(
    'medical_practitioners',
    activeBranchId,
    () => (isDemoModeEnabled() ? INITIAL_PRACTITIONERS : []),
    'atrium_medical_practitioners_v2'
  );

  const [selectedDoctorId, setSelectedDoctorId] = useUnifiedBranchSlice<string>(
    'medical_selected_doctor',
    activeBranchId,
    'all'
  );

  const [doctorConfigs, setDoctorConfigs] = useUnifiedBranchSlice<Record<string, DoctorOrdonnanceConfig>>(
    'medical_doctor_configs',
    activeBranchId,
    () => (isDemoModeEnabled() ? DEFAULT_ORDONNANCE_CONFIGS : {}),
    'atrium_medical_doctor_configs_v2'
  );

  const [patients, setPatients] = useUnifiedBranchSlice<MedicalPatient[]>(
    'patients',
    activeBranchId,
    [],
    'atrium_medical_patients_v2'
  );

  const [consultations, setConsultations] = useUnifiedBranchSlice<MedicalConsultation[]>(
    'consultations',
    activeBranchId,
    [],
    'atrium_medical_consultations_v2'
  );

  const [appointments, setAppointments] = useUnifiedBranchSlice<MedicalAppointmentSlot[]>(
    'medical_appointments',
    activeBranchId,
    [],
    'atrium_medical_appointments_v2'
  );

  const [prescriptions, setPrescriptions] = useUnifiedBranchSlice<MedicalPrescription[]>(
    'medical_prescriptions',
    activeBranchId,
    [],
    'atrium_medical_prescriptions_v2'
  );

  const [labRecords, setLabRecords] = useUnifiedBranchSlice<MedicalLabRecord[]>(
    'medical_labs',
    activeBranchId,
    [],
    'atrium_medical_labs_v2'
  );

  const [certificates, setCertificates] = useUnifiedBranchSlice<MedicalCertificateRecord[]>(
    'medical_certificates',
    activeBranchId,
    [],
    'atrium_medical_certificates_v2'
  );

  const [chifaClaims, setChifaClaims] = useUnifiedBranchSlice<ChifaClaimRecord[]>(
    'medical_chifa',
    activeBranchId,
    [],
    'atrium_medical_chifa_v2'
  );

  const [consumables, setConsumables] = useUnifiedBranchSlice<ClinicConsumableItem[]>(
    'medical_consumables',
    activeBranchId,
    [],
    'atrium_medical_consumables_v2'
  );

  const [cashClosures, setCashClosures] = useUnifiedBranchSlice<DailyCashClosure[]>(
    'medical_cash_closures',
    activeBranchId,
    [],
    'atrium_medical_cash_closures_v2'
  );

  const [chifaBordereaux, setChifaBordereaux] = useUnifiedBranchSlice<MedicalChifaBordereau[]>(
    'medical_chifa_bordereaux',
    activeBranchId,
    [],
    'atrium_medical_bordereaux_v2'
  );

  const [doctorPayouts, setDoctorPayouts] = useUnifiedBranchSlice<MedicalDoctorPayout[]>(
    'medical_doctor_payouts',
    activeBranchId,
    [],
    'atrium_medical_doctor_payouts_v2'
  );

  const [ngapActs, setNgapActs] = useUnifiedBranchSlice<NgapActDefinition[]>(
    'medical_ngap_acts',
    activeBranchId,
    () => [...NGAP_ACT_DEFINITIONS],
    'atrium_medical_ngap_acts_v2'
  );

  const [isEmergencyAlarmActive, setIsEmergencyAlarmActive] = useUnifiedBranchSlice<boolean>(
    'medical_emergency',
    activeBranchId,
    false,
    'atrium_medical_emergency_v2'
  );

  useEffect(() => {
    atriumActions.syncGroupBEntities(
      { medicalPrescriptions: prescriptions, chifaClaims },
      activeBranchId
    );
  }, [prescriptions, chifaClaims, activeBranchId]);

  // Unified category hydration fallback (zero duplicate fetch when switchFacility already synced)
  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    void atriumActions.ensureCategoryHydrated(activeBranchId, 'medical_clinic');
  }, [activeBranchId]);

  // Live Realtime updates for medical_* tables without full-branch polling
  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    let cancelled = false;
    const watchedTables = [
      'medical_staff',
      'medical_departments',
      'medical_patients',
      'medical_appointments',
      'medical_consultations',
      'medical_consumables',
      'medical_invoices',
      'medical_chifa_bordereaux',
      'medical_doctor_payouts',
      'medical_cash_closures',
      'medical_ngap_acts',
    ].filter((tbl) => !isPhase2_5TableQuarantined(tbl));

    return realtimeService.subscribeTableChanges(watchedTables, (changedTables, deletedIdsByTable) => {
      const prune = (table: string, sliceKey: string) => {
        const ids = deletedIdsByTable[table];
        if (!ids || ids.length === 0) return;
        pruneUnifiedBranchSlice(activeBranchId, sliceKey, ids);
      };

      prune('medical_staff', 'medical_practitioners');
      prune('medical_patients', 'patients');
      prune('medical_appointments', 'medical_appointments');
      prune('medical_consultations', 'consultations');
      prune('medical_consultations', 'medical_prescriptions');
      prune('medical_consultations', 'medical_labs');
      prune('medical_consultations', 'medical_certificates');
      prune('medical_consumables', 'medical_consumables');
      prune('medical_invoices', 'medical_chifa');
      prune('medical_invoices', 'medical_cash_closures');
      prune('medical_cash_closures', 'medical_cash_closures');
      prune('medical_chifa_bordereaux', 'medical_chifa_bordereaux');
      prune('medical_doctor_payouts', 'medical_doctor_payouts');

      const changedSet = new Set(changedTables);
      const tasks: Array<() => Promise<void>> = [];

      if (changedSet.has('medical_staff')) {
        tasks.push(async () => {
          const rows = await medicalService.fetchPractitioners(activeBranchId);
          if (!cancelled && Array.isArray(rows) && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, 'medical_practitioners', rows as MedicalPractitioner[]);
          }
        });
      }
      if (changedSet.has('medical_departments')) {
        tasks.push(async () => {
          const configs = await medicalService.fetchOrdonnanceConfigs(activeBranchId);
          if (!cancelled && configs && typeof configs === 'object' && Object.keys(configs).length > 0) {
            setDoctorConfigs((prev) => ({ ...prev, ...(configs as Record<string, DoctorOrdonnanceConfig>) }));
          }
        });
      }
      if (changedSet.has('medical_patients')) {
        tasks.push(async () => {
          const rows = await medicalService.fetchPatients(activeBranchId);
          if (!cancelled && Array.isArray(rows) && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, 'patients', rows as MedicalPatient[]);
          }
        });
      }
      if (changedSet.has('medical_appointments')) {
        tasks.push(async () => {
          const rows = await medicalService.fetchAppointments(activeBranchId);
          if (!cancelled && Array.isArray(rows) && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, 'medical_appointments', rows as MedicalAppointmentSlot[]);
          }
        });
      }
      if (changedSet.has('medical_consultations')) {
        tasks.push(
          async () => {
            const rows = await medicalService.fetchConsultations(activeBranchId);
            if (!cancelled && Array.isArray(rows) && rows.length > 0) {
              hydrateUnifiedSliceFromRemote(activeBranchId, 'consultations', rows as MedicalConsultation[]);
            }
          },
          async () => {
            const rows = await medicalService.fetchPrescriptions(activeBranchId);
            if (!cancelled && Array.isArray(rows) && rows.length > 0) {
              hydrateUnifiedSliceFromRemote(activeBranchId, 'medical_prescriptions', rows as MedicalPrescription[]);
            }
          },
          async () => {
            const rows = await medicalService.fetchLabRecords(activeBranchId);
            if (!cancelled && Array.isArray(rows) && rows.length > 0) {
              hydrateUnifiedSliceFromRemote(activeBranchId, 'medical_labs', rows as MedicalLabRecord[]);
            }
          },
          async () => {
            const rows = await medicalService.fetchCertificates(activeBranchId);
            if (!cancelled && Array.isArray(rows) && rows.length > 0) {
              hydrateUnifiedSliceFromRemote(activeBranchId, 'medical_certificates', rows as MedicalCertificateRecord[]);
            }
          }
        );
      }
      if (changedSet.has('medical_consumables')) {
        tasks.push(async () => {
          const rows = await medicalService.fetchConsumables(activeBranchId);
          if (!cancelled && Array.isArray(rows) && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, 'medical_consumables', rows as ClinicConsumableItem[]);
          }
        });
      }
      if (changedSet.has('medical_invoices')) {
        tasks.push(
          async () => {
            const rows = await medicalService.fetchChifaClaims(activeBranchId);
            if (!cancelled && Array.isArray(rows) && rows.length > 0) {
              hydrateUnifiedSliceFromRemote(activeBranchId, 'medical_chifa', rows as ChifaClaimRecord[]);
            }
          },
          async () => {
            const rows = await medicalService.fetchCashClosures(activeBranchId);
            if (!cancelled && Array.isArray(rows) && rows.length > 0) {
              hydrateUnifiedSliceFromRemote(activeBranchId, 'medical_cash_closures', rows as DailyCashClosure[]);
            }
          }
        );
      }
      if (changedSet.has('medical_chifa_bordereaux')) {
        tasks.push(async () => {
          const rows = await medicalService.fetchChifaBordereaux(activeBranchId);
          if (!cancelled && Array.isArray(rows) && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, 'medical_chifa_bordereaux', rows as MedicalChifaBordereau[]);
          }
        });
      }
      if (changedSet.has('medical_doctor_payouts')) {
        tasks.push(async () => {
          const rows = await medicalService.fetchDoctorPayouts(activeBranchId);
          if (!cancelled && Array.isArray(rows) && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, 'medical_doctor_payouts', rows as MedicalDoctorPayout[]);
          }
        });
      }
      if (changedSet.has('medical_cash_closures')) {
        tasks.push(async () => {
          const rows = await medicalService.fetchCashClosures(activeBranchId);
          if (!cancelled && Array.isArray(rows) && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, 'medical_cash_closures', rows as DailyCashClosure[]);
          }
        });
      }
      if (changedSet.has('medical_ngap_acts')) {
        tasks.push(async () => {
          const rows = await medicalService.fetchNgapActs(activeBranchId);
          if (!cancelled && Array.isArray(rows) && rows.length > 0) {
            setNgapActs(rows as NgapActDefinition[]);
          }
        });
      }

      if (tasks.length > 0) {
        void syncCoordinator.runSingleFlight(
          `medical:rt:${activeBranchId}:${[...changedSet].sort().join(',')}`,
          () => runWithConcurrency(tasks, 4)
        );
      }
    });
  }, [activeBranchId, setDoctorConfigs, setNgapActs]);

  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    let cancelled = false;
    const unsub = subscribeConcurrencyResolutions((evt) => {
      if (isPhase2_5TableQuarantined(evt.table)) return;
      const tasks: Array<() => Promise<void>> = [];
      if (evt.table === 'medical_staff') {
        tasks.push(async () => {
          const rows = await medicalService.fetchPractitioners(activeBranchId);
          if (!cancelled && Array.isArray(rows) && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, 'medical_practitioners', rows as MedicalPractitioner[]);
          }
        });
      } else if (evt.table === 'medical_departments') {
        tasks.push(async () => {
          const configs = await medicalService.fetchOrdonnanceConfigs(activeBranchId);
          if (!cancelled && configs && typeof configs === 'object' && Object.keys(configs).length > 0) {
            setDoctorConfigs((prev) => ({ ...prev, ...(configs as Record<string, DoctorOrdonnanceConfig>) }));
          }
        });
      } else if (evt.table === 'medical_patients') {
        tasks.push(async () => {
          const rows = await medicalService.fetchPatients(activeBranchId);
          if (!cancelled && Array.isArray(rows) && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, 'patients', rows as MedicalPatient[]);
          }
        });
      } else if (evt.table === 'medical_appointments') {
        tasks.push(async () => {
          const rows = await medicalService.fetchAppointments(activeBranchId);
          if (!cancelled && Array.isArray(rows) && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, 'medical_appointments', rows as MedicalAppointmentSlot[]);
          }
        });
      } else if (evt.table === 'medical_consultations') {
        tasks.push(
          async () => {
            const rows = await medicalService.fetchConsultations(activeBranchId);
            if (!cancelled && Array.isArray(rows) && rows.length > 0) {
              hydrateUnifiedSliceFromRemote(activeBranchId, 'consultations', rows as MedicalConsultation[]);
            }
          },
          async () => {
            const rows = await medicalService.fetchPrescriptions(activeBranchId);
            if (!cancelled && Array.isArray(rows) && rows.length > 0) {
              hydrateUnifiedSliceFromRemote(activeBranchId, 'medical_prescriptions', rows as MedicalPrescription[]);
            }
          },
          async () => {
            const rows = await medicalService.fetchLabRecords(activeBranchId);
            if (!cancelled && Array.isArray(rows) && rows.length > 0) {
              hydrateUnifiedSliceFromRemote(activeBranchId, 'medical_labs', rows as MedicalLabRecord[]);
            }
          },
          async () => {
            const rows = await medicalService.fetchCertificates(activeBranchId);
            if (!cancelled && Array.isArray(rows) && rows.length > 0) {
              hydrateUnifiedSliceFromRemote(activeBranchId, 'medical_certificates', rows as MedicalCertificateRecord[]);
            }
          }
        );
      } else if (evt.table === 'medical_consumables') {
        tasks.push(async () => {
          const rows = await medicalService.fetchConsumables(activeBranchId);
          if (!cancelled && Array.isArray(rows) && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, 'medical_consumables', rows as ClinicConsumableItem[]);
          }
        });
      } else if (evt.table === 'medical_invoices') {
        tasks.push(
          async () => {
            const rows = await medicalService.fetchChifaClaims(activeBranchId);
            if (!cancelled && Array.isArray(rows) && rows.length > 0) {
              hydrateUnifiedSliceFromRemote(activeBranchId, 'medical_chifa', rows as ChifaClaimRecord[]);
            }
          },
          async () => {
            const rows = await medicalService.fetchCashClosures(activeBranchId);
            if (!cancelled && Array.isArray(rows) && rows.length > 0) {
              hydrateUnifiedSliceFromRemote(activeBranchId, 'medical_cash_closures', rows as DailyCashClosure[]);
            }
          }
        );
      } else if (evt.table === 'medical_chifa_bordereaux') {
        tasks.push(async () => {
          const rows = await medicalService.fetchChifaBordereaux(activeBranchId);
          if (!cancelled && Array.isArray(rows) && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, 'medical_chifa_bordereaux', rows as MedicalChifaBordereau[]);
          }
        });
      } else if (evt.table === 'medical_doctor_payouts') {
        tasks.push(async () => {
          const rows = await medicalService.fetchDoctorPayouts(activeBranchId);
          if (!cancelled && Array.isArray(rows) && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, 'medical_doctor_payouts', rows as MedicalDoctorPayout[]);
          }
        });
      } else if (evt.table === 'medical_cash_closures') {
        tasks.push(async () => {
          const rows = await medicalService.fetchCashClosures(activeBranchId);
          if (!cancelled && Array.isArray(rows) && rows.length > 0) {
            hydrateUnifiedSliceFromRemote(activeBranchId, 'medical_cash_closures', rows as DailyCashClosure[]);
          }
        });
      } else if (evt.table === 'medical_ngap_acts') {
        tasks.push(async () => {
          const rows = await medicalService.fetchNgapActs(activeBranchId);
          if (!cancelled && Array.isArray(rows) && rows.length > 0) {
            setNgapActs(rows as NgapActDefinition[]);
          }
        });
      }

      if (tasks.length > 0) {
        void syncCoordinator.runSingleFlight(
          `medical:res:${activeBranchId}:${evt.table}`,
          () => runWithConcurrency(tasks, 4)
        );
      }
    });
    return () => {
      cancelled = true;
      unsub();
    };
  }, [activeBranchId, setDoctorConfigs, setNgapActs]);

  const latestRef = useRef({
    practitioners,
    doctorConfigs,
    patients,
    consultations,
    appointments,
    prescriptions,
    labRecords,
    certificates,
    chifaClaims,
    consumables,
    cashClosures,
    chifaBordereaux,
    doctorPayouts,
    ngapActs,
    isEmergencyAlarmActive,
  });
  latestRef.current = {
    practitioners,
    doctorConfigs,
    patients,
    consultations,
    appointments,
    prescriptions,
    labRecords,
    certificates,
    chifaClaims,
    consumables,
    cashClosures,
    chifaBordereaux,
    doctorPayouts,
    ngapActs,
    isEmergencyAlarmActive,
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

  // Actions
  const patientsContract = useMemo(
    () =>
      createCollectionContract<MedicalPatient>({
        table: 'medical_patients',
        vertical: 'medical_clinic',
        getItems: () => latestRef.current.patients,
        setItems: setPatients,
        scope: {
          getBusinessId: () => medCtx.businessId,
          getBranchId: () => activeBranchId,
          getLanguage: () => language,
          getActorStaffId: () => currentStaffId,
          scopeItem: (entry) => withBranch(entry),
        },
        remote: {
          upsert: (entry) => medicalService.upsertPatient(entry),
          softDelete: (id, actorId) => medicalService.deletePatient(id, actorId),
        },
      }),
    [medCtx.businessId, activeBranchId, currentStaffId, language]
  );

  const addPatient = (patient: MedicalPatient) => {
    void patientsContract.create(patient, {
      entityLabel: patient.fullName,
      summary: {
        fr: `Patient ${patient.fullName} ajouté`,
        en: `Patient ${patient.fullName} added`,
        ar: `تمت إضافة المريض ${patient.fullName}`,
      },
    });
    emitGuideAction('med_add_patient');
  };

  const updatePatient = (updated: MedicalPatient) => {
    void patientsContract.update(updated.id, updated, {
      entityLabel: updated.fullName,
      summary: {
        fr: `Dossier patient ${updated.fullName} modifié`,
        en: `Patient ${updated.fullName} updated`,
        ar: `تم تعديل ملف المريض ${updated.fullName}`,
      },
    });
  };

  const deletePatient = (id: string) => {
    const existing = latestRef.current.patients.find((p) => p.id === id);
    void patientsContract.delete(id, {
      entityLabel: existing?.fullName || id,
      summary: existing
        ? {
            fr: `Patient ${existing.fullName} supprimé`,
            en: `Patient ${existing.fullName} deleted`,
            ar: `تم حذف المريض ${existing.fullName}`,
          }
        : undefined,
    });
  };

  const trackMedWrite = (
    table: string,
    recordId: string,
    entityLabel: string,
    write: () => Promise<unknown>,
    opts?: { opId?: string; undoEntryId?: string; emitPillToast?: boolean }
  ) => {
    void runTrackedSyncWrite({
      opId: opts?.opId,
      undoEntryId: opts?.undoEntryId,
      emitPillToast: opts?.emitPillToast,
      branchId: activeBranchId,
      category: 'medical_clinic',
      vertical: 'medical_clinic',
      table,
      recordId,
      entityLabel,
      write,
    });
  };

  const deletePractitioner = (id: string) => {
    const idx = latestRef.current.practitioners.findIndex((p) => p.id === id);
    const existing = idx >= 0 ? cloneSnapshot(latestRef.current.practitioners[idx]) : null;
    setPractitioners((prev) => prev.filter((p) => p.id !== id));
    const opId = generateIdempotencyKey('med');
    let undoEntryId: string | undefined;

    if (existing) {
      const undoEntry = registerUndoEntry({
        opId,
        syncStatus: 'saving',
        vertical: 'medical_clinic',
        operationType: 'delete',
        businessId: medCtx.businessId,
        branchId: activeBranchId,
        entityLabel: existing.fullName,
        summary: pickLocalizedText(language, {
          fr: `Praticien ${existing.fullName} supprimé`,
          en: `Practitioner ${existing.fullName} deleted`,
          ar: `تم حذف الطبيب ${existing.fullName}`,
        }),
        undo: () => {
          restoreAt(setPractitioners, existing, idx);
          trackMedWrite('medical_staff', existing.id, existing.fullName, () =>
            syncCoordinator.restoreRow('medical_staff', existing.id, currentStaffId),
            { emitPillToast: true }
          );
        },
        redo: () => {
          setPractitioners((prev) => prev.filter((p) => p.id !== existing.id));
          trackMedWrite('medical_staff', existing.id, existing.fullName, () =>
            medicalService.deletePractitioner(existing.id, currentStaffId),
            { emitPillToast: true }
          );
        },
      });
      undoEntryId = undoEntry?.id;
    }

    trackMedWrite('medical_staff', id, existing?.fullName || id, () =>
      medicalService.deletePractitioner(id, currentStaffId),
      { opId, undoEntryId, emitPillToast: !existing }
    );
  };

  const upsertPractitioner = (
    input: Omit<MedicalPractitioner, 'id'> & { id?: string }
  ): MedicalPractitioner => {
    const existing = input.id ? latestRef.current.practitioners.find((p) => p.id === input.id) : undefined;
    const prevSnap = existing ? cloneSnapshot(existing) : null;
    const nextDoc: MedicalPractitioner = {
      ...(existing || {}),
      ...input,
      id:
        input.id ||
        (typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `doc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`),
      branchId: (input as { branchId?: string }).branchId || activeBranchId,
    } as MedicalPractitioner;
    const nextSnap = cloneSnapshot(nextDoc);
    setPractitioners((prev) => {
      const exists = prev.some((p) => p.id === nextDoc.id);
      return exists ? prev.map((p) => (p.id === nextDoc.id ? nextDoc : p)) : [nextDoc, ...prev];
    });
    const opId = generateIdempotencyKey('med');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'medical_clinic',
      operationType: prevSnap ? 'edit' : 'create',
      businessId: medCtx.businessId,
      branchId: activeBranchId,
      entityLabel: nextDoc.fullName,
      summary: pickLocalizedText(language, prevSnap ? {
        fr: `Praticien ${nextDoc.fullName} modifié`,
        en: `Practitioner ${nextDoc.fullName} updated`,
        ar: `تم تعديل الطبيب ${nextDoc.fullName}`,
      } : {
        fr: `Praticien ${nextDoc.fullName} ajouté`,
        en: `Practitioner ${nextDoc.fullName} added`,
        ar: `تمت إضافة الطبيب ${nextDoc.fullName}`,
      }),
      undo: () => {
        if (prevSnap) {
          const prevCopy = cloneSnapshot(prevSnap);
          setPractitioners((prev) => prev.map((p) => (p.id === prevCopy.id ? prevCopy : p)));
          trackMedWrite('medical_staff', prevCopy.id, prevCopy.fullName, () =>
            medicalService.upsertPractitioner(prevCopy, medCtx),
            { emitPillToast: true }
          );
        } else {
          setPractitioners((prev) => prev.filter((p) => p.id !== nextSnap.id));
          trackMedWrite('medical_staff', nextSnap.id, nextSnap.fullName, () =>
            medicalService.deletePractitioner(nextSnap.id, currentStaffId),
            { emitPillToast: true }
          );
        }
      },
      redo: () => {
        const re = cloneSnapshot(nextSnap);
        setPractitioners((prev) =>
          prev.some((p) => p.id === re.id) ? prev.map((p) => (p.id === re.id ? re : p)) : [re, ...prev]
        );
        trackMedWrite('medical_staff', re.id, re.fullName, () =>
          prevSnap
            ? medicalService.upsertPractitioner(re, medCtx)
            : syncCoordinator
                .restoreRow('medical_staff', re.id, currentStaffId)
                .then(() => medicalService.upsertPractitioner(re, medCtx)),
          { emitPillToast: true }
        );
      },
    });
    trackMedWrite('medical_staff', nextDoc.id, nextDoc.fullName, () =>
      medicalService.upsertPractitioner(nextDoc, medCtx),
      { opId, undoEntryId: undoEntry?.id }
    );
    return nextDoc;
  };

  const upsertNgapAct = (act: NgapActDefinition): NgapActDefinition => {
    const existing = latestRef.current.ngapActs.find((a) => a.code === act.code);
    const prevSnap = existing ? cloneSnapshot(existing) : null;
    const normalized: NgapActDefinition = {
      ...act,
      conventionFeeDzd: Number(act.conventionFeeDzd || 0),
      cnasReimbursementDzd: Number(act.cnasReimbursementDzd || 0),
      ticketModerateurDzd: Number(
        act.ticketModerateurDzd ?? Math.max(0, Number(act.conventionFeeDzd || 0) - Number(act.cnasReimbursementDzd || 0))
      ),
      linkedConsumables: Array.isArray(act.linkedConsumables) ? act.linkedConsumables : [],
    };
    const nextSnap = cloneSnapshot(normalized);
    setNgapActs((prev) => {
      const idx = prev.findIndex((a) => a.code === normalized.code);
      return idx >= 0 ? prev.map((a) => (a.code === normalized.code ? normalized : a)) : [...prev, normalized];
    });
    const recordId = toValidUuid(`ngap_${activeBranchId}_${normalized.code}`);
    const opId = generateIdempotencyKey('med');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'medical_clinic',
      operationType: prevSnap ? 'edit' : 'create',
      businessId: medCtx.businessId,
      branchId: activeBranchId,
      entityLabel: `${normalized.code} — ${normalized.label}`,
      summary: pickLocalizedText(language, prevSnap ? {
        fr: `Acte NGAP ${normalized.code} modifié`,
        en: `NGAP act ${normalized.code} updated`,
        ar: `تم تعديل الإجراء ${normalized.code}`,
      } : {
        fr: `Acte NGAP ${normalized.code} ajouté`,
        en: `NGAP act ${normalized.code} added`,
        ar: `تمت إضافة الإجراء ${normalized.code}`,
      }),
      undo: () => {
        if (prevSnap) {
          const prevCopy = cloneSnapshot(prevSnap);
          setNgapActs((prev) => prev.map((a) => (a.code === prevCopy.code ? prevCopy : a)));
          trackMedWrite('medical_ngap_acts', recordId, `${prevCopy.code} — ${prevCopy.label}`, () =>
            medicalService.upsertNgapAct(prevCopy, medCtx),
            { emitPillToast: true }
          );
        } else {
          setNgapActs((prev) => prev.filter((a) => a.code !== nextSnap.code));
          trackMedWrite('medical_ngap_acts', recordId, `${nextSnap.code} — ${nextSnap.label}`, () =>
            syncCoordinator.softDeleteRow('medical_ngap_acts', recordId, currentStaffId).then((r) => r.success),
            { emitPillToast: true }
          );
        }
      },
      redo: () => {
        const re = cloneSnapshot(nextSnap);
        setNgapActs((prev) =>
          prev.some((a) => a.code === re.code) ? prev.map((a) => (a.code === re.code ? re : a)) : [...prev, re]
        );
        trackMedWrite('medical_ngap_acts', recordId, `${re.code} — ${re.label}`, () =>
          prevSnap
            ? medicalService.upsertNgapAct(re, medCtx)
            : syncCoordinator
                .restoreRow('medical_ngap_acts', recordId, currentStaffId)
                .then(() => medicalService.upsertNgapAct(re, medCtx)),
          { emitPillToast: true }
        );
      },
    });
    trackMedWrite('medical_ngap_acts', recordId, `${normalized.code} — ${normalized.label}`, () =>
      medicalService.upsertNgapAct(normalized, medCtx),
      { opId, undoEntryId: undoEntry?.id }
    );
    return normalized;
  };

  const deleteNgapAct = (code: NgapActDefinition['code']) => {
    const idx = latestRef.current.ngapActs.findIndex((a) => a.code === code);
    const existing = idx >= 0 ? cloneSnapshot(latestRef.current.ngapActs[idx]) : null;
    setNgapActs((prev) => prev.filter((a) => a.code !== code));
    const recordId = toValidUuid(`ngap_${activeBranchId}_${code}`);
    const opId = generateIdempotencyKey('med');
    let undoEntryId: string | undefined;
    if (existing) {
      const undoEntry = registerUndoEntry({
        opId,
        syncStatus: 'saving',
        vertical: 'medical_clinic',
        operationType: 'delete',
        businessId: medCtx.businessId,
        branchId: activeBranchId,
        entityLabel: `${existing.code} — ${existing.label}`,
        summary: pickLocalizedText(language, {
          fr: `Acte NGAP ${existing.code} supprimé`,
          en: `NGAP act ${existing.code} deleted`,
          ar: `تم حذف الإجراء الطبي ${existing.code}`,
        }),
        undo: () => {
          setNgapActs((prev) => {
            if (prev.some((a) => a.code === existing.code)) return prev;
            const next = [...prev];
            next.splice(Math.max(0, Math.min(idx, next.length)), 0, existing);
            return next;
          });
          trackMedWrite(
            'medical_ngap_acts',
            recordId,
            existing.label,
            () =>
              syncCoordinator
                .restoreRow('medical_ngap_acts', recordId, currentStaffId)
                .then(() => medicalService.upsertNgapAct(existing, medCtx)),
            { emitPillToast: true }
          );
        },
        redo: () => {
          setNgapActs((prev) => prev.filter((a) => a.code !== existing.code));
          trackMedWrite(
            'medical_ngap_acts',
            recordId,
            existing.label,
            () => syncCoordinator.softDeleteRow('medical_ngap_acts', recordId, currentStaffId).then((r) => r.success),
            { emitPillToast: true }
          );
        },
      });
      undoEntryId = undoEntry?.id;
    }
    trackMedWrite(
      'medical_ngap_acts',
      recordId,
      existing?.label || String(code),
      () => syncCoordinator.softDeleteRow('medical_ngap_acts', recordId, currentStaffId).then((r) => r.success),
      { opId, undoEntryId, emitPillToast: !existing }
    );
  };

  const addConsultation = (cons: MedicalConsultation) => {
    const scoped = withBranch(cons);
    const snap = cloneSnapshot(scoped);
    setConsultations((prev) => [scoped, ...prev]);

    const opId = generateIdempotencyKey('med');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'medical_clinic',
      operationType: 'create',
      businessId: medCtx.businessId,
      branchId: activeBranchId,
      entityLabel: scoped.patientName,
      summary: pickLocalizedText(language, {
        fr: `Consultation ${scoped.ticketNumber || ''} (${scoped.patientName}) ajoutée`.trim(),
        en: `Consultation ${scoped.ticketNumber || ''} (${scoped.patientName}) added`.trim(),
        ar: `تمت إضافة استشارة (${scoped.patientName})`,
      }),
      undo: () => {
        setConsultations((prev) => prev.filter((c) => c.id !== snap.id));
        trackMedWrite('medical_consultations', snap.id, snap.patientName, () =>
          medicalService.deleteConsultation(snap.id, currentStaffId),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setConsultations((prev) => (prev.some((c) => c.id === re.id) ? prev : [re, ...prev]));
        trackMedWrite('medical_consultations', re.id, re.patientName, () =>
          syncCoordinator
            .restoreRow('medical_consultations', re.id, currentStaffId)
            .then(() => medicalService.upsertConsultation(re)),
          { emitPillToast: true }
        );
      },
    });
    trackMedWrite('medical_consultations', scoped.id, scoped.patientName, () =>
      medicalService.upsertConsultation(scoped),
      { opId, undoEntryId: undoEntry?.id }
    );
    emitGuideAction('med_add_queue');
  };

  const deleteConsultation = (id: string) => {
    const idx = latestRef.current.consultations.findIndex((c) => c.id === id);
    const existing = idx >= 0 ? cloneSnapshot(latestRef.current.consultations[idx]) : null;
    setConsultations((prev) => prev.filter((c) => c.id !== id));

    const opId = generateIdempotencyKey('med');
    let undoEntryId: string | undefined;
    if (existing) {
      const undoEntry = registerUndoEntry({
        opId,
        syncStatus: 'saving',
        vertical: 'medical_clinic',
        operationType: 'delete',
        businessId: medCtx.businessId,
        branchId: activeBranchId,
        entityLabel: existing.patientName,
        summary: pickLocalizedText(language, {
          fr: `Consultation ${existing.ticketNumber || ''} (${existing.patientName}) supprimée`.trim(),
          en: `Consultation ${existing.ticketNumber || ''} (${existing.patientName}) deleted`.trim(),
          ar: `تم حذف استشارة (${existing.patientName})`,
        }),
        undo: () => {
          restoreAt(setConsultations, existing, idx);
          trackMedWrite('medical_consultations', existing.id, existing.patientName, () =>
            syncCoordinator
              .restoreRow('medical_consultations', existing.id, currentStaffId)
              .then(() => medicalService.upsertConsultation(cloneSnapshot(existing))),
            { emitPillToast: true }
          );
        },
        redo: () => {
          setConsultations((prev) => prev.filter((c) => c.id !== existing.id));
          trackMedWrite('medical_consultations', existing.id, existing.patientName, () =>
            medicalService.deleteConsultation(existing.id, currentStaffId),
            { emitPillToast: true }
          );
        },
      });
      undoEntryId = undoEntry?.id;
    }
    trackMedWrite('medical_consultations', id, existing?.patientName || id, () =>
      medicalService.deleteConsultation(id, currentStaffId),
      { opId, undoEntryId, emitPillToast: !existing }
    );
  };

  const updateConsultationStatus = (id: string, status: MedicalConsultation['status']) => {
    const existing = latestRef.current.consultations.find((c) => c.id === id);
    if (!existing) return;
    const prevSnap = cloneSnapshot(existing);
    const next = withBranch({ ...existing, status });
    const nextSnap = cloneSnapshot(next);
    setConsultations((prev) => prev.map((c) => (c.id === id ? next : c)));

    const opId = generateIdempotencyKey('med');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'medical_clinic',
      operationType: 'status',
      businessId: medCtx.businessId,
      branchId: activeBranchId,
      entityLabel: existing.patientName,
      summary: pickLocalizedText(language, {
        fr: `Statut consultation ${existing.patientName} → ${status}`,
        en: `Consultation status ${existing.patientName} → ${status}`,
        ar: `تحديث حالة استشارة ${existing.patientName} → ${status}`,
      }),
      undo: () => {
        const prevCopy = cloneSnapshot(prevSnap);
        setConsultations((prev) => prev.map((c) => (c.id === prevCopy.id ? prevCopy : c)));
        trackMedWrite('medical_consultations', prevCopy.id, prevCopy.patientName, () =>
          medicalService.upsertConsultation(withBranch(prevCopy)),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const nextCopy = cloneSnapshot(nextSnap);
        setConsultations((prev) => prev.map((c) => (c.id === nextCopy.id ? nextCopy : c)));
        trackMedWrite('medical_consultations', nextCopy.id, nextCopy.patientName, () =>
          medicalService.upsertConsultation(nextCopy),
          { emitPillToast: true }
        );
      },
    });
    trackMedWrite('medical_consultations', next.id, existing.patientName, () =>
      medicalService.upsertConsultation(next),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const updateConsultationNotes = (id: string, nextNotes: string): Promise<boolean> => {
    const existing = latestRef.current.consultations.find((c) => c.id === id);
    if (!existing) return Promise.resolve(false);
    const prevSnap = cloneSnapshot(existing);
    const cleaned = nextNotes.trim() || undefined;
    const next = withBranch({ ...existing, notes: cleaned });
    const nextSnap = cloneSnapshot(next);
    setConsultations((prev) => prev.map((c) => (c.id === id ? next : c)));

    const opId = generateIdempotencyKey('med');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'medical_clinic',
      operationType: 'edit',
      businessId: medCtx.businessId,
      branchId: activeBranchId,
      entityLabel: existing.patientName,
      summary: pickLocalizedText(language, {
        fr: `Note clinique mise à jour — ${existing.patientName}`,
        en: `Clinical note updated — ${existing.patientName}`,
        ar: `تحديث الملاحظة السريرية — ${existing.patientName}`,
      }),
      undo: () => {
        const prevCopy = cloneSnapshot(prevSnap);
        setConsultations((prev) => prev.map((c) => (c.id === prevCopy.id ? prevCopy : c)));
        trackMedWrite('medical_consultations', prevCopy.id, prevCopy.patientName, () =>
          medicalService.upsertConsultation(withBranch(prevCopy)),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const nextCopy = cloneSnapshot(nextSnap);
        setConsultations((prev) => prev.map((c) => (c.id === nextCopy.id ? nextCopy : c)));
        trackMedWrite('medical_consultations', nextCopy.id, nextCopy.patientName, () =>
          medicalService.upsertConsultation(nextCopy),
          { emitPillToast: true }
        );
      },
    });
    return medicalService
      .upsertConsultation(next)
      .then((ok) => {
        if (!ok) {
          setConsultations((prev) => prev.map((c) => (c.id === prevSnap.id ? prevSnap : c)));
        }
        return ok;
      })
      .catch(() => {
        setConsultations((prev) => prev.map((c) => (c.id === prevSnap.id ? prevSnap : c)));
        return false;
      })
      .finally(() => {
        void undoEntry;
        void opId;
      });
  };

  const markConsultationPaid = (id: string, method: 'Cash' | 'BaridiMob' | 'Card' | 'ChifaDirect' = 'Cash') => {
    const existing = latestRef.current.consultations.find((c) => c.id === id);
    if (!existing) return;
    const prevSnap = cloneSnapshot(existing);
    let unifiedDocumentId = existing.unifiedDocumentId;
    let journalEntryId = existing.journalEntryId;

    if (!existing.isPaid) {
      const policy = atriumActions.getRewardsPolicyForContext(medCtx.businessId, activeBranchId);
      const totalFeeDzd = Math.max(0, Number(existing.consultationFeeDzd || 0));
      const insuranceDzd =
        method === 'ChifaDirect'
          ? totalFeeDzd
          : Math.max(0, Number(existing.insuranceShareDzd || 0));
      const collectedDzd = Math.max(0, totalFeeDzd - insuranceDzd);
      const totalFeeCentimes = dzdToCentimes(totalFeeDzd);
      const insuranceCentimes = dzdToCentimes(insuranceDzd);
      const collectedCentimes = Math.max(0, totalFeeCentimes - insuranceCentimes);
      const excludedCentimes = policy.excludeChifaThirdParty
        ? Math.min(totalFeeCentimes, insuranceCentimes)
        : 0;
      const patient = latestRef.current.patients.find((p) => p.id === existing.patientId);
      const todayIso = new Date().toISOString().slice(0, 10);
      const mappedMethod =
        method === 'Cash'
          ? 'cash'
          : method === 'Card'
          ? 'cib_dahabia'
          : 'bank_transfer';

      if (totalFeeDzd > 0 && medCtx.businessId && activeBranchId) {
        try {
          const partyRes = atriumActions.ensurePartyForEntity({
            businessId: medCtx.businessId,
            branchId: activeBranchId,
            sourceVertical: 'medical_clinic',
            entityType: 'patient',
            entityId: existing.patientId || existing.id,
            partyKind: 'person',
            displayName: existing.patientName,
            phone: patient?.phone,
          });
          const partyId = partyRes.party.id;

          if (!unifiedDocumentId) {
            const createdDoc = atriumActions.createUnifiedDocument({
              docType: 'facture',
              sourceVertical: 'medical_clinic',
              partyId,
              partyName: existing.patientName,
              partyPhone: patient?.phone,
              docDate: todayIso,
              paymentMethod: mappedMethod,
              isCashFiscalStampEnabled: false,
              sourceEntityType: 'medical_consultation',
              sourceEntityId: existing.id,
              items: [
                {
                  description: `Consultation médicale ${existing.ngapCode || 'C'} · ${existing.patientName}${existing.ticketNumber ? ` (${existing.ticketNumber})` : ''}`,
                  isService: true,
                  quantity: 1,
                  unit: 'acte',
                  unitPriceHt: totalFeeDzd,
                  tvaPercent: 0,
                },
              ],
              issueImmediately: true,
            });
            unifiedDocumentId = createdDoc.id;
          }

          if (collectedDzd > 0) {
            atriumActions.recordUnifiedPayment({
              sourceVertical: 'medical_clinic',
              partyId,
              partyName: existing.patientName,
              method: mappedMethod,
              direction: 'inflow',
              amountDzd: collectedDzd,
              paymentDate: todayIso,
              allocations: unifiedDocumentId ? [{ documentId: unifiedDocumentId, requestedDzd: collectedDzd }] : [],
              idempotencyKey: `med_pay_${existing.id}`,
            });
          }

          if (!journalEntryId) {
            const activeCurrency = selectCurrentBusinessConfigFromState(getGlobalState())?.currency || 'DZD';
            const lines: Array<{
              accountCode: string;
              accountLabel: string;
              partyName: string;
              debitCentimes: number;
              creditCentimes: number;
            }> = [];
            if (collectedCentimes > 0) {
              lines.push({
                accountCode: method === 'Cash' ? '531000' : '512000',
                accountLabel: method === 'Cash' ? 'Caisse' : 'Banques comptes courants',
                partyName: existing.patientName,
                debitCentimes: collectedCentimes,
                creditCentimes: 0,
              });
            }
            if (insuranceCentimes > 0) {
              lines.push({
                accountCode: '411000',
                accountLabel: 'Créances Tiers-Payant CNAS',
                partyName: 'CNAS / Chifa',
                debitCentimes: insuranceCentimes,
                creditCentimes: 0,
              });
            }
            lines.push({
              accountCode: '706000',
              accountLabel: 'Prestations de services médicaux',
              partyName: existing.patientName,
              debitCentimes: 0,
              creditCentimes: totalFeeCentimes,
            });
            const scfRes = atriumActions.postManualJournalEntry({
              journalCode: method === 'Cash' ? 'CA' : 'BQ',
              entryDate: todayIso,
              pieceRef: existing.ticketNumber || existing.id,
              libelle: `Encaissement consultation ${existing.ngapCode || 'C'} — ${existing.patientName}`,
              sourceVertical: 'medical_clinic',
              sourceEventType: 'payment',
              sourceDocId: existing.id,
              idempotencyKey: `med:consult-pay:${existing.id}`,
              currency: activeCurrency,
              fxRate: 1,
              lines,
              silentSuccessToast: true,
            });
            if (scfRes?.ok && scfRes.entry) {
              journalEntryId = scfRes.entry.id;
            }
          }
        } catch {
          // Best-effort unified finance / SCF link when store context is incomplete
        }
      }

      atriumActions.emitBusinessRewardEvent({
        eventType: 'appointment_completed',
        sourceVertical: 'medical_clinic',
        customerLookup: {
          entityType: 'patient',
          entityId: existing.patientId,
          displayName: existing.patientName,
          phone: patient?.phone,
        },
        amountCentimes: totalFeeCentimes,
        items: [
          {
            itemId: existing.ngapCode || existing.id,
            formuleId: existing.ngapCode,
            name: existing.chiefComplaint || 'Medical Consultation',
            quantity: 1,
            amountCentimes: totalFeeCentimes,
          },
        ],
        excludedCentimes,
        sourceRecordType: 'medical_consultation',
        sourceRecordId: existing.id,
        idempotencyKey: `evt_med_${existing.id}`,
        businessId: medCtx.businessId,
        branchId: activeBranchId,
      });
    }

    const next = withBranch({
      ...existing,
      isPaid: true,
      paymentMethod: method,
      ...(unifiedDocumentId ? { unifiedDocumentId } : {}),
      ...(journalEntryId ? { journalEntryId } : {}),
    });
    const nextSnap = cloneSnapshot(next);
    setConsultations((prev) => prev.map((c) => (c.id === id ? next : c)));

    const opId = generateIdempotencyKey('med');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'medical_clinic',
      operationType: 'status',
      businessId: medCtx.businessId,
      branchId: activeBranchId,
      entityLabel: existing.patientName,
      summary: pickLocalizedText(language, {
        fr: `Encaissement consultation ${existing.patientName} (${method})`,
        en: `Consultation ${existing.patientName} marked paid (${method})`,
        ar: `تم تحصيل رسوم استشارة ${existing.patientName}`,
      }),
      undo: () => {
        const prevCopy = cloneSnapshot(prevSnap);
        setConsultations((prev) => prev.map((c) => (c.id === prevCopy.id ? prevCopy : c)));
        trackMedWrite('medical_consultations', prevCopy.id, prevCopy.patientName, () =>
          medicalService.upsertConsultation(withBranch(prevCopy)),
          { emitPillToast: true }
        );
        if (!prevCopy.isPaid) {
          atriumActions.reverseRewardEventsForSource(
            'medical_consultation',
            prevCopy.id,
            'Consultation payment undone'
          );
        }
      },
      redo: () => {
        const nextCopy = cloneSnapshot(nextSnap);
        setConsultations((prev) => prev.map((c) => (c.id === nextCopy.id ? nextCopy : c)));
        trackMedWrite('medical_consultations', nextCopy.id, nextCopy.patientName, () =>
          medicalService.upsertConsultation(nextCopy),
          { emitPillToast: true }
        );
      },
    });
    trackMedWrite('medical_consultations', next.id, existing.patientName, () =>
      medicalService.upsertConsultation(next),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const addAppointment = (apt: MedicalAppointmentSlot) => {
    const scoped = withBranch(apt);
    const conflict = evaluateAppointmentConflict({
      doctorId: scoped.doctorId,
      doctorName: scoped.doctorName,
      date: scoped.date,
      startTime: scoped.startTime,
      durationMinutes: scoped.durationMinutes,
      existingAppointments: latestRef.current.appointments.filter(belongsToActiveBranch),
      isEmergencyBypass: scoped.isEmergencyBypass,
      emergencyBypassReason: scoped.emergencyBypassReason,
    });
    if (!conflict.ok) {
      showToast({
        type: 'error',
        title: pickLocalizedText(language, {
          fr: 'Conflit de rendez-vous',
          en: 'Appointment Conflict',
          ar: 'تعارض في الموعد',
        }),
        message: conflict.errorMessage || 'Créneau déjà occupé',
      });
      return {
        ok: false as const,
        errorCode: conflict.errorCode,
        errorMessage: conflict.errorMessage,
      };
    }

    const snap = cloneSnapshot(scoped);
    setAppointments((prev) => [...prev, scoped]);

    const opId = generateIdempotencyKey('med');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'medical_clinic',
      operationType: 'create',
      businessId: medCtx.businessId,
      branchId: activeBranchId,
      entityLabel: scoped.patientName,
      summary: pickLocalizedText(language, {
        fr: `RDV médical ${scoped.patientName} (${scoped.startTime}) créé`,
        en: `Appointment ${scoped.patientName} (${scoped.startTime}) created`,
        ar: `تم حجز موعد ${scoped.patientName} (${scoped.startTime})`,
      }),
      undo: () => {
        setAppointments((prev) => prev.filter((a) => a.id !== snap.id));
        trackMedWrite('medical_appointments', snap.id, snap.patientName, () =>
          medicalService.deleteAppointment(snap.id, currentStaffId),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setAppointments((prev) => (prev.some((a) => a.id === re.id) ? prev : [...prev, re]));
        trackMedWrite('medical_appointments', re.id, re.patientName, () =>
          syncCoordinator
            .restoreRow('medical_appointments', re.id, currentStaffId)
            .then(() => medicalService.upsertAppointment(re, medCtx)),
          { emitPillToast: true }
        );
      },
    });
    trackMedWrite('medical_appointments', scoped.id, scoped.patientName, () =>
      medicalService.upsertAppointment(scoped, medCtx),
      { opId, undoEntryId: undoEntry?.id }
    );

    emitGuideAction('med_add_appointment');
    return { ok: true as const, slot: scoped };
  };

  const updateAppointmentStatus = (id: string, status: MedicalAppointmentSlot['status']) => {
    const existing = latestRef.current.appointments.find((a) => a.id === id);
    if (!existing) return;
    const prevSnap = cloneSnapshot(existing);
    const next = { ...existing, status };
    const nextSnap = cloneSnapshot(next);
    setAppointments((prev) => prev.map((a) => (a.id === id ? next : a)));

    const opId = generateIdempotencyKey('med');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'medical_clinic',
      operationType: 'status',
      businessId: medCtx.businessId,
      branchId: activeBranchId,
      entityLabel: existing.patientName,
      summary: pickLocalizedText(language, {
        fr: `Statut RDV ${existing.patientName} → ${status}`,
        en: `Appointment ${existing.patientName} → ${status}`,
        ar: `تحديث موعد ${existing.patientName} → ${status}`,
      }),
      undo: () => {
        const prevCopy = cloneSnapshot(prevSnap);
        setAppointments((prev) => prev.map((a) => (a.id === prevCopy.id ? prevCopy : a)));
        trackMedWrite('medical_appointments', prevCopy.id, prevCopy.patientName, () =>
          medicalService.upsertAppointment(prevCopy, medCtx),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const nextCopy = cloneSnapshot(nextSnap);
        setAppointments((prev) => prev.map((a) => (a.id === nextCopy.id ? nextCopy : a)));
        trackMedWrite('medical_appointments', nextCopy.id, nextCopy.patientName, () =>
          medicalService.upsertAppointment(nextCopy, medCtx),
          { emitPillToast: true }
        );
      },
    });
    trackMedWrite('medical_appointments', next.id, existing.patientName, () =>
      medicalService.upsertAppointment(next, medCtx),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const deleteAppointment = (id: string) => {
    const idx = latestRef.current.appointments.findIndex((a) => a.id === id);
    const existing = idx >= 0 ? cloneSnapshot(latestRef.current.appointments[idx]) : null;
    setAppointments((prev) => prev.filter((a) => a.id !== id));

    const opId = generateIdempotencyKey('med');
    let undoEntryId: string | undefined;
    if (existing) {
      const undoEntry = registerUndoEntry({
        opId,
        syncStatus: 'saving',
        vertical: 'medical_clinic',
        operationType: 'delete',
        businessId: medCtx.businessId,
        branchId: activeBranchId,
        entityLabel: existing.patientName,
        summary: pickLocalizedText(language, {
          fr: `RDV médical ${existing.patientName} supprimé`,
          en: `Appointment ${existing.patientName} deleted`,
          ar: `تم حذف موعد ${existing.patientName}`,
        }),
        undo: () => {
          restoreAt(setAppointments, existing, idx);
          trackMedWrite('medical_appointments', existing.id, existing.patientName, () =>
            syncCoordinator
              .restoreRow('medical_appointments', existing.id, currentStaffId)
              .then(() => medicalService.upsertAppointment(cloneSnapshot(existing), medCtx)),
            { emitPillToast: true }
          );
        },
        redo: () => {
          setAppointments((prev) => prev.filter((a) => a.id !== existing.id));
          trackMedWrite('medical_appointments', existing.id, existing.patientName, () =>
            medicalService.deleteAppointment(existing.id, currentStaffId),
            { emitPillToast: true }
          );
        },
      });
      undoEntryId = undoEntry?.id;
    }
    trackMedWrite('medical_appointments', id, existing?.patientName || id, () =>
      medicalService.deleteAppointment(id, currentStaffId),
      { opId, undoEntryId, emitPillToast: !existing }
    );
  };

  const addPrescription = (rx: MedicalPrescription) => {
    const scoped = withBranch(rx);
    const snap = cloneSnapshot(scoped);
    setPrescriptions((prev) => [scoped, ...prev]);

    const opId = generateIdempotencyKey('med');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'medical_clinic',
      operationType: 'create',
      businessId: medCtx.businessId,
      branchId: activeBranchId,
      entityLabel: scoped.patientName,
      summary: pickLocalizedText(language, {
        fr: `Ordonnance ${scoped.patientName} créée`,
        en: `Prescription for ${scoped.patientName} created`,
        ar: `تم إنشاء وصفة طبية للمريض ${scoped.patientName}`,
      }),
      undo: () => {
        setPrescriptions((prev) => prev.filter((r) => r.id !== snap.id));
        trackMedWrite('medical_consultations', `rx_${snap.id}`, snap.patientName, () =>
          syncCoordinator.softDeleteRow('medical_consultations', `rx_${snap.id}`, currentStaffId),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setPrescriptions((prev) => (prev.some((r) => r.id === re.id) ? prev : [re, ...prev]));
        trackMedWrite('medical_consultations', `rx_${re.id}`, re.patientName, () =>
          syncCoordinator
            .restoreRow('medical_consultations', `rx_${re.id}`, currentStaffId)
            .then(() => medicalService.upsertPrescription(re, medCtx)),
          { emitPillToast: true }
        );
      },
    });
    trackMedWrite('medical_consultations', `rx_${scoped.id}`, scoped.patientName, () =>
      medicalService.upsertPrescription(scoped, medCtx),
      { opId, undoEntryId: undoEntry?.id }
    );
    emitGuideAction('med_add_prescription');
  };

  const saveDoctorConfig = (doctorId: string, config: DoctorOrdonnanceConfig) => {
    const prevCfg = latestRef.current.doctorConfigs[doctorId]
      ? cloneSnapshot(latestRef.current.doctorConfigs[doctorId])
      : undefined;
    const nextCfg = cloneSnapshot(config);
    setDoctorConfigs((prev) => ({
      ...prev,
      [doctorId]: config,
    }));

    const opId = generateIdempotencyKey('med');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'medical_clinic',
      operationType: 'edit',
      businessId: medCtx.businessId,
      branchId: activeBranchId,
      entityLabel: config.doctorName,
      summary: pickLocalizedText(language, {
        fr: `Modèle ordonnance ${config.doctorName} enregistré`,
        en: `Prescription header for ${config.doctorName} saved`,
        ar: `تم حفظ إعدادات وصفة ${config.doctorName}`,
      }),
      undo: () => {
        setDoctorConfigs((prev) => {
          const copy = { ...prev };
          if (prevCfg) {
            copy[doctorId] = cloneSnapshot(prevCfg);
          } else {
            delete copy[doctorId];
          }
          return copy;
        });
        if (prevCfg) {
          trackMedWrite('medical_departments', doctorId, config.doctorName, () =>
            medicalService.upsertOrdonnanceConfig(cloneSnapshot(prevCfg), medCtx),
            { emitPillToast: true }
          );
        }
      },
      redo: () => {
        const re = cloneSnapshot(nextCfg);
        setDoctorConfigs((prev) => ({ ...prev, [doctorId]: re }));
        trackMedWrite('medical_departments', doctorId, config.doctorName, () =>
          medicalService.upsertOrdonnanceConfig(re, medCtx),
          { emitPillToast: true }
        );
      },
    });
    trackMedWrite('medical_departments', doctorId, config.doctorName, () =>
      medicalService.upsertOrdonnanceConfig(config, medCtx),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const addCertificate = (cert: MedicalCertificateRecord) => {
    const scoped = withBranch(cert);
    const snap = cloneSnapshot(scoped);
    setCertificates((prev) => [scoped, ...prev]);

    const opId = generateIdempotencyKey('med');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'medical_clinic',
      operationType: 'create',
      businessId: medCtx.businessId,
      branchId: activeBranchId,
      entityLabel: scoped.patientName,
      summary: pickLocalizedText(language, {
        fr: `Certificat médical ${scoped.patientName} émis`,
        en: `Medical certificate for ${scoped.patientName} issued`,
        ar: `تم إصدار شهادة طبية للمريض ${scoped.patientName}`,
      }),
      undo: () => {
        setCertificates((prev) => prev.filter((c) => c.id !== snap.id));
        trackMedWrite('medical_consultations', `cert_${snap.id}`, snap.patientName, () =>
          syncCoordinator.softDeleteRow('medical_consultations', `cert_${snap.id}`, currentStaffId),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setCertificates((prev) => (prev.some((c) => c.id === re.id) ? prev : [re, ...prev]));
        trackMedWrite('medical_consultations', `cert_${re.id}`, re.patientName, () =>
          syncCoordinator
            .restoreRow('medical_consultations', `cert_${re.id}`, currentStaffId)
            .then(() => medicalService.upsertCertificate(re, medCtx)),
          { emitPillToast: true }
        );
      },
    });
    trackMedWrite('medical_consultations', `cert_${scoped.id}`, scoped.patientName, () =>
      medicalService.upsertCertificate(scoped, medCtx),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const addLabRecord = (lab: MedicalLabRecord) => {
    const scoped = withBranch(lab);
    const snap = cloneSnapshot(scoped);
    setLabRecords((prev) => [scoped, ...prev]);

    const opId = generateIdempotencyKey('med');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'medical_clinic',
      operationType: 'create',
      businessId: medCtx.businessId,
      branchId: activeBranchId,
      entityLabel: scoped.patientName,
      summary: pickLocalizedText(language, {
        fr: `Bilan labo ${scoped.testCategory} (${scoped.patientName}) ajouté`,
        en: `Lab record ${scoped.testCategory} (${scoped.patientName}) added`,
        ar: `تمت إضافة تحليل مخبري (${scoped.patientName})`,
      }),
      undo: () => {
        setLabRecords((prev) => prev.filter((l) => l.id !== snap.id));
        trackMedWrite('medical_consultations', `lab_${snap.id}`, snap.patientName, () =>
          syncCoordinator.softDeleteRow('medical_consultations', `lab_${snap.id}`, currentStaffId),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setLabRecords((prev) => (prev.some((l) => l.id === re.id) ? prev : [re, ...prev]));
        trackMedWrite('medical_consultations', `lab_${re.id}`, re.patientName, () =>
          syncCoordinator
            .restoreRow('medical_consultations', `lab_${re.id}`, currentStaffId)
            .then(() => medicalService.upsertLabRecord(re, medCtx)),
          { emitPillToast: true }
        );
      },
    });
    trackMedWrite('medical_consultations', `lab_${scoped.id}`, scoped.patientName, () =>
      medicalService.upsertLabRecord(scoped, medCtx),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const addChifaClaim = (claim: ChifaClaimRecord) => {
    const scoped = withBranch(claim);
    const snap = cloneSnapshot(scoped);
    setChifaClaims((prev) => [scoped, ...prev]);

    const opId = generateIdempotencyKey('med');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'medical_clinic',
      operationType: 'create',
      businessId: medCtx.businessId,
      branchId: activeBranchId,
      entityLabel: scoped.claimNumber,
      summary: pickLocalizedText(language, {
        fr: `Bordereau Chifa ${scoped.claimNumber} enregistré`,
        en: `Chifa claim ${scoped.claimNumber} created`,
        ar: `تم تسجيل ملف شفاء ${scoped.claimNumber}`,
      }),
      undo: () => {
        setChifaClaims((prev) => prev.filter((c) => c.id !== snap.id));
        trackMedWrite('medical_invoices', `chifa_${snap.id}`, snap.claimNumber || snap.id, () =>
          syncCoordinator.softDeleteRow('medical_invoices', `chifa_${snap.id}`, currentStaffId),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setChifaClaims((prev) => (prev.some((c) => c.id === re.id) ? prev : [re, ...prev]));
        trackMedWrite('medical_invoices', `chifa_${re.id}`, re.claimNumber || re.id, () =>
          syncCoordinator
            .restoreRow('medical_invoices', `chifa_${re.id}`, currentStaffId)
            .then(() => medicalService.upsertChifaClaim(re, medCtx)),
          { emitPillToast: true }
        );
      },
    });
    trackMedWrite('medical_invoices', `chifa_${scoped.id}`, scoped.claimNumber || scoped.id, () =>
      medicalService.upsertChifaClaim(scoped, medCtx),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const addCashClosure = (closure: DailyCashClosure) => {
    const scoped = withBranch(closure);
    const snap = cloneSnapshot(scoped);
    setCashClosures((prev) => [scoped, ...prev]);

    const opId = generateIdempotencyKey('med');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'medical_clinic',
      operationType: 'create',
      businessId: medCtx.businessId,
      branchId: activeBranchId,
      entityLabel: scoped.date || scoped.id,
      summary: pickLocalizedText(language, {
        fr: `Clôture caisse médicale ${scoped.date || ''} enregistrée`.trim(),
        en: `Medical cash closure ${scoped.date || ''} saved`.trim(),
        ar: `تم تسجيل إغلاق الصندوق الطبي ${scoped.date || ''}`.trim(),
      }),
      undo: () => {
        setCashClosures((prev) => prev.filter((c) => c.id !== snap.id));
        trackMedWrite('medical_cash_closures', snap.id, snap.date || snap.id, () =>
          medicalService.deleteCashClosure(snap.id, currentStaffId),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setCashClosures((prev) => (prev.some((c) => c.id === re.id) ? prev : [re, ...prev]));
        trackMedWrite('medical_cash_closures', re.id, re.date || re.id, () =>
          syncCoordinator
            .restoreRow('medical_cash_closures', re.id, currentStaffId)
            .then(() => medicalService.upsertCashClosure(re, medCtx)),
          { emitPillToast: true }
        );
      },
    });
    trackMedWrite('medical_cash_closures', scoped.id, scoped.date || scoped.id, () =>
      medicalService.upsertCashClosure(scoped, medCtx),
      { opId, undoEntryId: undoEntry?.id }
    );
  };

  const updateCashClosureNotes = (id: string, notes: string) => {
    const existing = latestRef.current.cashClosures.find((c) => c.id === id);
    if (!existing) return { ok: false as const, reason: 'not_found' as const };
    if (existing.journalEntryId || existing.source === 'legacy') {
      showToast({
        type: 'warning',
        title: pickLocalizedText(language, {
          fr: 'Clôture verrouillée',
          en: 'Closure Locked',
          ar: 'إغلاق مقفل',
        }),
        message: pickLocalizedText(language, {
          fr: existing.source === 'legacy'
            ? 'Les clôtures historiques archivées sont en lecture seule.'
            : 'Cette clôture est comptabilisée au journal et ne peut plus être modifiée.',
          en: existing.source === 'legacy'
            ? 'Legacy archived closures are read-only.'
            : 'This closure is posted to the accounting journal and cannot be modified.',
          ar: existing.source === 'legacy'
            ? 'الإغلاقات التاريخية المؤرشفة للقراءة فقط.'
            : 'هذا الإغلاق مرحّل إلى اليومية المحاسبية ولا يمكن تعديله.',
        }),
      });
      return { ok: false as const, reason: 'locked' as const };
    }
    const prevSnap = cloneSnapshot(existing);
    const updated: DailyCashClosure = withBranch({
      ...existing,
      notes: notes.trim(),
    });
    const nextSnap = cloneSnapshot(updated);
    setCashClosures((prev) => prev.map((c) => (c.id === id ? updated : c)));

    const opId = generateIdempotencyKey('med');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'medical_clinic',
      operationType: 'edit',
      businessId: medCtx.businessId,
      branchId: activeBranchId,
      entityLabel: updated.date || updated.id,
      summary: pickLocalizedText(language, {
        fr: `Notes de clôture ${updated.date || ''} mises à jour`.trim(),
        en: `Cash closure ${updated.date || ''} notes updated`.trim(),
        ar: `تم تحديث ملاحظات الإغلاق ${updated.date || ''}`.trim(),
      }),
      undo: () => {
        const prevCopy = cloneSnapshot(prevSnap);
        setCashClosures((prev) => prev.map((c) => (c.id === prevCopy.id ? prevCopy : c)));
        trackMedWrite('medical_cash_closures', prevCopy.id, prevCopy.date || prevCopy.id, () =>
          medicalService.upsertCashClosure(prevCopy, medCtx),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const nextCopy = cloneSnapshot(nextSnap);
        setCashClosures((prev) => prev.map((c) => (c.id === nextCopy.id ? nextCopy : c)));
        trackMedWrite('medical_cash_closures', nextCopy.id, nextCopy.date || nextCopy.id, () =>
          medicalService.upsertCashClosure(nextCopy, medCtx),
          { emitPillToast: true }
        );
      },
    });
    trackMedWrite('medical_cash_closures', updated.id, updated.date || updated.id, () =>
      medicalService.upsertCashClosure(updated, medCtx),
      { opId, undoEntryId: undoEntry?.id }
    );
    return { ok: true as const };
  };

  const deleteCashClosure = (id: string) => {
    const idx = latestRef.current.cashClosures.findIndex((c) => c.id === id);
    if (idx < 0) return { ok: false as const, reason: 'not_found' as const };
    const existing = cloneSnapshot(latestRef.current.cashClosures[idx]);
    if (existing.journalEntryId || existing.source === 'legacy') {
      showToast({
        type: 'warning',
        title: pickLocalizedText(language, {
          fr: 'Suppression impossible',
          en: 'Cannot Delete Closure',
          ar: 'تعذر حذف الإغلاق',
        }),
        message: pickLocalizedText(language, {
          fr: existing.source === 'legacy'
            ? 'Les clôtures historiques archivées ne peuvent pas être supprimées ici.'
            : 'Cette clôture est comptabilisée au journal et ne peut pas être supprimée.',
          en: existing.source === 'legacy'
            ? 'Legacy archived closures cannot be deleted here.'
            : 'This closure is posted to the accounting journal and cannot be deleted.',
          ar: existing.source === 'legacy'
            ? 'لا يمكن حذف الإغلاقات التاريخية المؤرشفة من هنا.'
            : 'هذا الإغلاق مرحّل إلى اليومية المحاسبية ولا يمكن حذفه.',
        }),
      });
      return { ok: false as const, reason: 'locked' as const };
    }
    setCashClosures((prev) => prev.filter((c) => c.id !== id));

    const opId = generateIdempotencyKey('med');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'medical_clinic',
      operationType: 'delete',
      businessId: medCtx.businessId,
      branchId: activeBranchId,
      entityLabel: existing.date || existing.id,
      summary: pickLocalizedText(language, {
        fr: `Clôture caisse ${existing.date || ''} supprimée`.trim(),
        en: `Cash closure ${existing.date || ''} deleted`.trim(),
        ar: `تم حذف إغلاق الصندوق ${existing.date || ''}`.trim(),
      }),
      undo: () => {
        restoreAt(setCashClosures, existing, idx);
        trackMedWrite('medical_cash_closures', existing.id, existing.date || existing.id, () =>
          syncCoordinator
            .restoreRow('medical_cash_closures', existing.id, currentStaffId)
            .then(() => medicalService.upsertCashClosure(cloneSnapshot(existing), medCtx)),
          { emitPillToast: true }
        );
      },
      redo: () => {
        setCashClosures((prev) => prev.filter((c) => c.id !== existing.id));
        trackMedWrite('medical_cash_closures', existing.id, existing.date || existing.id, () =>
          medicalService.deleteCashClosure(existing.id, currentStaffId),
          { emitPillToast: true }
        );
      },
    });
    trackMedWrite('medical_cash_closures', id, existing.date || id, () =>
      medicalService.deleteCashClosure(id, currentStaffId),
      { opId, undoEntryId: undoEntry?.id }
    );
    return { ok: true as const };
  };

  const toggleEmergencyAlarm = (overrideState?: boolean) => {
    const prevVal = latestRef.current.isEmergencyAlarmActive;
    const nextVal = typeof overrideState === 'boolean' ? overrideState : !prevVal;
    if (prevVal === nextVal) return;
    setIsEmergencyAlarmActive(nextVal);

    registerUndoEntry({
      vertical: 'medical_clinic',
      operationType: 'status',
      businessId: medCtx.businessId,
      branchId: activeBranchId,
      entityLabel: 'Urgence',
      summary: pickLocalizedText(language, {
        fr: nextVal ? 'Alerte urgence clinique activée' : 'Alerte urgence clinique désactivée',
        en: nextVal ? 'Clinic emergency alarm activated' : 'Clinic emergency alarm cleared',
        ar: nextVal ? 'تم تفعيل إنذار الطوارئ' : 'تم إيقاف إنذار الطوارئ',
      }),
      undo: () => setIsEmergencyAlarmActive(prevVal),
      redo: () => setIsEmergencyAlarmActive(nextVal),
    });
  };

  const applyDepleteConsumable = (
    itemCode: string,
    quantity: number,
    referenceDate?: string,
    opIdOverride?: string,
    undoEntryIdOverride?: string
  ) => {
    const existing = latestRef.current.consumables.find(
      (item) => (item.itemCode === itemCode || item.id === itemCode) && belongsToActiveBranch(item)
    ) || latestRef.current.consumables.find(
      (item) => item.itemCode === itemCode || item.id === itemCode
    );
    if (!existing) {
      return {
        ok: false as const,
        errorCode: 'MEDICAL_CONSUMABLE_NOT_FOUND',
        errorMessage: `Consommable introuvable (${itemCode}).`,
        matchedPrev: null as ClinicConsumableItem | null,
        matchedNext: null as ClinicConsumableItem | null,
      };
    }
    const fefo = consumeConsumableFefo({
      item: existing,
      quantity,
      referenceDate,
    });
    if (!fefo.ok || !fefo.updatedItem) {
      return {
        ok: false as const,
        errorCode: fefo.errorCode,
        errorMessage: fefo.errorMessage,
        matchedPrev: null as ClinicConsumableItem | null,
        matchedNext: null as ClinicConsumableItem | null,
      };
    }

    const matchedPrev = cloneSnapshot(existing);
    const matchedNext = cloneSnapshot(withBranch(fefo.updatedItem));
    setConsumables((prev) =>
      prev.map((item) => (item.id === existing.id ? matchedNext : item))
    );
    trackMedWrite('medical_consumables', existing.id, existing.name, () =>
      medicalService.consumeSupplyFefo(existing.id, quantity, referenceDate, existing.version),
      { opId: opIdOverride, undoEntryId: undoEntryIdOverride }
    );

    return {
      ok: true as const,
      deductedLots: fefo.deductedLots || [],
      matchedPrev: matchedPrev as ClinicConsumableItem | null,
      matchedNext: matchedNext as ClinicConsumableItem | null,
    };
  };

  const depleteConsumable = (itemCode: string, quantity: number, referenceDate?: string) => {
    const opId = generateIdempotencyKey('med');
    const res = applyDepleteConsumable(itemCode, quantity, referenceDate, opId);
    if (!res.ok) {
      showToast({
        type: 'error',
        title: pickLocalizedText(language, {
          fr: 'Sortie FEFO bloquée',
          en: 'FEFO Depletion Blocked',
          ar: 'تم حظر صرف المستلزم',
        }),
        message: res.errorMessage || 'Stock indisponible',
      });
      return {
        ok: false as const,
        errorCode: res.errorCode,
        errorMessage: res.errorMessage,
      };
    }

    const prevSnap = res.matchedPrev;
    const matchedNext = res.matchedNext;
    if (prevSnap && matchedNext) {
      const nextSnap = matchedNext;
      registerUndoEntry({
        opId,
        syncStatus: 'saving',
        vertical: 'medical_clinic',
        operationType: 'edit',
        businessId: medCtx.businessId,
        branchId: activeBranchId,
        entityLabel: prevSnap.name,
        summary: pickLocalizedText(language, {
          fr: `Sortie FEFO ${prevSnap.name} (-${quantity})`,
          en: `FEFO depleted: ${prevSnap.name} (-${quantity})`,
          ar: `تم خصم ${prevSnap.name} (-${quantity})`,
        }),
        undo: () => {
          const prevCopy = cloneSnapshot(prevSnap);
          setConsumables((prev) => prev.map((c) => (c.id === prevCopy.id ? prevCopy : c)));
          trackMedWrite('medical_consumables', prevCopy.id, prevCopy.name, () =>
            medicalService.upsertConsumable(prevCopy, medCtx),
            { emitPillToast: true }
          );
        },
        redo: () => {
          const nextCopy = cloneSnapshot(nextSnap);
          setConsumables((prev) => prev.map((c) => (c.id === nextCopy.id ? nextCopy : c)));
          trackMedWrite('medical_consumables', nextCopy.id, nextCopy.name, () =>
            medicalService.upsertConsumable(nextCopy, medCtx),
            { emitPillToast: true }
          );
        },
      });
    }
    return {
      ok: true as const,
      deductedLots: res.deductedLots,
    };
  };

  const restockConsumable = (
    itemCode: string,
    quantity: number,
    options?: { lotNumber?: string; expiryDate?: string; receivedAt?: string }
  ) => {
    const existing = latestRef.current.consumables.find(
      (item) => (item.itemCode === itemCode || item.id === itemCode) && belongsToActiveBranch(item)
    ) || latestRef.current.consumables.find(
      (item) => item.itemCode === itemCode || item.id === itemCode
    );
    if (!existing) return { ok: false as const };
    const prevSnap = cloneSnapshot(existing);
    const defaultLot = `LOT-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}`;
    const defaultExpiry = new Date(Date.now() + 365 * 86_400_000).toISOString().slice(0, 10);
    const updatedItem = withBranch(
      restockConsumableLot({
        item: existing,
        quantity,
        lotNumber: options?.lotNumber?.trim() || defaultLot,
        expiryDate: options?.expiryDate?.trim() || defaultExpiry,
        receivedAt: options?.receivedAt,
      })
    );
    const capturedNext = cloneSnapshot(updatedItem);
    setConsumables((prev) =>
      prev.map((item) => (item.id === existing.id ? updatedItem : item))
    );

    const opId = generateIdempotencyKey('med');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'medical_clinic',
      operationType: 'edit',
      businessId: medCtx.businessId,
      branchId: activeBranchId,
      entityLabel: prevSnap.name,
      summary: pickLocalizedText(language, {
        fr: `Réapprovisionnement ${prevSnap.name} (+${quantity})`,
        en: `Restocked ${prevSnap.name} (+${quantity})`,
        ar: `تم تزويد ${prevSnap.name} (+${quantity})`,
      }),
      undo: () => {
        const prevCopy = cloneSnapshot(prevSnap);
        setConsumables((prev) => prev.map((c) => (c.id === prevCopy.id ? prevCopy : c)));
        trackMedWrite('medical_consumables', prevCopy.id, prevCopy.name, () =>
          medicalService.upsertConsumable(prevCopy, medCtx),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const nextCopy = cloneSnapshot(capturedNext);
        setConsumables((prev) => prev.map((c) => (c.id === nextCopy.id ? nextCopy : c)));
        trackMedWrite('medical_consumables', nextCopy.id, nextCopy.name, () =>
          medicalService.upsertConsumable(nextCopy, medCtx),
          { emitPillToast: true }
        );
      },
    });
    trackMedWrite('medical_consumables', capturedNext.id, prevSnap.name, () =>
      medicalService.upsertConsumable(capturedNext, medCtx),
      { opId, undoEntryId: undoEntry?.id }
    );
    return { ok: true as const, item: capturedNext };
  };

  const depleteForAct = (actCode: string, referenceDate?: string) => {
    const prevConsumables = cloneSnapshot(latestRef.current.consumables);
    const customAct = latestRef.current.ngapActs.find((a) => a.code === actCode);
    const actDef = customAct || getNgapActDefinition(actCode);
    const depletedItems: ClinicConsumableItem[] = [];
    const blockedErrors: string[] = [];

    actDef.linkedConsumables.forEach((req) => {
      const exists = prevConsumables.some(
        (item) => item.itemCode === req.itemCode || item.id === req.itemCode
      );
      if (!exists) return;
      const res = applyDepleteConsumable(req.itemCode, req.quantity, referenceDate);
      if (res.ok && res.matchedNext) {
        depletedItems.push(res.matchedNext);
      } else if (!res.ok && res.errorMessage) {
        blockedErrors.push(res.errorMessage);
      }
    });

    if (blockedErrors.length > 0) {
      showToast({
        type: 'warning',
        title: pickLocalizedText(language, {
          fr: 'Alerte consommables FEFO',
          en: 'FEFO Supply Warning',
          ar: 'تنبيه مخزون المستلزمات',
        }),
        message: blockedErrors[0],
      });
    }

    if (depletedItems.length === 0) return;

    registerUndoEntry({
      vertical: 'medical_clinic',
      operationType: 'bulk',
      businessId: medCtx.businessId,
      branchId: activeBranchId,
      entityLabel: actCode,
      summary: pickLocalizedText(language, {
        fr: `Consommables FEFO déduits pour acte ${actCode}`,
        en: `FEFO consumables deducted for act ${actCode}`,
        ar: `تم خصم المستلزمات للعمل الطبي ${actCode}`,
      }),
      undo: () => {
        const prevList = cloneSnapshot(prevConsumables);
        setConsumables(prevList);
        prevList.forEach((item) => {
          trackMedWrite('medical_consumables', item.id, item.name, () =>
            medicalService.upsertConsumable(item, medCtx)
          );
        });
      },
    });
  };

  const transmitChifaBordereau = (params?: {
    periodMonth?: string;
    cnasCenterCode?: string;
    claimIds?: string[];
  }) => {
    const branchClaims = latestRef.current.chifaClaims.filter(belongsToActiveBranch);
    const targetClaims =
      params?.claimIds && params.claimIds.length > 0
        ? branchClaims.filter((c) => params.claimIds!.includes(c.id))
        : branchClaims.filter(
            (c) => !(c.isTransmitted ?? c.status === 'Submitted') && c.status !== 'Reimbursed'
          );

    const batchRes = buildChifaBordereauBatch({
      accountId: requireTenantAccountId(medCtx.accountId),
      businessId: medCtx.businessId,
      branchId: activeBranchId,
      claims: targetClaims,
      periodMonth: params?.periodMonth,
      cnasCenterCode: params?.cnasCenterCode,
      transmitted: true,
    });

    if (!batchRes.ok || !batchRes.bordereau) {
      const msg =
        targetClaims.length === 0 && branchClaims.length > 0
          ? pickLocalizedText(language, {
              fr: 'Toutes les fiches Chifa actives ont déjà été télétransmises.',
              en: 'All active Chifa claims have already been transmitted.',
              ar: 'تم إرسال جميع ملفات شفاء النشطة مسبقاً.',
            })
          : batchRes.errorMessage || 'Aucune fiche Chifa à télétransmettre.';
      showToast({
        type: 'warning',
        title: 'Télétransmission CNAS',
        message: msg,
      });
      return {
        ok: false as const,
        errorCode: batchRes.errorCode || 'MEDICAL_BORDEREAU_EMPTY',
        errorMessage: msg,
      };
    }

    const bordereau = batchRes.bordereau;
    const prevClaimsSnap = cloneSnapshot(targetClaims);
    const transmittedDate = new Date().toISOString().slice(0, 10);
    const claimIdSet = new Set(bordereau.claimIds);
    const updatedClaims = targetClaims.map((cl) => ({
      ...cl,
      status: 'Submitted' as const,
      isTransmitted: true,
      submissionDate: cl.submissionDate || transmittedDate,
      batchNumber: bordereau.bordereauNumber,
      bordereauNumber: bordereau.bordereauNumber,
    }));

    setChifaBordereaux((prev) => [bordereau, ...prev]);
    setChifaClaims((prev) =>
      prev.map((cl) => {
        if (!claimIdSet.has(cl.id)) return cl;
        return updatedClaims.find((u) => u.id === cl.id) || cl;
      })
    );

    const opId = generateIdempotencyKey('med');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'medical_clinic',
      operationType: 'create',
      businessId: medCtx.businessId,
      branchId: activeBranchId,
      entityLabel: bordereau.bordereauNumber,
      summary: pickLocalizedText(language, {
        fr: `Bordereau Chifa ${bordereau.bordereauNumber} télétransmis`,
        en: `Chifa bordereau ${bordereau.bordereauNumber} transmitted`,
        ar: `تم إرسال جدول شفاء ${bordereau.bordereauNumber}`,
      }),
      undo: () => {
        const prevClaims = cloneSnapshot(prevClaimsSnap);
        setChifaBordereaux((prev) => prev.filter((b) => b.id !== bordereau.id));
        setChifaClaims((prev) =>
          prev.map((cl) => prevClaims.find((p) => p.id === cl.id) || cl)
        );
        trackMedWrite('medical_chifa_bordereaux', bordereau.id, bordereau.bordereauNumber, () =>
          syncCoordinator.softDeleteRow('medical_chifa_bordereaux', bordereau.id, currentStaffId),
          { emitPillToast: true }
        );
        prevClaims.forEach((cl) => {
          trackMedWrite('medical_invoices', `chifa_${cl.id}`, cl.claimNumber || cl.id, () =>
            medicalService.upsertChifaClaim(cl, medCtx)
          );
        });
      },
      redo: () => {
        setChifaBordereaux((prev) =>
          prev.some((b) => b.id === bordereau.id) ? prev : [bordereau, ...prev]
        );
        setChifaClaims((prev) =>
          prev.map((cl) => updatedClaims.find((u) => u.id === cl.id) || cl)
        );
        trackMedWrite('medical_chifa_bordereaux', bordereau.id, bordereau.bordereauNumber, () =>
          medicalService.transmitChifaBordereau(bordereau),
          { emitPillToast: true }
        );
        updatedClaims.forEach((cl) => {
          trackMedWrite('medical_invoices', `chifa_${cl.id}`, cl.claimNumber || cl.id, () =>
            medicalService.upsertChifaClaim(cl, medCtx)
          );
        });
      },
    });
    trackMedWrite('medical_chifa_bordereaux', bordereau.id, bordereau.bordereauNumber, () =>
      medicalService.transmitChifaBordereau(bordereau),
      { opId, undoEntryId: undoEntry?.id }
    );
    updatedClaims.forEach((cl) => {
      trackMedWrite('medical_invoices', `chifa_${cl.id}`, cl.claimNumber || cl.id, () =>
        medicalService.upsertChifaClaim(cl, medCtx)
      );
    });

    return { ok: true as const, bordereau };
  };

  const settleChifaBordereau = (bordereauId: string, settlementReference?: string) => {
    const existing = latestRef.current.chifaBordereaux.find((b) => b.id === bordereauId);
    if (!existing) {
      return { ok: false as const, errorMessage: 'Bordereau introuvable.' };
    }
    if (existing.status === 'Reimbursed' || existing.status === 'Settled') {
      return { ok: false as const, errorMessage: 'Bordereau déjà encaissé.' };
    }

    const prevSnap = cloneSnapshot(existing);
    const ref = settlementReference?.trim() || `VIR-CNAS-${existing.bordereauNumber}`;
    const settledAt = new Date().toISOString();
    let updated: MedicalChifaBordereau = {
      ...existing,
      status: 'Reimbursed',
      reimbursedAt: settledAt,
      settlementReference: ref,
      updatedAt: settledAt,
    };

    const scfDraft = buildChifaSettlementScfDraft({
      bordereau: updated,
      settlementDate: settledAt.slice(0, 10),
      settlementReference: ref,
    });
    const scfRes =
      updated.totalCnasCentimes > 0 && medCtx.businessId && activeBranchId
        ? atriumActions.postManualJournalEntry({
            ...scfDraft,
            silentSuccessToast: true,
          })
        : { ok: false as const, entry: undefined };

    if (scfRes.ok && scfRes.entry) {
      updated = { ...updated, journalEntryId: scfRes.entry.id };
    }

    if (updated.totalCnasCentimes > 0 && medCtx.businessId && activeBranchId) {
      try {
        const cnasParty = atriumActions.ensurePartyForEntity({
          businessId: medCtx.businessId,
          branchId: activeBranchId,
          sourceVertical: 'medical_clinic',
          entityType: 'b2b_client',
          entityId: `cnas_${updated.cnasCenterCode || '1601'}`,
          partyKind: 'company',
          displayName: `CNAS Centre ${updated.cnasCenterCode || '1601'}`,
        });
        const payment = atriumActions.recordUnifiedPayment({
          sourceVertical: 'medical_clinic',
          partyId: cnasParty.party.id,
          partyName: `CNAS Centre ${updated.cnasCenterCode || '1601'}`,
          method: 'bank_transfer',
          direction: 'inflow',
          amountDzd: centimesToDzd(updated.totalCnasCentimes),
          paymentDate: settledAt.slice(0, 10),
          allocations: [],
          idempotencyKey: `med_chifa_pay_${updated.id}`,
        });
        if (payment?.id) {
          updated = { ...updated, unifiedPaymentId: payment.id };
        }
      } catch {
        // Best-effort unified payment link
      }
    }

    const claimIdSet = new Set(updated.claimIds || []);
    const prevClaimsSnap = cloneSnapshot(
      latestRef.current.chifaClaims.filter((c) => claimIdSet.has(c.id))
    );

    setChifaBordereaux((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
    setChifaClaims((prev) =>
      prev.map((c) =>
        claimIdSet.has(c.id) ? { ...c, status: 'Reimbursed', isTransmitted: true } : c
      )
    );

    const opId = generateIdempotencyKey('med');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'medical_clinic',
      operationType: 'status',
      businessId: medCtx.businessId,
      branchId: activeBranchId,
      entityLabel: updated.bordereauNumber,
      summary: pickLocalizedText(language, {
        fr: `Règlement CNAS ${updated.bordereauNumber} encaissé`,
        en: `CNAS bordereau ${updated.bordereauNumber} settled`,
        ar: `تم تحصيل جدول شفاء ${updated.bordereauNumber}`,
      }),
      undo: () => {
        const prevCopy = cloneSnapshot(prevSnap);
        setChifaBordereaux((prev) => prev.map((b) => (b.id === prevCopy.id ? prevCopy : b)));
        setChifaClaims((prev) =>
          prev.map((c) => prevClaimsSnap.find((p) => p.id === c.id) || c)
        );
        trackMedWrite('medical_chifa_bordereaux', prevCopy.id, prevCopy.bordereauNumber, () =>
          medicalService.upsertChifaBordereau(prevCopy),
          { emitPillToast: true }
        );
        prevClaimsSnap.forEach((cl) => {
          trackMedWrite('medical_invoices', `chifa_${cl.id}`, cl.claimNumber || cl.id, () =>
            medicalService.upsertChifaClaim(cloneSnapshot(cl), medCtx)
          );
        });
      },
      redo: () => {
        const nextCopy = cloneSnapshot(updated);
        setChifaBordereaux((prev) => prev.map((b) => (b.id === nextCopy.id ? nextCopy : b)));
        setChifaClaims((prev) =>
          prev.map((c) =>
            claimIdSet.has(c.id) ? { ...c, status: 'Reimbursed', isTransmitted: true } : c
          )
        );
        trackMedWrite('medical_chifa_bordereaux', nextCopy.id, nextCopy.bordereauNumber, () =>
          medicalService.settleChifaBordereau({
            bordereauId: nextCopy.id,
            settlementReference: ref,
            unifiedPaymentId: nextCopy.unifiedPaymentId,
            journalEntryId: nextCopy.journalEntryId,
            expectedVersion: prevSnap.version,
          }),
          { emitPillToast: true }
        );
        prevClaimsSnap.forEach((cl) => {
          trackMedWrite('medical_invoices', `chifa_${cl.id}`, cl.claimNumber || cl.id, () =>
            medicalService.upsertChifaClaim({ ...cloneSnapshot(cl), status: 'Reimbursed', isTransmitted: true }, medCtx)
          );
        });
      },
    });
    trackMedWrite('medical_chifa_bordereaux', updated.id, updated.bordereauNumber, () =>
      medicalService.settleChifaBordereau({
        bordereauId: updated.id,
        settlementReference: ref,
        unifiedPaymentId: updated.unifiedPaymentId,
        journalEntryId: updated.journalEntryId,
        expectedVersion: existing.version,
      }),
      { opId, undoEntryId: undoEntry?.id }
    );
    prevClaimsSnap.forEach((cl) => {
      trackMedWrite('medical_invoices', `chifa_${cl.id}`, cl.claimNumber || cl.id, () =>
        medicalService.upsertChifaClaim({ ...cl, status: 'Reimbursed', isTransmitted: true }, medCtx)
      );
    });

    return {
      ok: true as const,
      bordereau: updated,
      journalEntryId: scfRes.entry?.id,
    };
  };

  const issueDoctorPayout = (params: {
    practitionerId: string;
    periodMonth?: string;
    paymentMethod?: 'bank_transfer' | 'cash';
    notes?: string;
  }) => {
    const doc =
      latestRef.current.practitioners.find((p) => p.id === params.practitionerId) ||
      scopedPractitioners.find((p) => p.id === params.practitionerId);
    if (!doc) {
      return { ok: false as const, errorMessage: 'Praticien introuvable.' };
    }

    const branchConsults = latestRef.current.consultations.filter(belongsToActiveBranch);
    const branchPayouts = latestRef.current.doctorPayouts.filter(belongsToActiveBranch);
    const [summary] = aggregatePractitionerTurnovers({
      practitioners: [doc],
      consultations: branchConsults,
      payouts: branchPayouts,
      periodMonth: params.periodMonth,
    });

    if (!summary || summary.pendingPayoutCentimes <= 0) {
      const msg = pickLocalizedText(language, {
        fr: `Aucun solde d'honoraires à régler pour ${doc.fullName}.`,
        en: `No pending practitioner payout due for ${doc.fullName}.`,
        ar: `لا توجد مستحقات معلقة للطبيب ${doc.fullName}.`,
      });
      showToast({
        type: 'warning',
        title: 'Rétrocession Honoraires',
        message: msg,
      });
      return { ok: false as const, errorMessage: msg };
    }

    const nowIso = new Date().toISOString();
    let payout: MedicalDoctorPayout = {
      id: `pay_${Date.now()}_${doc.id}`,
      accountId: requireTenantAccountId(medCtx.accountId),
      businessId: medCtx.businessId,
      branchId: activeBranchId,
      practitionerId: doc.id,
      practitionerRef: doc.id,
      practitionerName: doc.fullName || doc.name || 'Dr. Praticien',
      periodMonth: summary.periodMonth,
      consultationsCount: summary.consultationsCount,
      grossTurnoverCentimes: summary.grossTurnoverCentimes,
      commissionRateBps: Math.round(summary.commissionRatePercent * 100),
      doctorPayoutCentimes: summary.pendingPayoutCentimes,
      polyclinicShareCentimes: summary.polyclinicShareCentimes,
      status: 'issued',
      issuedAt: nowIso,
      notes: params.notes,
    };

    const scfDraft = buildDoctorPayoutScfDraft({
      payout,
      paymentMethod: params.paymentMethod || 'bank_transfer',
    });
    const scfRes =
      medCtx.businessId && activeBranchId
        ? atriumActions.postManualJournalEntry({
            ...scfDraft,
            silentSuccessToast: true,
          })
        : { ok: false as const, entry: undefined };

    if (scfRes.ok && scfRes.entry) {
      payout = { ...payout, journalEntryId: scfRes.entry.id };
    }

    const payoutSnap = cloneSnapshot(payout);
    setDoctorPayouts((prev) => [payout, ...prev]);

    const opId = generateIdempotencyKey('med');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'medical_clinic',
      operationType: 'create',
      businessId: medCtx.businessId,
      branchId: activeBranchId,
      entityLabel: payout.practitionerName,
      summary: pickLocalizedText(language, {
        fr: `Règlement honoraires ${payout.practitionerName} émis`,
        en: `Practitioner payout ${payout.practitionerName} issued`,
        ar: `تم إصدار مستحقات ${payout.practitionerName}`,
      }),
      undo: () => {
        setDoctorPayouts((prev) => prev.filter((p) => p.id !== payoutSnap.id));
        trackMedWrite('medical_doctor_payouts', payoutSnap.id, payoutSnap.practitionerName, () =>
          syncCoordinator.softDeleteRow('medical_doctor_payouts', payoutSnap.id, currentStaffId),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const re = cloneSnapshot(payoutSnap);
        setDoctorPayouts((prev) => (prev.some((p) => p.id === re.id) ? prev : [re, ...prev]));
        trackMedWrite('medical_doctor_payouts', re.id, re.practitionerName, () =>
          medicalService.issuePractitionerPayout(re, medCtx),
          { emitPillToast: true }
        );
      },
    });
    trackMedWrite('medical_doctor_payouts', payout.id, payout.practitionerName, () =>
      medicalService.issuePractitionerPayout(payout, medCtx),
      { opId, undoEntryId: undoEntry?.id }
    );

    return {
      ok: true as const,
      payout,
      journalEntryId: scfRes.entry?.id,
    };
  };

  const deleteConsumable = (id: string) => {
    const idx = latestRef.current.consumables.findIndex((c) => c.id === id);
    const existing = idx >= 0 ? cloneSnapshot(latestRef.current.consumables[idx]) : null;
    setConsumables((prev) => prev.filter((c) => c.id !== id));

    const opId = generateIdempotencyKey('med');
    let undoEntryId: string | undefined;
    if (existing) {
      const undoEntry = registerUndoEntry({
        opId,
        syncStatus: 'saving',
        vertical: 'medical_clinic',
        operationType: 'delete',
        businessId: medCtx.businessId,
        branchId: activeBranchId,
        entityLabel: existing.name,
        summary: pickLocalizedText(language, {
          fr: `Consommable ${existing.name} supprimé`,
          en: `Consumable ${existing.name} deleted`,
          ar: `تم حذف المستلزم ${existing.name}`,
        }),
        undo: () => {
          restoreAt(setConsumables, existing, idx);
          trackMedWrite('medical_consumables', existing.id, existing.name, () =>
            syncCoordinator
              .restoreRow('medical_consumables', existing.id, currentStaffId)
              .then(() => medicalService.upsertConsumable(cloneSnapshot(existing), medCtx)),
            { emitPillToast: true }
          );
        },
        redo: () => {
          setConsumables((prev) => prev.filter((c) => c.id !== existing.id));
          trackMedWrite('medical_consumables', existing.id, existing.name, () =>
            medicalService.deleteConsumable(existing.id, currentStaffId),
            { emitPillToast: true }
          );
        },
      });
      undoEntryId = undoEntry?.id;
    }
    trackMedWrite('medical_consumables', id, existing?.name || id, () =>
      medicalService.deleteConsumable(id, currentStaffId),
      { opId, undoEntryId, emitPillToast: !existing }
    );
  };

  const addConsumable = (item: ClinicConsumableItem) => {
    const skuKey = (item.itemCode || '').trim().toLowerCase();
    if (
      skuKey &&
      latestRef.current.consumables.some(
        (c) => belongsToActiveBranch(c) && (c.itemCode || c.id).trim().toLowerCase() === skuKey
      )
    ) {
      showToast({
        type: 'warning',
        title: pickLocalizedText(language, {
          fr: 'Code SKU déjà utilisé',
          en: 'Duplicate SKU',
          ar: 'الرمز SKU مستخدم بالفعل',
        }),
        message: pickLocalizedText(language, {
          fr: `Un consommable avec le code "${item.itemCode}" existe déjà dans ce cabinet.`,
          en: `A consumable with SKU "${item.itemCode}" already exists in this branch.`,
          ar: `يوجد مستلزم بنفس الرمز "${item.itemCode}" في هذا الفرع.`,
        }),
      });
      return { ok: false as const, reason: 'duplicate_sku' as const };
    }
    const qty = Math.max(0, Number(item.currentStock ?? item.currentStockUnits ?? 0));
    const threshold = Math.max(0, Number(item.minStockAlert ?? item.reorderThresholdUnits ?? 0));
    const cost = Math.max(0, Number(item.unitCostDzd || 0));
    const initialLots =
      item.lots && item.lots.length > 0
        ? item.lots
        : item.lotNumber || item.expiryDate
        ? [
            {
              lotNumber: (item.lotNumber || `LOT-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}`).trim(),
              quantity: qty,
              expiryDate: item.expiryDate || undefined,
              receivedAt: new Date().toISOString().slice(0, 10),
              unitCostDzd: cost,
            },
          ]
        : [];
    const scoped: ClinicConsumableItem = withBranch({
      ...item,
      itemCode: (item.itemCode || item.id).trim(),
      name: item.name.trim(),
      unit: (item.unit || 'Boîte').trim(),
      currentStock: qty,
      currentStockUnits: qty,
      minStockAlert: threshold,
      reorderThresholdUnits: threshold,
      unitCostDzd: cost,
      lots: initialLots,
      lotNumber: item.lotNumber?.trim() || initialLots[0]?.lotNumber || undefined,
      expiryDate: item.expiryDate || initialLots[0]?.expiryDate || undefined,
    });
    const snap = cloneSnapshot(scoped);
    setConsumables((prev) => [scoped, ...prev]);

    const opId = generateIdempotencyKey('med');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'medical_clinic',
      operationType: 'create',
      businessId: medCtx.businessId,
      branchId: activeBranchId,
      entityLabel: scoped.name,
      summary: pickLocalizedText(language, {
        fr: `Consommable ${scoped.name} créé`,
        en: `Consumable ${scoped.name} created`,
        ar: `تم إنشاء المستلزم ${scoped.name}`,
      }),
      undo: () => {
        setConsumables((prev) => prev.filter((c) => c.id !== snap.id));
        trackMedWrite('medical_consumables', snap.id, snap.name, () =>
          medicalService.deleteConsumable(snap.id, currentStaffId),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const re = cloneSnapshot(snap);
        setConsumables((prev) => (prev.some((c) => c.id === re.id) ? prev : [re, ...prev]));
        trackMedWrite('medical_consumables', re.id, re.name, () =>
          syncCoordinator
            .restoreRow('medical_consumables', re.id, currentStaffId)
            .then(() => medicalService.upsertConsumable(re, medCtx)),
          { emitPillToast: true }
        );
      },
    });
    trackMedWrite('medical_consumables', scoped.id, scoped.name, () =>
      medicalService.upsertConsumable(scoped, medCtx),
      { opId, undoEntryId: undoEntry?.id }
    );
    return { ok: true as const };
  };

  const updateConsumable = (item: ClinicConsumableItem) => {
    const existing = latestRef.current.consumables.find((c) => c.id === item.id);
    if (!existing) return { ok: false as const, reason: 'not_found' as const };
    const skuKey = (item.itemCode || '').trim().toLowerCase();
    if (
      skuKey &&
      latestRef.current.consumables.some(
        (c) => c.id !== item.id && belongsToActiveBranch(c) && (c.itemCode || c.id).trim().toLowerCase() === skuKey
      )
    ) {
      showToast({
        type: 'warning',
        title: pickLocalizedText(language, {
          fr: 'Code SKU déjà utilisé',
          en: 'Duplicate SKU',
          ar: 'الرمز SKU مستخدم بالفعل',
        }),
        message: pickLocalizedText(language, {
          fr: `Un autre consommable utilise déjà le code "${item.itemCode}".`,
          en: `Another consumable already uses SKU "${item.itemCode}".`,
          ar: `يوجد مستلزم آخر يستخدم الرمز "${item.itemCode}".`,
        }),
      });
      return { ok: false as const, reason: 'duplicate_sku' as const };
    }
    const prevSnap = cloneSnapshot(existing);
    const nextQty = Math.max(0, Number(item.currentStock ?? item.currentStockUnits ?? 0));
    const threshold = Math.max(0, Number(item.minStockAlert ?? item.reorderThresholdUnits ?? 0));
    const cost = Math.max(0, Number(item.unitCostDzd || 0));

    // Reconcile FEFO lots cleanly when total stock or primary lot metadata changes
    let nextLots = Array.isArray(item.lots)
      ? cloneSnapshot(item.lots)
      : Array.isArray(existing.lots)
      ? cloneSnapshot(existing.lots)
      : [];
    const lotSum = nextLots.reduce((sum, l) => sum + Math.max(0, Number(l.quantity || 0)), 0);
    if (nextLots.length === 0 && (item.lotNumber || item.expiryDate || nextQty > 0)) {
      nextLots = [
        {
          lotNumber: (item.lotNumber || `LOT-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}`).trim(),
          quantity: nextQty,
          expiryDate: item.expiryDate || undefined,
          receivedAt: new Date().toISOString().slice(0, 10),
          unitCostDzd: cost,
        },
      ];
    } else if (nextLots.length > 0 && Math.abs(lotSum - nextQty) > 0.001) {
      const delta = nextQty - lotSum;
      if (nextLots.length === 1) {
        nextLots[0] = {
          ...nextLots[0],
          lotNumber: item.lotNumber?.trim() || nextLots[0].lotNumber,
          expiryDate: item.expiryDate || nextLots[0].expiryDate,
          quantity: Math.max(0, nextQty),
          unitCostDzd: cost,
        };
      } else if (delta > 0) {
        nextLots.push({
          lotNumber: item.lotNumber?.trim() || `ADJ-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}`,
          quantity: delta,
          expiryDate: item.expiryDate || nextLots[0]?.expiryDate || undefined,
          receivedAt: new Date().toISOString().slice(0, 10),
          unitCostDzd: cost,
        });
      } else {
        // Deduct adjustment FEFO (earliest expiry first) so sum(lots) matches edited total
        let toDeduct = Math.abs(delta);
        nextLots = nextLots
          .map((lot) => ({ ...lot }))
          .sort((a, b) => (a.expiryDate || '9999-12-31').localeCompare(b.expiryDate || '9999-12-31'))
          .map((lot) => {
            if (toDeduct <= 0) return lot;
            const take = Math.min(lot.quantity, toDeduct);
            toDeduct -= take;
            return { ...lot, quantity: Math.max(0, lot.quantity - take) };
          })
          .filter((lot) => lot.quantity > 0 || nextLots.length === 1);
      }
    } else if (nextLots.length === 1) {
      nextLots[0] = {
        ...nextLots[0],
        lotNumber: item.lotNumber?.trim() || nextLots[0].lotNumber,
        expiryDate: item.expiryDate || nextLots[0].expiryDate,
        unitCostDzd: cost,
      };
    }

    const updated: ClinicConsumableItem = withBranch({
      ...existing,
      ...item,
      itemCode: (item.itemCode || existing.itemCode || item.id).trim(),
      name: item.name.trim(),
      unit: (item.unit || existing.unit || 'Boîte').trim(),
      currentStock: nextQty,
      currentStockUnits: nextQty,
      minStockAlert: threshold,
      reorderThresholdUnits: threshold,
      unitCostDzd: cost,
      lots: nextLots,
      lotNumber: item.lotNumber?.trim() || nextLots[0]?.lotNumber || undefined,
      expiryDate: item.expiryDate || nextLots[0]?.expiryDate || undefined,
      version: existing.version,
    });
    const nextSnap = cloneSnapshot(updated);
    setConsumables((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));

    const opId = generateIdempotencyKey('med');
    const undoEntry = registerUndoEntry({
      opId,
      syncStatus: 'saving',
      vertical: 'medical_clinic',
      operationType: 'edit',
      businessId: medCtx.businessId,
      branchId: activeBranchId,
      entityLabel: updated.name,
      summary: pickLocalizedText(language, {
        fr: `Consommable ${updated.name} mis à jour`,
        en: `Consumable ${updated.name} updated`,
        ar: `تم تحديث المستلزم ${updated.name}`,
      }),
      undo: () => {
        const prevCopy = cloneSnapshot(prevSnap);
        setConsumables((prev) => prev.map((c) => (c.id === prevCopy.id ? prevCopy : c)));
        trackMedWrite('medical_consumables', prevCopy.id, prevCopy.name, () =>
          medicalService.upsertConsumable(prevCopy, medCtx),
          { emitPillToast: true }
        );
      },
      redo: () => {
        const nextCopy = cloneSnapshot(nextSnap);
        setConsumables((prev) => prev.map((c) => (c.id === nextCopy.id ? nextCopy : c)));
        trackMedWrite('medical_consumables', nextCopy.id, nextCopy.name, () =>
          medicalService.upsertConsumable(nextCopy, medCtx),
          { emitPillToast: true }
        );
      },
    });
    trackMedWrite('medical_consumables', updated.id, updated.name, () =>
      medicalService.upsertConsumable(updated, medCtx),
      { opId, undoEntryId: undoEntry?.id }
    );
    return { ok: true as const };
  };

  const staffPractitioners = useMemo<MedicalPractitioner[]>(() => {
    const palette = ['#0D9488', '#d4522f', '#2563EB', '#9333EA', '#D97706'];
    return (storeStaff || [])
      .filter((member) => {
        if (!member || member.status === 'terminated' || member.isActive === false) return false;
        if (member.businessId && medCtx.businessId && member.businessId !== medCtx.businessId) return false;
        const memberBranch = member.branchId || member.facilityId;
        if (memberBranch && memberBranch !== activeBranchId) return false;
        const catProps = member.categoryProperties as
          | { medicalSpecialty?: string; orderRegistrationNumber?: string }
          | undefined;
        const roleText = String(member.role || '').toLowerCase();
        const isClinicalRole =
          roleText.includes('doctor') ||
          roleText.includes('médecin') ||
          roleText.includes('medecin') ||
          roleText.includes('specialist') ||
          roleText.includes('praticien') ||
          roleText.includes('dentist') ||
          roleText.includes('dentiste') ||
          roleText.includes('surgeon') ||
          roleText.includes('chirurgien') ||
          roleText.includes('généraliste') ||
          roleText.includes('generaliste') ||
          roleText.includes('cardiolog') ||
          roleText.includes('pédiatr') ||
          roleText.includes('gynéco') ||
          roleText.includes('طبيب') ||
          roleText.includes('أخصائي');
        return (
          isClinicalRole ||
          Boolean(member.medicalSpecialty) ||
          Boolean(member.orderRegistrationNumber) ||
          Boolean(catProps?.medicalSpecialty) ||
          Boolean(catProps?.orderRegistrationNumber)
        );
      })
      .map((member, idx) => {
        const catProps = member.categoryProperties as
          | { medicalSpecialty?: string; orderRegistrationNumber?: string }
          | undefined;
        return {
          id: member.id,
          fullName: member.fullName,
          specialty:
            member.medicalSpecialty ||
            catProps?.medicalSpecialty ||
            member.technicalSpecialty ||
            String(member.role || 'Médecin'),
          department: 'Cabinet Médical',
          licenseNumber:
            member.orderRegistrationNumber || catProps?.orderRegistrationNumber || 'CNOM-EN-COURS',
          roomNumber: `Cabinet ${idx + 1}`,
          phone: member.phoneNumber || '',
          email: member.email || '',
          commissionRatePercent:
            typeof member.serviceCommissionRate === 'number' && member.serviceCommissionRate > 0
              ? member.serviceCommissionRate
              : 70,
          color: palette[idx % palette.length],
          isAvailable:
            member.status !== 'on_leave' &&
            member.status !== 'frozen' &&
            member.status !== 'vacation',
          branchId: member.branchId || member.facilityId || activeBranchId,
        };
      });
  }, [storeStaff, activeBranchId, medCtx.businessId]);

  const scopedPractitioners = useMemo(() => {
    const branchDoctors = practitioners.filter((p) => {
      const rec = p as { branchId?: string; facilityId?: string };
      return !rec.branchId && !rec.facilityId ? true : belongsToActiveBranch(p);
    });
    const mergedMap = new Map<string, MedicalPractitioner>();
    const seenNames = new Set<string>();
    staffPractitioners.forEach((doc) => {
      mergedMap.set(doc.id, doc);
      if (doc.fullName) seenNames.add(doc.fullName.trim().toLowerCase());
    });
    branchDoctors.forEach((doc) => {
      const rec = doc as { branchId?: string; facilityId?: string };
      const normName = (doc.fullName || '').trim().toLowerCase();
      if (!rec.branchId && !rec.facilityId && normName && seenNames.has(normName)) {
        return;
      }
      if (!mergedMap.has(doc.id)) {
        mergedMap.set(doc.id, doc);
      }
    });
    return Array.from(mergedMap.values());
  }, [practitioners, staffPractitioners, belongsToActiveBranch]);
  const scopedPatients = useMemo(() => patients.filter(belongsToActiveBranch), [patients, belongsToActiveBranch]);
  const scopedConsultations = useMemo(() => consultations.filter(belongsToActiveBranch), [consultations, belongsToActiveBranch]);
  const scopedAppointments = useMemo(() => appointments.filter(belongsToActiveBranch), [appointments, belongsToActiveBranch]);
  const scopedPrescriptions = useMemo(() => prescriptions.filter(belongsToActiveBranch), [prescriptions, belongsToActiveBranch]);
  const scopedLabRecords = useMemo(() => labRecords.filter(belongsToActiveBranch), [labRecords, belongsToActiveBranch]);
  const scopedCertificates = useMemo(() => certificates.filter(belongsToActiveBranch), [certificates, belongsToActiveBranch]);
  const scopedChifaClaims = useMemo(() => chifaClaims.filter(belongsToActiveBranch), [chifaClaims, belongsToActiveBranch]);
  const scopedConsumables = useMemo(() => consumables.filter(belongsToActiveBranch), [consumables, belongsToActiveBranch]);
  const scopedCashClosures = useMemo(() => cashClosures.filter(belongsToActiveBranch), [cashClosures, belongsToActiveBranch]);
  const scopedChifaBordereaux = useMemo(() => chifaBordereaux.filter(belongsToActiveBranch), [chifaBordereaux, belongsToActiveBranch]);
  const scopedDoctorPayouts = useMemo(() => doctorPayouts.filter(belongsToActiveBranch), [doctorPayouts, belongsToActiveBranch]);

  const getNextAvailableGeneralist = (): MedicalPractitioner | null => {
    const generalists = scopedPractitioners.filter(
      (p) =>
        p.specialty.toLowerCase().includes('générale') ||
        p.department.toLowerCase().includes('générale')
    );
    if (generalists.length === 0) return scopedPractitioners[0] || null;

    const counts = generalists.map((doc) => {
      const count = scopedConsultations.filter(
        (c) => c.status === 'InWaitingQueue' && c.staffId === doc.id
      ).length;
      return { doc, count };
    });

    counts.sort((a, b) => a.count - b.count);
    return counts[0].doc;
  };

  const resetToDemoData = () => {
    const snap = cloneSnapshot(latestRef.current);
    setPractitioners([]);
    setDoctorConfigs({});
    setPatients((prev) => prev.filter((p) => !belongsToActiveBranch(p)));
    setConsultations((prev) => prev.filter((c) => !belongsToActiveBranch(c)));
    setAppointments((prev) => prev.filter((a) => !belongsToActiveBranch(a)));
    setPrescriptions((prev) => prev.filter((r) => !belongsToActiveBranch(r)));
    setLabRecords((prev) => prev.filter((l) => !belongsToActiveBranch(l)));
    setCertificates((prev) => prev.filter((c) => !belongsToActiveBranch(c)));
    setChifaClaims((prev) => prev.filter((c) => !belongsToActiveBranch(c)));
    setConsumables((prev) => prev.filter((c) => !belongsToActiveBranch(c)));
    setCashClosures((prev) => prev.filter((c) => !belongsToActiveBranch(c)));
    setChifaBordereaux((prev) => prev.filter((b) => !belongsToActiveBranch(b)));
    setDoctorPayouts((prev) => prev.filter((p) => !belongsToActiveBranch(p)));
    setNgapActs([...NGAP_ACT_DEFINITIONS]);
    setIsEmergencyAlarmActive(false);

    registerUndoEntry({
      vertical: 'medical_clinic',
      operationType: 'bulk',
      businessId: medCtx.businessId,
      branchId: activeBranchId,
      summary: pickLocalizedText(language, {
        fr: 'Données cliniques réinitialisées',
        en: 'Clinic data reset',
        ar: 'تمت إعادة ضبط بيانات العيادة',
      }),
      undo: () => {
        const s = cloneSnapshot(snap);
        setPractitioners(s.practitioners);
        setDoctorConfigs(s.doctorConfigs);
        setPatients(s.patients);
        setConsultations(s.consultations);
        setAppointments(s.appointments);
        setPrescriptions(s.prescriptions);
        setLabRecords(s.labRecords);
        setCertificates(s.certificates);
        setChifaClaims(s.chifaClaims);
        setConsumables(s.consumables);
        setCashClosures(s.cashClosures);
        setChifaBordereaux(s.chifaBordereaux);
        setDoctorPayouts(s.doctorPayouts);
        setNgapActs(s.ngapActs);
        setIsEmergencyAlarmActive(s.isEmergencyAlarmActive);
      },
    });
  };

  return guardCategoryHookApi({
    category: 'medical_clinic',
    getPermissionState: () => buildPermissionStateFromAppState(getGlobalState()),
    readOnlyKeys: new Set(['setSelectedDoctorId', 'getNextAvailableGeneralist']),
    onBlocked: () => {
      const st = getGlobalState();
      const msg = getAuditorBlockedMessage(st.language);
      showToast({ type: 'error', title: msg.title, message: msg.message, category: 'medical_clinic' });
    },
    api: {
      practitioners: scopedPractitioners,
      selectedDoctorId,
      setSelectedDoctorId,
      doctorConfigs,
      saveDoctorConfig,
      patients: scopedPatients,
      addPatient,
      updatePatient,
      deletePatient,
      upsertPractitioner,
      deletePractitioner,
      consultations: scopedConsultations,
      addConsultation,
      updateConsultationStatus,
      updateConsultationNotes,
      markConsultationPaid,
      deleteConsultation,
      appointments: scopedAppointments,
      addAppointment,
      updateAppointmentStatus,
      deleteAppointment,
      prescriptions: scopedPrescriptions,
      addPrescription,
      labRecords: scopedLabRecords,
      addLabRecord,
      certificates: scopedCertificates,
      addCertificate,
      chifaClaims: scopedChifaClaims,
      addChifaClaim,
      chifaBordereaux: scopedChifaBordereaux,
      transmitChifaBordereau,
      settleChifaBordereau,
      doctorPayouts: scopedDoctorPayouts,
      issueDoctorPayout,
      ngapActs,
      upsertNgapAct,
      deleteNgapAct,
      consumables: scopedConsumables,
      addConsumable,
      updateConsumable,
      depleteConsumable,
      restockConsumable,
      depleteForAct,
      deleteConsumable,
      cashClosures: scopedCashClosures,
      dailyClosures: scopedCashClosures,
      addCashClosure,
      addDailyClosure: addCashClosure,
      updateCashClosureNotes,
      deleteCashClosure,
      updateDoctorConfig: saveDoctorConfig,
      isEmergencyAlarmActive,
      toggleEmergencyAlarm,
      getNextAvailableGeneralist,
      resetToDemoData,
    },
  });
};

export interface NgapMedicalAct {
  code: 'C' | 'CS' | 'K' | 'KE' | 'ECG';
  label: string;
  category: string;
  conventionFeeDzd: number;
  cnasReimbursementDzd: number;
  ticketModerateurDzd: number;
  linkedConsumables: string[];
}

export const NGAP_ACTS: NgapMedicalAct[] = [
  {
    code: 'C',
    label: 'Consultation Omnipraticien (Médecine Générale)',
    category: 'Consultation',
    conventionFeeDzd: 2500,
    cnasReimbursementDzd: 2000,
    ticketModerateurDzd: 500,
    linkedConsumables: ['CON_01 (Gants d\'examen stériles)'],
  },
  {
    code: 'CS',
    label: 'Consultation Médecin Spécialiste',
    category: 'Consultation Spécialisée',
    conventionFeeDzd: 3500,
    cnasReimbursementDzd: 2800,
    ticketModerateurDzd: 700,
    linkedConsumables: ['CON_01 (Gants d\'examen stériles)'],
  },
  {
    code: 'K',
    label: 'Acte Technique Ambulatoire / Petite Chirurgie',
    category: 'Chirurgie Mineure',
    conventionFeeDzd: 6000,
    cnasReimbursementDzd: 4800,
    ticketModerateurDzd: 1200,
    linkedConsumables: [
      'CON_01 (Gants stériles)',
      'CON_02 (Seringues 5ml)',
      'CON_03 (Bétadine dermique)',
    ],
  },
  {
    code: 'KE',
    label: 'Échographie & Diagnostic Ultrasonore',
    category: 'Imagerie',
    conventionFeeDzd: 5000,
    cnasReimbursementDzd: 4000,
    ticketModerateurDzd: 1000,
    linkedConsumables: ['CON_05 (Gel échographique haute viscosité)'],
  },
  {
    code: 'ECG',
    label: 'Électrocardiogramme Numérique 12 Dérivations',
    category: 'Exploration Fonctionnelle',
    conventionFeeDzd: 3000,
    cnasReimbursementDzd: 2400,
    ticketModerateurDzd: 600,
    linkedConsumables: ['CON_04 (Électrodes ECG adhésives x6)'],
  },
];
