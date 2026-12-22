import { isPhase2_5RpcQuarantined } from '../../../config/featureFlags';
import { getSupabaseClient, isSupabaseConfigured, toValidUuid } from '../client';
import { enqueueMutation } from '../offlineQueue';
import { fetchAllPages } from '../pagination';
import { buildTraceEnvelope, syncCoordinator } from '../syncCoordinator';
import { requireActorStaffId } from '../tenantContext';
import {
  unpackAgriMetaCompat,
  evaluateMilkingBatchCompliance,
  validateWorkerPointageAdvance,
} from '../../../utils/agricultureDepth';
import type {
  AgriParcel,
  AgriCropCycle,
  AgriTreatmentLog,
  AgriWorker,
  AgriDailyPointage,
  AgriDairyCow,
  AgriMilkingRecord,
  AgriWeighbridgeTicket,
  AgriCyclePhase,
  AgriColdStorageChamber,
  AgriStockItem,
  AgriStockMovement,
  AgriHerdHealthEvent,
  AgriIrrigationSchedule,
  AgriTradeBatch,
} from '../../../types/index';

type DbCropStage = 'Planned' | 'Sown' | 'Vegetative' | 'Flowering' | 'Harvesting' | 'Closed';
type DbHealthStatus = 'Healthy' | 'UnderTreatment' | 'Quarantine' | 'Sold';

function toDbCropStage(phase: AgriCyclePhase): DbCropStage {
  switch (phase) {
    case 'planned':
      return 'Planned';
    case 'sowing':
      return 'Sown';
    case 'vegetative':
      return 'Vegetative';
    case 'treatment_locked':
      return 'Flowering';
    case 'ready_harvest':
      return 'Harvesting';
    case 'closed':
      return 'Closed';
    default:
      return 'Sown';
  }
}

function fromDbCropStage(stage?: string | null): AgriCyclePhase {
  switch (stage) {
    case 'Planned':
      return 'planned';
    case 'Sown':
      return 'sowing';
    case 'Vegetative':
      return 'vegetative';
    case 'Flowering':
      return 'treatment_locked';
    case 'Harvesting':
      return 'ready_harvest';
    case 'Closed':
      return 'closed';
    default:
      return 'vegetative';
  }
}

function toDbHealthStatus(cow: AgriDairyCow): DbHealthStatus {
  if (cow.isInWithholdingLockout || cow.reproStatus === 'Quarantaine' || cow.healthStatus === 'Quarantine') {
    return cow.healthStatus === 'Quarantine' || cow.reproStatus === 'Quarantaine' ? 'Quarantine' : 'UnderTreatment';
  }
  if (cow.healthStatus === 'InTreatment' || cow.healthStatus === 'Sick') return 'UnderTreatment';
  return 'Healthy';
}

const fromCentimes = (c: any, fallback = 0): number =>
  c != null ? Math.round(Number(c)) / 100 : fallback;

const toCentimes = (dzd: number | undefined): number =>
  Math.round((Number(dzd || 0)) * 100);

async function invokeRpcOrQueue(fn: string, args: Record<string, any>): Promise<boolean> {
  if (isPhase2_5RpcQuarantined(fn)) {
    return false;
  }
  const client = getSupabaseClient();
  if (!client || !isSupabaseConfigured()) {
    try {
      enqueueMutation({
        kind: 'rpc',
        fn,
        args,
        entityType: 'AgriRpc',
        entityLabel: fn,
      });
    } catch {
      // queue capacity guarded
    }
    return false;
  }
  try {
    const { error } = await (client as any).rpc(fn, args);
    if (error) {
      if (String(error?.code || '').startsWith('22') || String(error?.code || '') === '42501') {
        throw error;
      }
      try {
        enqueueMutation({ kind: 'rpc', fn, args, entityType: 'AgriRpc', entityLabel: fn });
      } catch {
        // ignore queue limit
      }
      return false;
    }
    return true;
  } catch (err) {
    throw err;
  }
}

export const agricultureService = {
  async fetchParcels(branchId: string, updatedAfter?: string | null): Promise<AgriParcel[]> {
    const client = getSupabaseClient();
    if (!client) return [];

    try {
      const data = await fetchAllPages<any>((from, to) => {
        let query = (client as any)
          .from('agri_parcels')
          .select(
            'id, account_id, business_id, branch_id, staff_id, name, parcel_code, soil_type, irrigation_mode, surface_hectares, status, tenure_type, cadastral_section, cadastral_deed_ref, soil_ph, water_source_id, water_meter_reading_m3, anrh_annual_quota_m3, anrh_consumed_m3, current_crop, planting_date, expected_harvest_date, notes, version, created_at'
          )
          .eq('branch_id', toValidUuid(branchId))
          .is('deleted_at', null)
          .order('parcel_code', { ascending: true })
          .order('id', { ascending: true })
          .range(from, to);

        if (updatedAfter) query = query.gt('updated_at', updatedAfter);
        return query;
      });

      return data.map((row: any): AgriParcel => {
        const { plain: soilType, meta } = unpackAgriMetaCompat(row.soil_type);
        return {
          id: row.id,
          accountId: row.account_id,
          businessId: row.business_id,
          branchId: row.branch_id,
          staffId: row.staff_id || '',
          name: row.name,
          code: row.parcel_code,
          tenureType: row.tenure_type || meta.tenureType,
          cadastralSection: row.cadastral_section || meta.cadastralSection,
          cadastralDeedRef: row.cadastral_deed_ref || meta.cadastralDeedRef,
          surfaceHectares: Number(row.surface_hectares || 1),
          irrigationType: (row.irrigation_mode || meta.irrigationType || 'Drip') as AgriParcel['irrigationType'],
          soilType: soilType || 'Argilo-Limoneux',
          soilPh: row.soil_ph != null ? Number(row.soil_ph) : meta.soilPh,
          waterSourceId: row.water_source_id || meta.waterSourceId,
          waterMeterReadingM3:
            row.water_meter_reading_m3 != null && Number(row.water_meter_reading_m3) > 0
              ? Number(row.water_meter_reading_m3)
              : meta.waterMeterReadingM3,
          anrhAnnualQuotaM3:
            row.anrh_annual_quota_m3 != null && Number(row.anrh_annual_quota_m3) > 0
              ? Number(row.anrh_annual_quota_m3)
              : meta.anrhAnnualQuotaM3,
          anrhConsumedM3:
            row.anrh_consumed_m3 != null && Number(row.anrh_consumed_m3) > 0
              ? Number(row.anrh_consumed_m3)
              : meta.anrhConsumedM3,
          currentCrop: row.current_crop || meta.currentCrop,
          plantingDate: row.planting_date || meta.plantingDate,
          expectedHarvestDate: row.expected_harvest_date || meta.expectedHarvestDate,
          status: (row.status || 'Planted') as AgriParcel['status'],
          notes: row.notes || meta.notes,
          version: row.version != null ? Number(row.version) : undefined,
          createdAt: row.created_at,
        };
      });
    } catch {
      return [];
    }
  },

  async upsertParcel(parcel: AgriParcel): Promise<boolean> {
    const trace = buildTraceEnvelope({
      accountId: parcel.accountId,
      businessId: parcel.businessId,
      branchId: parcel.branchId,
      staffId: parcel.staffId,
    });
    const payload = {
      id: toValidUuid(parcel.id),
      ...trace,
      parcel_code: parcel.code || parcel.id.slice(0, 8).toUpperCase(),
      name: parcel.name,
      surface_hectares: Number(parcel.surfaceHectares || 1),
      soil_type: parcel.soilType || 'Argilo-Limoneux',
      irrigation_mode: parcel.irrigationType,
      status: parcel.status,
      tenure_type: parcel.tenureType || null,
      cadastral_section: parcel.cadastralSection || null,
      cadastral_deed_ref: parcel.cadastralDeedRef || null,
      soil_ph: parcel.soilPh ?? null,
      water_source_id: parcel.waterSourceId || null,
      water_meter_reading_m3: Number(parcel.waterMeterReadingM3 || 0),
      anrh_annual_quota_m3: Number(parcel.anrhAnnualQuotaM3 || 0),
      anrh_consumed_m3: Number(parcel.anrhConsumedM3 || 0),
      current_crop: parcel.currentCrop || null,
      planting_date: parcel.plantingDate || null,
      expected_harvest_date: parcel.expectedHarvestDate || null,
      notes: parcel.notes || null,
    };
    const res = await syncCoordinator.mutateOrQueueUpsert('agri_parcels', payload, {
      expectedVersion: parcel.version,
      entityType: 'AgriParcel',
      entityLabel: parcel.name,
      localData: payload,
    });
    return res.success;
  },

  async recordMilkingGuarded(rec: AgriMilkingRecord, dairyCows: AgriDairyCow[] = []): Promise<boolean> {
    const check = evaluateMilkingBatchCompliance({
      sessionDate: rec.sessionDate,
      sessionPeriod: rec.sessionPeriod,
      totalTankLiters: rec.totalTankLiters,
      tankTemperatureCelsius: rec.tankTemperatureCelsius,
      manualRejectedLiters: rec.rejectedWithholdingLiters,
      dairyCows,
      subsidyRateDzd: rec.onilSubsidyRateDzd,
    });
    if (!check.approved) {
      throw new Error(check.rejectionReason || 'AGRI_MILKING_COMPLIANCE_REJECTED');
    }
    return invokeRpcOrQueue('agri_record_milking_guarded', {
      p_id: toValidUuid(rec.id),
      p_account_id: toValidUuid(rec.accountId),
      p_business_id: toValidUuid(rec.businessId),
      p_branch_id: toValidUuid(rec.branchId),
      p_session_date: rec.sessionDate || new Date().toISOString().split('T')[0],
      p_session_period: rec.sessionPeriod === 'evening' ? 'Soir' : 'Matin',
      p_volume_liters: Number(rec.totalTankLiters || 0),
      p_rejected_withholding_liters: check.enforcedRejectedLiters,
      p_tank_temperature_c: Number(rec.tankTemperatureCelsius),
      p_destination_dairy: rec.destinationDairy || 'Laiterie',
      p_dairy_delivery_slip_no: rec.dairyDeliverySlipNo || null,
      p_fat_content_mg: rec.fatContentMg ?? null,
      p_density: rec.density ?? null,
      p_onil_subsidy_rate_centimes: toCentimes(rec.onilSubsidyRateDzd || 12),
      p_operator_staff_id: toValidUuid(requireActorStaffId(rec.operatorStaffId, rec.staffId)),
    });
  },

  async fetchCropCycles(branchId: string, updatedAfter?: string | null): Promise<AgriCropCycle[]> {
    const client = getSupabaseClient();
    if (!client) return [];

    try {
      const data = await fetchAllPages<any>((from, to) => {
        let query = (client as any)
          .from('agri_crop_cycles')
          .select(
            'id, account_id, business_id, branch_id, staff_id, parcel_id, crop_name, variety, sowing_date, expected_harvest_date, stage, estimated_yield_tons, campaign_year, surface_allocated_ha, seed_lot_number, seed_quantity_kg, projected_yield_qtx, actual_yield_qtx, current_phase, active_dar_lockout_until, active_pest_warning, input_cost_centimes, labor_cost_centimes, machinery_cost_centimes, irrigation_cost_centimes, notes, version, created_at, updated_at'
          )
          .eq('branch_id', toValidUuid(branchId))
          .is('deleted_at', null)
          .order('sowing_date', { ascending: false })
          .order('id', { ascending: false })
          .range(from, to);

        if (updatedAfter) query = query.gt('updated_at', updatedAfter);
        return query;
      });

      return data.map((row: any): AgriCropCycle => {
        const { plain: variety, meta } = unpackAgriMetaCompat(row.variety);
        const legacy = meta.cycle as Partial<AgriCropCycle> | undefined;
        return {
          id: row.id,
          accountId: row.account_id,
          businessId: row.business_id,
          branchId: row.branch_id,
          staffId: row.staff_id || '',
          parcelId: row.parcel_id,
          cropName: row.crop_name,
          variety: variety || legacy?.variety || '',
          campaignYear: Number(row.campaign_year || legacy?.campaignYear || new Date().getFullYear()),
          surfaceAllocatedHa: Number(row.surface_allocated_ha || legacy?.surfaceAllocatedHa || 1),
          seedLotNumber: row.seed_lot_number || legacy?.seedLotNumber,
          seedQuantityKg:
            row.seed_quantity_kg != null && Number(row.seed_quantity_kg) > 0
              ? Number(row.seed_quantity_kg)
              : legacy?.seedQuantityKg,
          sowingDate: row.sowing_date,
          projectedHarvestDate: row.expected_harvest_date || legacy?.projectedHarvestDate || row.sowing_date,
          projectedYieldQtx:
            row.projected_yield_qtx != null && Number(row.projected_yield_qtx) > 0
              ? Number(row.projected_yield_qtx)
              : legacy?.projectedYieldQtx ?? Number(row.estimated_yield_tons || 0) * 10,
          actualYieldQtx:
            row.actual_yield_qtx != null ? Number(row.actual_yield_qtx) : legacy?.actualYieldQtx,
          currentPhase: (row.current_phase || legacy?.currentPhase || fromDbCropStage(row.stage)) as AgriCyclePhase,
          activeDarLockoutUntil: row.active_dar_lockout_until || legacy?.activeDarLockoutUntil,
          activePestWarning: row.active_pest_warning || legacy?.activePestWarning,
          totalInputCostDzd:
            row.input_cost_centimes != null && Number(row.input_cost_centimes) > 0
              ? fromCentimes(row.input_cost_centimes)
              : legacy?.totalInputCostDzd ?? 0,
          totalLaborCostDzd:
            row.labor_cost_centimes != null && Number(row.labor_cost_centimes) > 0
              ? fromCentimes(row.labor_cost_centimes)
              : legacy?.totalLaborCostDzd ?? 0,
          totalMachineryCostDzd:
            row.machinery_cost_centimes != null && Number(row.machinery_cost_centimes) > 0
              ? fromCentimes(row.machinery_cost_centimes)
              : legacy?.totalMachineryCostDzd ?? 0,
          totalIrrigationCostDzd:
            row.irrigation_cost_centimes != null ? fromCentimes(row.irrigation_cost_centimes) : 0,
          notes: row.notes || undefined,
          version: row.version != null ? Number(row.version) : legacy?.version,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
        };
      });
    } catch {
      return [];
    }
  },

  async upsertCropCycle(cycle: AgriCropCycle, parcelName?: string): Promise<boolean> {
    const trace = buildTraceEnvelope({
      accountId: cycle.accountId,
      businessId: cycle.businessId,
      branchId: cycle.branchId,
      staffId: cycle.staffId,
    });
    const payload = {
      id: toValidUuid(cycle.id),
      ...trace,
      parcel_id: toValidUuid(cycle.parcelId),
      parcel_name: parcelName || cycle.parcelId,
      crop_name: cycle.cropName,
      variety: cycle.variety || '',
      sowing_date: cycle.sowingDate,
      expected_harvest_date: cycle.projectedHarvestDate || null,
      stage: toDbCropStage(cycle.currentPhase),
      estimated_yield_tons: Number(cycle.projectedYieldQtx || 0) / 10,
      campaign_year: Number(cycle.campaignYear || new Date().getFullYear()),
      surface_allocated_ha: Number(cycle.surfaceAllocatedHa || 1),
      seed_lot_number: cycle.seedLotNumber || null,
      seed_quantity_kg: Number(cycle.seedQuantityKg || 0),
      projected_yield_qtx: Number(cycle.projectedYieldQtx || 0),
      actual_yield_qtx: cycle.actualYieldQtx ?? null,
      current_phase: cycle.currentPhase,
      active_dar_lockout_until: cycle.activeDarLockoutUntil || null,
      active_pest_warning: cycle.activePestWarning || null,
      input_cost_centimes: toCentimes(cycle.totalInputCostDzd),
      labor_cost_centimes: toCentimes(cycle.totalLaborCostDzd),
      machinery_cost_centimes: toCentimes(cycle.totalMachineryCostDzd),
      irrigation_cost_centimes: toCentimes(cycle.totalIrrigationCostDzd),
      notes: cycle.notes || null,
    };
    const res = await syncCoordinator.mutateOrQueueUpsert('agri_crop_cycles', payload, {
      expectedVersion: cycle.version,
      entityType: 'AgriCropCycle',
      entityLabel: cycle.cropName,
      localData: payload,
    });
    return res.success;
  },

  async fetchTreatments(branchId: string, updatedAfter?: string | null): Promise<AgriTreatmentLog[]> {
    const client = getSupabaseClient();
    if (!client) return [];

    try {
      const data = await fetchAllPages<any>((from, to) => {
        let query = (client as any)
          .from('agri_treatments')
          .select(
            'id, account_id, business_id, branch_id, staff_id, target_type, parcel_id, crop_cycle_id, application_date, product_name, active_ingredient, dosage, dar_days, withholding_until_date, target_pest_disease, total_quantity_used, operator_name, safety_gear_confirmed, notes, notes_plain, version, created_at'
          )
          .eq('branch_id', toValidUuid(branchId))
          .is('deleted_at', null)
          .order('application_date', { ascending: false })
          .order('id', { ascending: false })
          .range(from, to);

        if (updatedAfter) query = query.gt('updated_at', updatedAfter);
        return query;
      });

      return data
        .filter((row: any) => row.target_type === 'crop')
        .map((row: any): AgriTreatmentLog => {
          const { plain, meta } = unpackAgriMetaCompat(row.notes);
          return {
            id: row.id,
            accountId: row.account_id,
            businessId: row.business_id,
            branchId: row.branch_id,
            staffId: row.staff_id || '',
            parcelId: row.parcel_id || meta.parcelId || '',
            cropCycleId: row.crop_cycle_id || meta.cropCycleId || undefined,
            treatmentDate: row.application_date,
            commercialProductName: row.product_name,
            activeIngredient: row.active_ingredient || '',
            targetPestDisease: row.target_pest_disease || meta.targetPestDisease || '',
            dosagePerHa: row.dosage || '',
            totalQuantityUsed:
              row.total_quantity_used != null ? Number(row.total_quantity_used) : meta.totalQuantityUsed,
            darDays: Number(row.dar_days || 0),
            harvestAllowedDate: row.withholding_until_date || row.application_date,
            operatorName: row.operator_name || meta.operatorName || 'Agronome',
            safetyGearConfirmed: row.safety_gear_confirmed ?? meta.safetyGearConfirmed,
            notes: row.notes_plain || plain || undefined,
            version: row.version != null ? Number(row.version) : undefined,
            createdAt: row.created_at,
          };
        });
    } catch {
      return [];
    }
  },

  async upsertTreatment(log: AgriTreatmentLog): Promise<boolean> {
    const trace = buildTraceEnvelope({
      accountId: log.accountId,
      businessId: log.businessId,
      branchId: log.branchId,
      staffId: log.staffId,
    });
    const payload = {
      id: toValidUuid(log.id),
      ...trace,
      target_type: 'crop',
      parcel_id: log.parcelId ? toValidUuid(log.parcelId) : null,
      crop_cycle_id: log.cropCycleId ? toValidUuid(log.cropCycleId) : null,
      animal_id: null,
      product_name: log.commercialProductName,
      active_ingredient: log.activeIngredient || null,
      dosage: log.dosagePerHa || null,
      application_date: log.treatmentDate || new Date().toISOString().split('T')[0],
      dar_days: Number(log.darDays || 0),
      withholding_until_date: log.harvestAllowedDate || null,
      target_pest_disease: log.targetPestDisease || null,
      total_quantity_used: log.totalQuantityUsed ?? null,
      operator_name: log.operatorName || null,
      safety_gear_confirmed: log.safetyGearConfirmed ?? true,
      notes_plain: log.notes || null,
      notes: log.notes || null,
    };
    const res = await syncCoordinator.mutateOrQueueUpsert('agri_treatments', payload, {
      expectedVersion: log.version,
      entityType: 'AgriTreatmentLog',
      entityLabel: log.commercialProductName,
      localData: payload,
    });
    return res.success;
  },

  async fetchLivestock(branchId: string, updatedAfter?: string | null): Promise<AgriDairyCow[]> {
    const client = getSupabaseClient();
    if (!client) return [];

    try {
      const data = await fetchAllPages<any>((from, to) => {
        let query = (client as any)
          .from('agri_livestock')
          .select(
            'id, account_id, business_id, branch_id, staff_id, ear_tag, species, breed, birth_date, gender, health_status, antibiotic_withholding_until, name_or_number, repro_status, lactation_number, daily_avg_liters, is_in_withholding_lockout, withholding_reason, mother_tag, sire_code, notes, version, created_at'
          )
          .eq('branch_id', toValidUuid(branchId))
          .is('deleted_at', null)
          .order('ear_tag', { ascending: true })
          .order('id', { ascending: true })
          .range(from, to);

        if (updatedAfter) query = query.gt('updated_at', updatedAfter);
        return query;
      });

      return data.map((row: any): AgriDairyCow => {
        const { plain: breed, meta } = unpackAgriMetaCompat(row.breed);
        const legacy = meta.cow as Partial<AgriDairyCow> | undefined;
        return {
          id: row.id,
          accountId: row.account_id,
          businessId: row.business_id,
          branchId: row.branch_id,
          staffId: row.staff_id || '',
          earTagNumber: row.ear_tag,
          nameOrNumber: row.name_or_number || legacy?.nameOrNumber || row.ear_tag,
          breed: breed || legacy?.breed || 'Holstein',
          birthDate: row.birth_date || legacy?.birthDate || '2022-01-01',
          reproStatus: (row.repro_status || legacy?.reproStatus || 'Lactation') as AgriDairyCow['reproStatus'],
          lactationNumber: Number(row.lactation_number || legacy?.lactationNumber || 1),
          dailyAvgLiters: Number(row.daily_avg_liters ?? legacy?.dailyAvgLiters ?? 20),
          isInWithholdingLockout:
            row.is_in_withholding_lockout ??
            legacy?.isInWithholdingLockout ??
            (row.health_status === 'UnderTreatment' || row.health_status === 'Quarantine'),
          withholdingLockoutUntil: row.antibiotic_withholding_until || legacy?.withholdingLockoutUntil,
          withholdingReason: row.withholding_reason || legacy?.withholdingReason,
          motherTag: row.mother_tag || legacy?.motherTag,
          sireCode: row.sire_code || legacy?.sireCode,
          notes: row.notes || legacy?.notes,
          species: (row.species === 'Ovine' || row.species === 'Caprine' || row.species === 'Other'
            ? row.species
            : 'Bovine') as AgriDairyCow['species'],
          gender: (row.gender === 'Male' ? 'Male' : 'Female') as AgriDairyCow['gender'],
          healthStatus:
            row.health_status === 'Quarantine'
              ? 'Quarantine'
              : row.health_status === 'UnderTreatment'
              ? 'InTreatment'
              : 'Healthy',
          version: row.version != null ? Number(row.version) : legacy?.version,
          createdAt: row.created_at,
        };
      });
    } catch {
      return [];
    }
  },

  async upsertLivestock(cow: AgriDairyCow): Promise<boolean> {
    const trace = buildTraceEnvelope({
      accountId: cow.accountId,
      businessId: cow.businessId,
      branchId: cow.branchId,
      staffId: cow.staffId,
    });
    const payload = {
      id: toValidUuid(cow.id),
      ...trace,
      ear_tag: cow.earTagNumber,
      species: cow.species || 'Bovine',
      breed: cow.breed || 'Holstein',
      birth_date: cow.birthDate || null,
      gender: cow.gender || 'Female',
      health_status: toDbHealthStatus(cow),
      antibiotic_withholding_until: cow.withholdingLockoutUntil || null,
      name_or_number: cow.nameOrNumber || cow.earTagNumber,
      repro_status: cow.reproStatus || 'Lactation',
      lactation_number: Number(cow.lactationNumber || 1),
      daily_avg_liters: Number(cow.dailyAvgLiters ?? cow.dailyProductionLiters ?? 0),
      is_in_withholding_lockout: Boolean(cow.isInWithholdingLockout),
      withholding_reason: cow.withholdingReason || null,
      mother_tag: cow.motherTag || null,
      sire_code: cow.sireCode || null,
      notes: cow.notes || null,
    };
    const res = await syncCoordinator.mutateOrQueueUpsert('agri_livestock', payload, {
      expectedVersion: cow.version,
      entityType: 'AgriDairyCow',
      entityLabel: cow.earTagNumber,
      localData: payload,
    });
    return res.success;
  },

  async fetchMilkingLogs(branchId: string, updatedAfter?: string | null): Promise<AgriMilkingRecord[]> {
    const client = getSupabaseClient();
    if (!client) return [];

    try {
      const data = await fetchAllPages<any>((from, to) => {
        let query = (client as any)
          .from('agri_milking_logs')
          .select(
            'id, account_id, business_id, branch_id, staff_id, lot_label, milking_date, session_period, volume_liters, fat_rate_percent, is_discarded, is_tank_approved, onil_bordereau_ref, rejected_withholding_liters, conforming_liters, tank_temperature_c, destination_dairy, dairy_delivery_slip_no, fat_content_mg, density, onil_subsidy_rate_centimes, onil_total_subsidy_centimes, tank_rejection_reason, version, created_at'
          )
          .eq('branch_id', toValidUuid(branchId))
          .is('deleted_at', null)
          .order('milking_date', { ascending: false })
          .order('id', { ascending: false })
          .range(from, to);

        if (updatedAfter) query = query.gt('updated_at', updatedAfter);
        return query;
      });

      return data.map((row: any): AgriMilkingRecord => {
        const { plain, meta } = unpackAgriMetaCompat(row.lot_label);
        const legacy = meta.record as Partial<AgriMilkingRecord> | undefined;
        const rate = row.onil_subsidy_rate_centimes != null ? fromCentimes(row.onil_subsidy_rate_centimes, 12) : legacy?.onilSubsidyRateDzd ?? 12;
        const conforming =
          row.conforming_liters != null
            ? Number(row.conforming_liters)
            : legacy?.conformingLiters ?? (row.is_tank_approved ? Number(row.volume_liters || 0) : 0);

        return {
          id: row.id,
          accountId: row.account_id,
          businessId: row.business_id,
          branchId: row.branch_id,
          staffId: row.staff_id || '',
          sessionDate: row.milking_date,
          sessionPeriod: row.session_period === 'Soir' ? 'evening' : 'morning',
          totalTankLiters: Number(row.volume_liters || legacy?.totalTankLiters || 0),
          rejectedWithholdingLiters:
            row.rejected_withholding_liters != null
              ? Number(row.rejected_withholding_liters)
              : legacy?.rejectedWithholdingLiters ?? (row.is_discarded ? Number(row.volume_liters || 0) : 0),
          conformingLiters: conforming,
          tankTemperatureCelsius:
            row.tank_temperature_c != null
              ? Number(row.tank_temperature_c)
              : legacy?.tankTemperatureCelsius ?? 4.0,
          destinationDairy: row.destination_dairy || plain || legacy?.destinationDairy || 'Laiterie',
          dairyDeliverySlipNo: row.dairy_delivery_slip_no || row.onil_bordereau_ref || legacy?.dairyDeliverySlipNo,
          fatContentMg:
            row.fat_content_mg != null
              ? Number(row.fat_content_mg)
              : row.fat_rate_percent != null
              ? Number(row.fat_rate_percent)
              : legacy?.fatContentMg,
          density: row.density != null ? Number(row.density) : legacy?.density,
          onilSubsidyRateDzd: rate,
          onilTotalSubsidyDzd:
            row.onil_total_subsidy_centimes != null
              ? fromCentimes(row.onil_total_subsidy_centimes)
              : legacy?.onilTotalSubsidyDzd ?? Math.round(conforming * rate),
          operatorStaffId: row.staff_id || '',
          isTankApproved: Boolean(row.is_tank_approved),
          isDiscarded: Boolean(row.is_discarded),
          tankRejectionReason: row.tank_rejection_reason || undefined,
          version: row.version != null ? Number(row.version) : legacy?.version,
          createdAt: row.created_at,
        };
      });
    } catch {
      return [];
    }
  },

  async upsertMilkingLog(rec: AgriMilkingRecord, dairyCows: AgriDairyCow[] = []): Promise<boolean> {
    const check = evaluateMilkingBatchCompliance({
      sessionDate: rec.sessionDate,
      sessionPeriod: rec.sessionPeriod,
      totalTankLiters: rec.totalTankLiters,
      tankTemperatureCelsius: rec.tankTemperatureCelsius,
      manualRejectedLiters: rec.rejectedWithholdingLiters,
      dairyCows,
      subsidyRateDzd: rec.onilSubsidyRateDzd,
    });
    if (!check.approved) {
      throw new Error(check.rejectionReason || 'AGRI_MILKING_COMPLIANCE_REJECTED');
    }

    const trace = buildTraceEnvelope({
      accountId: rec.accountId,
      businessId: rec.businessId,
      branchId: rec.branchId,
      staffId: rec.staffId,
    });
    const payload = {
      id: toValidUuid(rec.id),
      ...trace,
      animal_id: null,
      lot_label: rec.destinationDairy || 'Laiterie',
      milking_date: rec.sessionDate || new Date().toISOString().split('T')[0],
      session_period: rec.sessionPeriod === 'evening' ? 'Soir' : 'Matin',
      volume_liters: Number(rec.totalTankLiters || 0),
      fat_rate_percent: rec.fatContentMg ? Number(rec.fatContentMg) : null,
      is_tank_approved: check.conformingLiters > 0,
      is_discarded: false,
      onil_bordereau_ref: rec.dairyDeliverySlipNo || null,
      rejected_withholding_liters: check.enforcedRejectedLiters,
      conforming_liters: check.conformingLiters,
      tank_temperature_c: Number(rec.tankTemperatureCelsius),
      destination_dairy: rec.destinationDairy,
      dairy_delivery_slip_no: rec.dairyDeliverySlipNo || null,
      fat_content_mg: rec.fatContentMg ?? null,
      density: rec.density ?? null,
      onil_subsidy_rate_centimes: toCentimes(rec.onilSubsidyRateDzd || 12),
      onil_total_subsidy_centimes: toCentimes(check.onilSubsidyDzd),
      operator_staff_id: toValidUuid(requireActorStaffId(rec.operatorStaffId, rec.staffId)),
    };
    const res = await syncCoordinator.mutateOrQueueUpsert('agri_milking_logs', payload, {
      expectedVersion: rec.version,
      entityType: 'AgriMilkingRecord',
      entityLabel: `${rec.sessionDate} (${rec.sessionPeriod})`,
      localData: payload,
    });
    return res.success;
  },

  async fetchHarvestTickets(branchId: string, updatedAfter?: string | null): Promise<AgriWeighbridgeTicket[]> {
    const client = getSupabaseClient();
    if (!client) return [];

    try {
      const data = await fetchAllPages<any>((from, to) => {
        let query = (client as any)
          .from('agri_harvests')
          .select(
            'id, account_id, business_id, branch_id, staff_id, crm_party_id, parcel_id, crop_name, harvest_date, gross_weight_kg, net_weight_kg, grade, weighbridge_ticket_number, ticket_code, buyer_name, truck_plate, driver_name, crate_count, crate_unit_tare_kg, truck_tare_kg, total_crate_tare_kg, unit_price_centimes, subtotal_produce_centimes, mandataire_fee_percent, net_farm_payout_centimes, crop_variety, payment_method, timbre_fiscal_centimes, total_amount_centimes, paid_amount_centimes, remaining_due_centimes, destination_wholesale_market, destination_storage, version, created_at'
          )
          .eq('branch_id', toValidUuid(branchId))
          .is('deleted_at', null)
          .order('harvest_date', { ascending: false })
          .order('id', { ascending: false })
          .range(from, to);

        if (updatedAfter) query = query.gt('updated_at', updatedAfter);
        return query;
      });

      return data.map((row: any): AgriWeighbridgeTicket => {
        const { plain, meta } = unpackAgriMetaCompat(row.weighbridge_ticket_number);
        const legacy = meta.ticket as Partial<AgriWeighbridgeTicket> | undefined;
        const crateCount = Number(row.crate_count || legacy?.crateCount || 0);
        const crateUnitTare = Number(row.crate_unit_tare_kg || legacy?.crateUnitTareKg || 1.8);
        const totalCrateTare = Number(row.total_crate_tare_kg || legacy?.totalCrateTareKg || Math.round(crateCount * crateUnitTare));
        const netKg = Number(row.net_weight_kg || legacy?.netWeightKg || 0);

        return {
          id: row.id,
          accountId: row.account_id,
          businessId: row.business_id,
          branchId: row.branch_id,
          staffId: row.staff_id || '',
          crmPartyId: row.crm_party_id || legacy?.crmPartyId || undefined,
          ticketNumber: row.ticket_code || plain || legacy?.ticketNumber || `PB-${row.id.slice(0, 6)}`,
          ticketCode: row.ticket_code || plain || legacy?.ticketCode,
          buyerName: row.buyer_name || legacy?.buyerName || '',
          truckPlate: row.truck_plate || legacy?.truckPlate || '',
          vehiclePlate: row.truck_plate || legacy?.vehiclePlate,
          driverName: row.driver_name || legacy?.driverName,
          parcelId: row.parcel_id || legacy?.parcelId,
          cropDesignation: row.crop_name || legacy?.cropDesignation || '',
          grossWeightKg: Number(row.gross_weight_kg || legacy?.grossWeightKg || 0),
          truckTareKg: Number(row.truck_tare_kg || legacy?.truckTareKg || 0),
          tareWeightKg: Number(row.truck_tare_kg || legacy?.tareWeightKg || 0),
          crateCount,
          cratesCount: crateCount,
          crateUnitTareKg: crateUnitTare,
          totalCrateTareKg: totalCrateTare,
          netWeightKg: netKg,
          netWeightQuintaux: Math.round((netKg / 100) * 100) / 100,
          unitPriceDzdPerKg:
            row.unit_price_centimes != null && Number(row.unit_price_centimes) > 0
              ? fromCentimes(row.unit_price_centimes)
              : legacy?.unitPriceDzdPerKg ?? 0,
          subtotalProduceDzd:
            row.subtotal_produce_centimes != null && Number(row.subtotal_produce_centimes) > 0
              ? fromCentimes(row.subtotal_produce_centimes)
              : legacy?.subtotalProduceDzd ?? 0,
          mandataireFeePercent:
            row.mandataire_fee_percent != null
              ? Number(row.mandataire_fee_percent)
              : legacy?.mandataireFeePercent ?? 6,
          netFarmPayoutDzd:
            row.net_farm_payout_centimes != null && Number(row.net_farm_payout_centimes) > 0
              ? fromCentimes(row.net_farm_payout_centimes)
              : legacy?.netFarmPayoutDzd,
          cropVariety: row.crop_variety || legacy?.cropVariety,
          qualityGrade: row.grade || legacy?.qualityGrade || 'Extra',
          paymentMethod: (row.payment_method || legacy?.paymentMethod || 'cash') as AgriWeighbridgeTicket['paymentMethod'],
          timbreFiscalDzd:
            row.timbre_fiscal_centimes != null
              ? fromCentimes(row.timbre_fiscal_centimes)
              : legacy?.timbreFiscalDzd ?? 0,
          totalAmountDzd:
            row.total_amount_centimes != null && Number(row.total_amount_centimes) > 0
              ? fromCentimes(row.total_amount_centimes)
              : legacy?.totalAmountDzd ?? 0,
          paidAmountDzd:
            row.paid_amount_centimes != null
              ? fromCentimes(row.paid_amount_centimes)
              : legacy?.paidAmountDzd ?? 0,
          remainingDueDzd:
            row.remaining_due_centimes != null
              ? fromCentimes(row.remaining_due_centimes)
              : legacy?.remainingDueDzd ?? 0,
          destinationWholesaleMarket:
            row.destination_wholesale_market || legacy?.destinationWholesaleMarket || '',
          destinationStorage: row.destination_storage || legacy?.destinationStorage,
          date: row.harvest_date || legacy?.date || '',
          harvestDate: row.harvest_date || legacy?.harvestDate,
          version: row.version != null ? Number(row.version) : legacy?.version,
          createdAt: row.created_at,
        };
      });
    } catch {
      return [];
    }
  },

  async upsertHarvestTicket(ticket: AgriWeighbridgeTicket, fallbackParcelId: string): Promise<boolean> {
    const trace = buildTraceEnvelope({
      accountId: ticket.accountId,
      businessId: ticket.businessId,
      branchId: ticket.branchId,
      staffId: ticket.staffId,
    });
    const crateCount = Number(ticket.crateCount ?? ticket.cratesCount ?? 0);
    const crateUnitTare = Number(ticket.crateUnitTareKg || 1.8);
    const truckTare = Number(ticket.truckTareKg ?? ticket.tareWeightKg ?? 0);
    const totalCrateTare = Number(ticket.totalCrateTareKg ?? Math.round(crateCount * crateUnitTare));

    const payload = {
      id: toValidUuid(ticket.id),
      ...trace,
      crm_party_id: ticket.crmPartyId ? toValidUuid(ticket.crmPartyId) : null,
      parcel_id: toValidUuid(ticket.parcelId || fallbackParcelId),
      crop_cycle_id: null,
      crop_name: ticket.cropDesignation,
      harvest_date: ticket.date || ticket.harvestDate || new Date().toISOString().split('T')[0],
      gross_weight_kg: Number(ticket.grossWeightKg || 0),
      net_weight_kg: Number(ticket.netWeightKg || 0),
      grade: ticket.qualityGrade || 'Extra',
      weighbridge_ticket_number: ticket.ticketNumber || ticket.ticketCode || 'PB',
      ticket_code: ticket.ticketNumber || ticket.ticketCode || 'PB',
      buyer_name: ticket.buyerName || '',
      truck_plate: ticket.truckPlate || ticket.vehiclePlate || '',
      driver_name: ticket.driverName || null,
      crate_count: crateCount,
      crate_unit_tare_kg: crateUnitTare,
      truck_tare_kg: truckTare,
      total_crate_tare_kg: totalCrateTare,
      unit_price_centimes: toCentimes(ticket.unitPriceDzdPerKg),
      subtotal_produce_centimes: toCentimes(ticket.subtotalProduceDzd),
      mandataire_fee_percent: Number(ticket.mandataireFeePercent ?? 6),
      net_farm_payout_centimes: toCentimes(ticket.netFarmPayoutDzd ?? ticket.subtotalProduceDzd),
      crop_variety: ticket.cropVariety || null,
      payment_method: ticket.paymentMethod || 'cash',
      timbre_fiscal_centimes: toCentimes(ticket.timbreFiscalDzd),
      total_amount_centimes: toCentimes(ticket.totalAmountDzd),
      paid_amount_centimes: toCentimes(ticket.paidAmountDzd),
      remaining_due_centimes: toCentimes(ticket.remainingDueDzd),
      destination_wholesale_market: ticket.destinationWholesaleMarket || null,
      destination_storage: ticket.destinationStorage || null,
    };
    const res = await syncCoordinator.mutateOrQueueUpsert('agri_harvests', payload, {
      expectedVersion: ticket.version,
      entityType: 'AgriWeighbridgeTicket',
      entityLabel: ticket.ticketNumber || ticket.cropDesignation,
      localData: payload,
    });
    return res.success;
  },

  async fetchWorkers(branchId: string, updatedAfter?: string | null): Promise<AgriWorker[]> {
    const client = getSupabaseClient();
    if (!client) return [];

    try {
      const data = await fetchAllPages<any>((from, to) => {
        let query = (client as any)
          .from('agri_staff')
          .select(
            'id, account_id, business_id, branch_id, staff_id, full_name, role, is_active, nin_or_id_card, worker_type, default_daily_rate_centimes, default_piece_rate_centimes, version, created_at'
          )
          .eq('branch_id', toValidUuid(branchId))
          .is('deleted_at', null)
          .order('full_name', { ascending: true })
          .order('id', { ascending: true })
          .range(from, to);

        if (updatedAfter) query = query.gt('updated_at', updatedAfter);
        return query;
      });

      return data.map((row: any): AgriWorker => {
        const { plain, meta } = unpackAgriMetaCompat(row.role);
        const legacy = meta.worker as Partial<AgriWorker> | undefined;
        return {
          id: row.id,
          accountId: row.account_id,
          businessId: row.business_id,
          branchId: row.branch_id,
          staffId: row.staff_id || '',
          fullName: row.full_name || legacy?.fullName || '',
          ninOrIdCard: row.nin_or_id_card || legacy?.ninOrIdCard,
          workerType: (row.worker_type || plain || legacy?.workerType || 'seasonal_piecework') as AgriWorker['workerType'],
          defaultDailyRateDzd:
            row.default_daily_rate_centimes != null && Number(row.default_daily_rate_centimes) > 0
              ? fromCentimes(row.default_daily_rate_centimes)
              : legacy?.defaultDailyRateDzd ?? 2000,
          defaultPieceRateDzd:
            row.default_piece_rate_centimes != null && Number(row.default_piece_rate_centimes) > 0
              ? fromCentimes(row.default_piece_rate_centimes)
              : legacy?.defaultPieceRateDzd ?? 40,
          active: row.is_active ?? legacy?.active ?? true,
          version: row.version != null ? Number(row.version) : legacy?.version,
          createdAt: row.created_at,
        };
      });
    } catch {
      return [];
    }
  },

  async upsertWorker(worker: AgriWorker): Promise<boolean> {
    const trace = buildTraceEnvelope({
      accountId: worker.accountId,
      businessId: worker.businessId,
      branchId: worker.branchId,
      staffId: worker.staffId,
    });
    const payload = {
      id: toValidUuid(worker.id),
      ...trace,
      full_name: worker.fullName,
      role: worker.workerType || 'seasonal_piecework',
      is_active: worker.active,
      nin_or_id_card: worker.ninOrIdCard || null,
      worker_type: worker.workerType || 'seasonal_piecework',
      default_daily_rate_centimes: toCentimes(worker.defaultDailyRateDzd),
      default_piece_rate_centimes: toCentimes(worker.defaultPieceRateDzd),
    };
    const res = await syncCoordinator.mutateOrQueueUpsert('agri_staff', payload, {
      expectedVersion: worker.version,
      entityType: 'AgriWorker',
      entityLabel: worker.fullName,
      localData: payload,
    });
    return res.success;
  },

  async fetchPointages(branchId: string, updatedAfter?: string | null): Promise<AgriDailyPointage[]> {
    const client = getSupabaseClient();
    if (!client) return [];

    try {
      const data = await fetchAllPages<any>((from, to) => {
        let query = (client as any)
          .from('agri_sales')
          .select(
            'id, account_id, business_id, branch_id, staff_id, crm_party_id, sale_number, buyer_name, product_description, quantity, total_amount_dzd, payment_status, sale_date, record_kind, worker_id, worker_name, parcel_id, parcel_name, crates_collected, calculated_wage_centimes, cash_advance_paid_centimes, net_due_centimes, is_paid, paid_at, supervisor_staff_id, version, created_at'
          )
          .eq('branch_id', toValidUuid(branchId))
          .is('deleted_at', null)
          .ilike('sale_number', 'PTG-%')
          .order('sale_date', { ascending: false })
          .order('id', { ascending: false })
          .range(from, to);

        if (updatedAfter) query = query.gt('updated_at', updatedAfter);
        return query;
      });

      return data.map((row: any): AgriDailyPointage => {
        const { plain, meta } = unpackAgriMetaCompat(row.buyer_name);
        const legacy = meta.pointage as Partial<AgriDailyPointage> | undefined;
        return {
          id: row.id,
          accountId: row.account_id,
          businessId: row.business_id,
          branchId: row.branch_id,
          staffId: row.staff_id || '',
          workerId: row.worker_id || legacy?.workerId || '',
          workerName: row.worker_name || plain || legacy?.workerName || '',
          parcelId: row.parcel_id || legacy?.parcelId || '',
          parcelName: row.parcel_name || row.product_description || legacy?.parcelName,
          date: row.sale_date || legacy?.date || '',
          cratesCollected: Number(row.crates_collected || row.quantity || legacy?.cratesCollected || 0),
          calculatedWageDzd:
            row.calculated_wage_centimes != null && Number(row.calculated_wage_centimes) > 0
              ? fromCentimes(row.calculated_wage_centimes)
              : legacy?.calculatedWageDzd ?? Number(row.total_amount_dzd || 0),
          cashAdvancePaidDzd:
            row.cash_advance_paid_centimes != null
              ? fromCentimes(row.cash_advance_paid_centimes)
              : legacy?.cashAdvancePaidDzd ?? 0,
          netDueDzd:
            row.net_due_centimes != null
              ? fromCentimes(row.net_due_centimes)
              : legacy?.netDueDzd ?? Number(row.total_amount_dzd || 0),
          isPaid: row.is_paid ?? legacy?.isPaid ?? row.payment_status === 'Paid',
          paidAt: row.paid_at || legacy?.paidAt,
          supervisorStaffId: row.supervisor_staff_id || row.staff_id || legacy?.supervisorStaffId || '',
          version: row.version != null ? Number(row.version) : legacy?.version,
          createdAt: row.created_at,
        };
      });
    } catch {
      return [];
    }
  },

  async upsertPointage(p: AgriDailyPointage, ratePerCrateDzd?: number): Promise<boolean> {
    if (ratePerCrateDzd !== undefined) {
      const check = validateWorkerPointageAdvance({
        cratesCollected: p.cratesCollected,
        ratePerCrateDzd,
        cashAdvancePaidDzd: p.cashAdvancePaidDzd,
      });
      if (!check.valid) throw new Error(check.code || 'AGRI_ADVANCE_EXCEEDS_EARNINGS');
    } else if (p.cashAdvancePaidDzd > p.calculatedWageDzd) {
      throw new Error('ADVANCE_EXCEEDS_EARNINGS');
    }

    const trace = buildTraceEnvelope({
      accountId: p.accountId,
      businessId: p.businessId,
      branchId: p.branchId,
      staffId: p.staffId,
    });
    const payload = {
      id: toValidUuid(`ptg_${p.id}`),
      ...trace,
      record_kind: 'pointage',
      sale_number: `PTG-${p.id.slice(0, 12)}`,
      buyer_name: p.workerName || 'Ouvrier',
      product_description: p.parcelName || p.parcelId,
      quantity: Number(p.cratesCollected || 0),
      unit: 'caisse',
      unit_price_dzd: 0,
      total_amount_dzd: Number(p.netDueDzd || 0),
      payment_status: p.isPaid ? 'Paid' : 'Unpaid',
      sale_date: p.date || new Date().toISOString().split('T')[0],
      worker_id: p.workerId ? toValidUuid(p.workerId) : null,
      worker_name: p.workerName,
      parcel_id: p.parcelId ? toValidUuid(p.parcelId) : null,
      parcel_name: p.parcelName || null,
      crates_collected: Number(p.cratesCollected || 0),
      calculated_wage_centimes: toCentimes(p.calculatedWageDzd),
      cash_advance_paid_centimes: toCentimes(p.cashAdvancePaidDzd),
      net_due_centimes: toCentimes(p.netDueDzd),
      is_paid: Boolean(p.isPaid),
      paid_at: p.paidAt || null,
      supervisor_staff_id: p.supervisorStaffId ? toValidUuid(p.supervisorStaffId) : null,
    };
    const res = await syncCoordinator.mutateOrQueueUpsert('agri_sales', payload, {
      expectedVersion: p.version,
      entityType: 'AgriDailyPointage',
      entityLabel: `${p.workerName} (${p.date})`,
      localData: payload,
    });
    return res.success;
  },

  // --------------------------------------------------------------------------
  // Step 16 Depth Entities: Cold Storage, Inputs Stock & Movements, Herd Health,
  // Irrigation Schedules & Multi-Trade Batches
  // --------------------------------------------------------------------------

  async fetchColdStorage(branchId: string, updatedAfter?: string | null): Promise<AgriColdStorageChamber[]> {
    const client = getSupabaseClient();
    if (!client) return [];
    try {
      const data = await fetchAllPages<any>((from, to) => {
        let query = (client as any)
          .from('agri_cold_storage')
          .select(
            'id, account_id, business_id, branch_id, staff_id, chamber_code, name, target_temp_c, current_temp_c, humidity_percent, capacity_tons, occupied_tons, stored_product, lot_code, alert_status, notes, version, created_at'
          )
          .eq('branch_id', toValidUuid(branchId))
          .is('deleted_at', null)
          .order('chamber_code', { ascending: true })
          .range(from, to);
        if (updatedAfter) query = query.gt('updated_at', updatedAfter);
        return query;
      });
      return data.map((r: any): AgriColdStorageChamber => ({
        id: r.id,
        accountId: r.account_id,
        businessId: r.business_id,
        branchId: r.branch_id,
        staffId: r.staff_id || undefined,
        chamberCode: r.chamber_code,
        name: r.name,
        targetTempC: Number(r.target_temp_c ?? 4),
        currentTempC: Number(r.current_temp_c ?? 4),
        humidityPercent: Number(r.humidity_percent ?? 85),
        capacityTons: Number(r.capacity_tons ?? 50),
        occupiedTons: Number(r.occupied_tons ?? 0),
        storedProduct: r.stored_product || undefined,
        lotCode: r.lot_code || undefined,
        alertStatus: (r.alert_status || 'optimal') as AgriColdStorageChamber['alertStatus'],
        notes: r.notes || undefined,
        version: r.version != null ? Number(r.version) : undefined,
        createdAt: r.created_at,
      }));
    } catch {
      return [];
    }
  },

  async upsertColdStorage(c: AgriColdStorageChamber): Promise<boolean> {
    const trace = buildTraceEnvelope({
      accountId: c.accountId,
      businessId: c.businessId,
      branchId: c.branchId,
      staffId: c.staffId,
    });
    const payload = {
      id: toValidUuid(c.id),
      ...trace,
      chamber_code: c.chamberCode,
      name: c.name,
      target_temp_c: Number(c.targetTempC),
      current_temp_c: Number(c.currentTempC),
      humidity_percent: Number(c.humidityPercent),
      capacity_tons: Number(c.capacityTons),
      occupied_tons: Number(c.occupiedTons),
      stored_product: c.storedProduct || null,
      lot_code: c.lotCode || null,
      alert_status: c.alertStatus || 'optimal',
      notes: c.notes || null,
    };
    const res = await syncCoordinator.mutateOrQueueUpsert('agri_cold_storage', payload, {
      expectedVersion: c.version,
      entityType: 'AgriColdStorageChamber',
      entityLabel: c.name,
      localData: payload,
    });
    return res.success;
  },

  async fetchStockItems(branchId: string, updatedAfter?: string | null): Promise<AgriStockItem[]> {
    const client = getSupabaseClient();
    if (!client) return [];
    try {
      const data = await fetchAllPages<any>((from, to) => {
        let query = (client as any)
          .from('agri_stock_items')
          .select(
            'id, account_id, business_id, branch_id, staff_id, sku, name, category, unit, stock_quantity, min_threshold, unit_cost_dzd, unit_cost_centimes, supplier_name, lot_number, expiry_date, notes, version, created_at'
          )
          .eq('branch_id', toValidUuid(branchId))
          .is('deleted_at', null)
          .order('name', { ascending: true })
          .range(from, to);
        if (updatedAfter) query = query.gt('updated_at', updatedAfter);
        return query;
      });
      return data.map((r: any): AgriStockItem => ({
        id: r.id,
        accountId: r.account_id,
        businessId: r.business_id,
        branchId: r.branch_id,
        staffId: r.staff_id || undefined,
        sku: r.sku || undefined,
        name: r.name,
        category: r.category || 'Engrais',
        unit: r.unit || 'kg',
        stockQuantity: Number(r.stock_quantity || 0),
        minThreshold: Number(r.min_threshold || 0),
        unitCostDzd:
          r.unit_cost_centimes != null && Number(r.unit_cost_centimes) > 0
            ? fromCentimes(r.unit_cost_centimes)
            : Number(r.unit_cost_dzd || 0),
        supplierName: r.supplier_name || undefined,
        lotNumber: r.lot_number || undefined,
        expiryDate: r.expiry_date || undefined,
        notes: r.notes || undefined,
        version: r.version != null ? Number(r.version) : undefined,
        createdAt: r.created_at,
      }));
    } catch {
      return [];
    }
  },

  async upsertStockItem(item: AgriStockItem): Promise<boolean> {
    const trace = buildTraceEnvelope({
      accountId: item.accountId,
      businessId: item.businessId,
      branchId: item.branchId,
      staffId: item.staffId,
    });
    const payload = {
      id: toValidUuid(item.id),
      ...trace,
      sku: item.sku || null,
      name: item.name,
      category: item.category,
      unit: item.unit,
      stock_quantity: Number(item.stockQuantity || 0),
      min_threshold: Number(item.minThreshold || 0),
      unit_cost_dzd: Number(item.unitCostDzd || 0),
      unit_cost_centimes: toCentimes(item.unitCostDzd),
      supplier_name: item.supplierName || null,
      lot_number: item.lotNumber || null,
      expiry_date: item.expiryDate || null,
      notes: item.notes || null,
    };
    const res = await syncCoordinator.mutateOrQueueUpsert('agri_stock_items', payload, {
      expectedVersion: item.version,
      entityType: 'AgriStockItem',
      entityLabel: item.name,
      localData: payload,
    });
    return res.success;
  },

  async fetchStockMovements(branchId: string, updatedAfter?: string | null): Promise<AgriStockMovement[]> {
    const client = getSupabaseClient();
    if (!client) return [];
    try {
      const data = await fetchAllPages<any>((from, to) => {
        let query = (client as any)
          .from('agri_stock_movements')
          .select(
            'id, account_id, business_id, branch_id, staff_id, stock_item_id, item_name, movement_type, quantity, unit_cost_centimes, total_cost_centimes, parcel_id, crop_cycle_id, reference_code, movement_date, notes, version, created_at'
          )
          .eq('branch_id', toValidUuid(branchId))
          .is('deleted_at', null)
          .order('movement_date', { ascending: false })
          .range(from, to);
        if (updatedAfter) query = query.gt('updated_at', updatedAfter);
        return query;
      });
      return data.map((r: any): AgriStockMovement => ({
        id: r.id,
        accountId: r.account_id,
        businessId: r.business_id,
        branchId: r.branch_id,
        staffId: r.staff_id || undefined,
        stockItemId: r.stock_item_id,
        itemName: r.item_name,
        movementType: r.movement_type || 'out',
        quantity: Number(r.quantity || 0),
        unitCostDzd: fromCentimes(r.unit_cost_centimes),
        totalCostDzd: fromCentimes(r.total_cost_centimes),
        parcelId: r.parcel_id || undefined,
        cropCycleId: r.crop_cycle_id || undefined,
        referenceCode: r.reference_code || undefined,
        movementDate: r.movement_date,
        notes: r.notes || undefined,
        version: r.version != null ? Number(r.version) : undefined,
        createdAt: r.created_at,
      }));
    } catch {
      return [];
    }
  },

  async upsertStockMovement(m: AgriStockMovement): Promise<boolean> {
    const trace = buildTraceEnvelope({
      accountId: m.accountId,
      businessId: m.businessId,
      branchId: m.branchId,
      staffId: m.staffId,
    });
    const payload = {
      id: toValidUuid(m.id),
      ...trace,
      stock_item_id: toValidUuid(m.stockItemId),
      item_name: m.itemName,
      movement_type: m.movementType,
      quantity: Number(m.quantity),
      unit_cost_centimes: toCentimes(m.unitCostDzd),
      total_cost_centimes: toCentimes(m.totalCostDzd),
      parcel_id: m.parcelId ? toValidUuid(m.parcelId) : null,
      crop_cycle_id: m.cropCycleId ? toValidUuid(m.cropCycleId) : null,
      reference_code: m.referenceCode || null,
      movement_date: m.movementDate,
      notes: m.notes || null,
    };
    const res = await syncCoordinator.mutateOrQueueUpsert('agri_stock_movements', payload, {
      expectedVersion: m.version,
      entityType: 'AgriStockMovement',
      entityLabel: m.itemName,
      localData: payload,
    });
    return res.success;
  },

  async consumeInputStockGuarded(params: {
    stockItemId: string;
    quantity: number;
    parcelId?: string;
    cropCycleId?: string;
    movementDate?: string;
    notes?: string;
  }): Promise<boolean> {
    return invokeRpcOrQueue('agri_consume_input_stock', {
      p_stock_item_id: toValidUuid(params.stockItemId),
      p_quantity: Number(params.quantity),
      p_parcel_id: params.parcelId ? toValidUuid(params.parcelId) : null,
      p_crop_cycle_id: params.cropCycleId ? toValidUuid(params.cropCycleId) : null,
      p_movement_date: params.movementDate || new Date().toISOString().split('T')[0],
      p_notes: params.notes || null,
    });
  },

  async fetchHerdHealthEvents(branchId: string, updatedAfter?: string | null): Promise<AgriHerdHealthEvent[]> {
    const client = getSupabaseClient();
    if (!client) return [];
    try {
      const data = await fetchAllPages<any>((from, to) => {
        let query = (client as any)
          .from('agri_herd_health_events')
          .select(
            'id, account_id, business_id, branch_id, staff_id, animal_id, ear_tag_number, event_type, title, vaccine_or_drug, veterinarian_name, scheduled_date, completed_date, withholding_days, cost_centimes, status, notes, version, created_at'
          )
          .eq('branch_id', toValidUuid(branchId))
          .is('deleted_at', null)
          .order('scheduled_date', { ascending: true })
          .range(from, to);
        if (updatedAfter) query = query.gt('updated_at', updatedAfter);
        return query;
      });
      return data.map((r: any): AgriHerdHealthEvent => ({
        id: r.id,
        accountId: r.account_id,
        businessId: r.business_id,
        branchId: r.branch_id,
        staffId: r.staff_id || undefined,
        animalId: r.animal_id || undefined,
        earTagNumber: r.ear_tag_number || undefined,
        eventType: r.event_type || 'vaccination',
        title: r.title,
        vaccineOrDrug: r.vaccine_or_drug || undefined,
        veterinarianName: r.veterinarian_name || undefined,
        scheduledDate: r.scheduled_date,
        completedDate: r.completed_date || undefined,
        withholdingDays: Number(r.withholding_days || 0),
        costDzd: fromCentimes(r.cost_centimes),
        status: r.status || 'scheduled',
        notes: r.notes || undefined,
        version: r.version != null ? Number(r.version) : undefined,
        createdAt: r.created_at,
      }));
    } catch {
      return [];
    }
  },

  async upsertHerdHealthEvent(ev: AgriHerdHealthEvent): Promise<boolean> {
    const trace = buildTraceEnvelope({
      accountId: ev.accountId,
      businessId: ev.businessId,
      branchId: ev.branchId,
      staffId: ev.staffId,
    });
    const payload = {
      id: toValidUuid(ev.id),
      ...trace,
      animal_id: ev.animalId ? toValidUuid(ev.animalId) : null,
      ear_tag_number: ev.earTagNumber || null,
      event_type: ev.eventType,
      title: ev.title,
      vaccine_or_drug: ev.vaccineOrDrug || null,
      veterinarian_name: ev.veterinarianName || null,
      scheduled_date: ev.scheduledDate,
      completed_date: ev.completedDate || null,
      withholding_days: Number(ev.withholdingDays || 0),
      cost_centimes: toCentimes(ev.costDzd),
      status: ev.status,
      notes: ev.notes || null,
    };
    const res = await syncCoordinator.mutateOrQueueUpsert('agri_herd_health_events', payload, {
      expectedVersion: ev.version,
      entityType: 'AgriHerdHealthEvent',
      entityLabel: ev.title,
      localData: payload,
    });
    return res.success;
  },

  async fetchIrrigationSchedules(branchId: string, updatedAfter?: string | null): Promise<AgriIrrigationSchedule[]> {
    const client = getSupabaseClient();
    if (!client) return [];
    try {
      const data = await fetchAllPages<any>((from, to) => {
        let query = (client as any)
          .from('agri_irrigation_schedules')
          .select(
            'id, account_id, business_id, branch_id, staff_id, parcel_id, parcel_name, crop_cycle_id, schedule_code, scheduled_date, pump_flow_m3h, duration_hours, volume_m3, energy_cost_centimes, water_source_id, status, notes, version, created_at'
          )
          .eq('branch_id', toValidUuid(branchId))
          .is('deleted_at', null)
          .order('scheduled_date', { ascending: false })
          .range(from, to);
        if (updatedAfter) query = query.gt('updated_at', updatedAfter);
        return query;
      });
      return data.map((r: any): AgriIrrigationSchedule => ({
        id: r.id,
        accountId: r.account_id,
        businessId: r.business_id,
        branchId: r.branch_id,
        staffId: r.staff_id || undefined,
        parcelId: r.parcel_id,
        parcelName: r.parcel_name || undefined,
        cropCycleId: r.crop_cycle_id || undefined,
        scheduleCode: r.schedule_code || undefined,
        scheduledDate: r.scheduled_date,
        pumpFlowM3h: Number(r.pump_flow_m3h || 35),
        durationHours: Number(r.duration_hours || 1),
        volumeM3: Number(r.volume_m3 || 0),
        energyCostDzd: fromCentimes(r.energy_cost_centimes),
        waterSourceId: r.water_source_id || undefined,
        status: r.status || 'planned',
        notes: r.notes || undefined,
        version: r.version != null ? Number(r.version) : undefined,
        createdAt: r.created_at,
      }));
    } catch {
      return [];
    }
  },

  async upsertIrrigationSchedule(sch: AgriIrrigationSchedule): Promise<boolean> {
    const trace = buildTraceEnvelope({
      accountId: sch.accountId,
      businessId: sch.businessId,
      branchId: sch.branchId,
      staffId: sch.staffId,
    });
    const payload = {
      id: toValidUuid(sch.id),
      ...trace,
      parcel_id: toValidUuid(sch.parcelId),
      parcel_name: sch.parcelName || null,
      crop_cycle_id: sch.cropCycleId ? toValidUuid(sch.cropCycleId) : null,
      schedule_code: sch.scheduleCode || `IRR-${sch.id.slice(0, 6).toUpperCase()}`,
      scheduled_date: sch.scheduledDate,
      pump_flow_m3h: Number(sch.pumpFlowM3h || 35),
      duration_hours: Number(sch.durationHours || 1),
      volume_m3: Number(sch.volumeM3 || 0),
      energy_cost_centimes: toCentimes(sch.energyCostDzd),
      water_source_id: sch.waterSourceId || null,
      status: sch.status,
      notes: sch.notes || null,
    };
    const res = await syncCoordinator.mutateOrQueueUpsert('agri_irrigation_schedules', payload, {
      expectedVersion: sch.version,
      entityType: 'AgriIrrigationSchedule',
      entityLabel: sch.scheduleCode || sch.parcelName || 'Irrigation',
      localData: payload,
    });
    return res.success;
  },

  async logIrrigationGuarded(params: {
    parcelId: string;
    volumeM3: number;
    pumpFlowM3h: number;
    durationHours: number;
    scheduledDate?: string;
    cropCycleId?: string;
    energyCostDzd?: number;
    notes?: string;
  }): Promise<boolean> {
    return invokeRpcOrQueue('agri_log_irrigation_guarded', {
      p_parcel_id: toValidUuid(params.parcelId),
      p_volume_m3: Number(params.volumeM3),
      p_pump_flow_m3h: Number(params.pumpFlowM3h),
      p_duration_hours: Number(params.durationHours),
      p_scheduled_date: params.scheduledDate || new Date().toISOString().split('T')[0],
      p_crop_cycle_id: params.cropCycleId ? toValidUuid(params.cropCycleId) : null,
      p_energy_cost_centimes: toCentimes(params.energyCostDzd),
      p_notes: params.notes || null,
    });
  },

  async fetchTradeBatches(branchId: string, updatedAfter?: string | null): Promise<AgriTradeBatch[]> {
    const client = getSupabaseClient();
    if (!client) return [];
    try {
      const data = await fetchAllPages<any>((from, to) => {
        let query = (client as any)
          .from('agri_trade_batches')
          .select(
            'id, account_id, business_id, branch_id, staff_id, trade_mode, batch_code, title, facility_or_zone, start_date, target_end_date, initial_count, current_count, loss_count, input_weight_or_feed_kg, output_weight_or_units, secondary_output_kg, quality_metric_numeric, unit_price_centimes, duration_days, status, notes, version, created_at'
          )
          .eq('branch_id', toValidUuid(branchId))
          .is('deleted_at', null)
          .order('start_date', { ascending: false })
          .range(from, to);
        if (updatedAfter) query = query.gt('updated_at', updatedAfter);
        return query;
      });
      return data.map((r: any): AgriTradeBatch => ({
        id: r.id,
        accountId: r.account_id,
        businessId: r.business_id,
        branchId: r.branch_id,
        staffId: r.staff_id || undefined,
        tradeMode: r.trade_mode,
        batchCode: r.batch_code,
        title: r.title,
        facilityOrZone: r.facility_or_zone || undefined,
        startDate: r.start_date,
        targetEndDate: r.target_end_date || undefined,
        initialCount: Number(r.initial_count || 0),
        currentCount: Number(r.current_count || 0),
        lossCount: Number(r.loss_count || 0),
        inputWeightOrFeedKg: Number(r.input_weight_or_feed_kg || 0),
        outputWeightOrUnits: Number(r.output_weight_or_units || 0),
        secondaryOutputKg: Number(r.secondary_output_kg || 0),
        qualityMetricNumeric: r.quality_metric_numeric != null ? Number(r.quality_metric_numeric) : undefined,
        unitPriceDzd: fromCentimes(r.unit_price_centimes),
        durationDays: r.duration_days != null ? Number(r.duration_days) : undefined,
        status: r.status || 'active',
        notes: r.notes || undefined,
        version: r.version != null ? Number(r.version) : undefined,
        createdAt: r.created_at,
      }));
    } catch {
      return [];
    }
  },

  async upsertTradeBatch(b: AgriTradeBatch): Promise<boolean> {
    const trace = buildTraceEnvelope({
      accountId: b.accountId,
      businessId: b.businessId,
      branchId: b.branchId,
      staffId: b.staffId,
    });
    const payload = {
      id: toValidUuid(b.id),
      ...trace,
      trade_mode: b.tradeMode,
      batch_code: b.batchCode,
      title: b.title,
      facility_or_zone: b.facilityOrZone || null,
      start_date: b.startDate,
      target_end_date: b.targetEndDate || null,
      initial_count: Number(b.initialCount || 0),
      current_count: Number(b.currentCount || 0),
      loss_count: Number(b.lossCount || 0),
      input_weight_or_feed_kg: Number(b.inputWeightOrFeedKg || 0),
      output_weight_or_units: Number(b.outputWeightOrUnits || 0),
      secondary_output_kg: Number(b.secondaryOutputKg || 0),
      quality_metric_numeric: b.qualityMetricNumeric ?? null,
      unit_price_centimes: toCentimes(b.unitPriceDzd),
      duration_days: b.durationDays ?? null,
      status: b.status || 'active',
      notes: b.notes || null,
    };
    const res = await syncCoordinator.mutateOrQueueUpsert('agri_trade_batches', payload, {
      expectedVersion: b.version,
      entityType: 'AgriTradeBatch',
      entityLabel: b.title,
      localData: payload,
    });
    return res.success;
  },

  async deleteParcel(id: string, deletedByStaffId?: string): Promise<boolean> {
    const res = await syncCoordinator.softDeleteRow('agri_parcels', id, deletedByStaffId);
    return res.success;
  },

  async deleteCropCycle(id: string, deletedByStaffId?: string): Promise<boolean> {
    const res = await syncCoordinator.softDeleteRow('agri_crop_cycles', id, deletedByStaffId);
    return res.success;
  },

  async deleteTreatment(id: string, deletedByStaffId?: string): Promise<boolean> {
    const res = await syncCoordinator.softDeleteRow('agri_treatments', id, deletedByStaffId);
    return res.success;
  },

  async deleteWorker(id: string, deletedByStaffId?: string): Promise<boolean> {
    const res = await syncCoordinator.softDeleteRow('agri_staff', id, deletedByStaffId);
    return res.success;
  },

  async deletePointage(id: string, deletedByStaffId?: string): Promise<boolean> {
    const res = await syncCoordinator.softDeleteRow('agri_sales', `ptg_${id}`, deletedByStaffId);
    return res.success;
  },

  async deleteLivestock(id: string, deletedByStaffId?: string): Promise<boolean> {
    const res = await syncCoordinator.softDeleteRow('agri_livestock', id, deletedByStaffId);
    return res.success;
  },

  async deleteMilkingLog(id: string, deletedByStaffId?: string): Promise<boolean> {
    const res = await syncCoordinator.softDeleteRow('agri_milking_logs', id, deletedByStaffId);
    return res.success;
  },

  async deleteHarvestTicket(id: string, deletedByStaffId?: string): Promise<boolean> {
    const res = await syncCoordinator.softDeleteRow('agri_harvests', id, deletedByStaffId);
    return res.success;
  },

  async deleteColdStorage(id: string, deletedByStaffId?: string): Promise<boolean> {
    const res = await syncCoordinator.softDeleteRow('agri_cold_storage', id, deletedByStaffId);
    return res.success;
  },

  async deleteStockItem(id: string, deletedByStaffId?: string): Promise<boolean> {
    const res = await syncCoordinator.softDeleteRow('agri_stock_items', id, deletedByStaffId);
    return res.success;
  },

  async deleteHerdHealthEvent(id: string, deletedByStaffId?: string): Promise<boolean> {
    const res = await syncCoordinator.softDeleteRow('agri_herd_health_events', id, deletedByStaffId);
    return res.success;
  },

  async deleteTradeBatch(id: string, deletedByStaffId?: string): Promise<boolean> {
    const res = await syncCoordinator.softDeleteRow('agri_trade_batches', id, deletedByStaffId);
    return res.success;
  },

  async deleteIrrigationSchedule(id: string, deletedByStaffId?: string): Promise<boolean> {
    const res = await syncCoordinator.softDeleteRow('agri_irrigation_schedules', id, deletedByStaffId);
    return res.success;
  },

  async deleteStockMovement(id: string, deletedByStaffId?: string): Promise<boolean> {
    const res = await syncCoordinator.softDeleteRow('agri_stock_movements', id, deletedByStaffId);
    return res.success;
  },
};
