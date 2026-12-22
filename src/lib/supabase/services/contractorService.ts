import { getSupabaseClient, toValidUuid } from '../client';
import { fetchAllPages } from '../pagination';
import { buildTraceEnvelope, syncCoordinator, reportFetchFailure } from '../syncCoordinator';
import { isPhase2_5RpcQuarantined } from '../../../config/featureFlags';
import type {
  ContractorProject,
  ContractorBoqItem,
  ContractorDailyLog,
  ContractorDgp,
  ContractorServiceOrder,
  ConcretePourRecord,
  SubcontractorAgreement,
  EquipmentLogRecord,
  CaisseExpenseRecord,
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
  ContractorQuickQuote,
} from '../../../types/index';

type DbProjectStatus = 'Tendering' | 'Active' | 'Suspended' | 'ProvisionalReception' | 'FinalReception';
type DbDecompteStatus = 'Draft' | 'Submitted' | 'Certified' | 'Paid';

function toDbProjectStatus(s: ContractorProject['status']): DbProjectStatus {
  switch (s) {
    case 'Tendering':
      return 'Tendering';
    case 'ProvisionalHandover':
      return 'ProvisionalReception';
    case 'DefinitiveHandover':
    case 'Archived':
      return 'FinalReception';
    case 'SitePreparation':
    case 'InProgress':
    default:
      return 'Active';
  }
}

function toDbDecompteStatus(s: ContractorDgp['status']): DbDecompteStatus {
  if (s === 'SubmittedClient') return 'Submitted';
  if (s === 'ApprovedBE') return 'Certified';
  if (s === 'Paid') return 'Paid';
  return 'Draft';
}

const META_PREFIX = '__atrium_btp__:';

function packMeta(plain: string | undefined, meta: Record<string, unknown>): string {
  return `${META_PREFIX}${JSON.stringify({ plain: plain || '', ...meta })}`;
}

function unpackMeta(raw: string | null | undefined): { plain: string; meta: Record<string, any> } {
  if (!raw) return { plain: '', meta: {} };
  if (raw.startsWith(META_PREFIX)) {
    try {
      const parsed = JSON.parse(raw.slice(META_PREFIX.length));
      const { plain = '', ...meta } = parsed || {};
      return { plain, meta };
    } catch {
      return { plain: raw, meta: {} };
    }
  }
  return { plain: raw, meta: {} };
}

export const contractorService = {
  async fetchProjects(branchId: string, updatedAfter?: string | null): Promise<ContractorProject[]> {
    const client = getSupabaseClient();
    if (!client) return [];

    try {
      const data = await fetchAllPages<any>((from, to) => {
        let query = (client as any)
          .from('btp_projects')
          .select(
            'id, account_id, business_id, branch_id, staff_id, crm_party_id, project_code, title, client_name, location, wilaya, trade_preset_mode, contract_amount_ht_dzd, approved_avenants_dzd, retention_guarantee_percent, retention_released_dzd, handover_stage, site_notes, start_date, expected_end_date, progress_percent, version, created_at'
          )
          .eq('branch_id', toValidUuid(branchId))
          .is('deleted_at', null)
          .order('created_at', { ascending: false })
          .order('id', { ascending: false })
          .range(from, to);

        if (updatedAfter) query = query.gt('updated_at', updatedAfter);
        return query;
      });

      return data.map((row: any): ContractorProject => {
        const { plain: location, meta } = unpackMeta(row.location);
        const contractAmount = Number(row.contract_amount_ht_dzd || 0);
        const retentionPct = Number(row.retention_guarantee_percent ?? 5);
        return {
          id: row.id,
          accountId: row.account_id,
          businessId: row.business_id,
          branchId: row.branch_id,
          staffId: row.staff_id || '',
          crmPartyId: row.crm_party_id || meta.crmPartyId || undefined,
          projectCode: row.project_code,
          projectName: row.title,
          clientName: row.client_name,
          siteLocation: location,
          wilayaNumber: row.wilaya ? Number(row.wilaya) : meta.wilayaNumber,
          tradePresetMode: (row.trade_preset_mode || meta.tradePresetMode || 'standard_btp') as ContractorProject['tradePresetMode'],
          contractAmountDzd: contractAmount,
          approvedAvenantsDzd: Number(row.approved_avenants_dzd ?? meta.approvedAvenantsDzd ?? 0),
          retentionGuaranteePercent: retentionPct,
          retentionAmountDzd: Number(meta.retentionAmountDzd ?? (contractAmount * retentionPct) / 100),
          retentionReleasedDzd: Number(row.retention_released_dzd ?? meta.retentionReleasedDzd ?? 0),
          handoverStage: (row.handover_stage || meta.handoverStage || 'None') as ContractorProject['handoverStage'],
          hasBankCautionReplacement: meta.hasBankCautionReplacement,
          bankCautionReference: meta.bankCautionReference,
          startDate: row.start_date || '',
          targetEndDate: row.expected_end_date || '',
          revisedEndDate: meta.revisedEndDate,
          supervisorName: meta.supervisorName || 'Chef de Chantier',
          progressPercent: Number(row.progress_percent || 0),
          siteNotes: row.site_notes ?? meta.siteNotes,
          status: (meta.uiStatus || 'InProgress') as ContractorProject['status'],
          version: row.version != null ? Number(row.version) : undefined,
          createdAt: row.created_at,
        };
      });
    } catch (err) {
      reportFetchFailure('contractorService', 'btp_projects', err);
      return [];
    }
  },

  async upsertProject(proj: ContractorProject): Promise<boolean> {
    const trace = buildTraceEnvelope({
      accountId: proj.accountId,
      businessId: proj.businessId,
      branchId: proj.branchId,
      staffId: proj.staffId,
    });
    const payload = {
      id: toValidUuid(proj.id),
      ...trace,
      crm_party_id: proj.crmPartyId ? toValidUuid(proj.crmPartyId) : null,
      project_code: proj.projectCode,
      title: proj.projectName,
      client_name: proj.clientName,
      wilaya: proj.wilayaNumber ? String(proj.wilayaNumber) : null,
      trade_preset_mode: proj.tradePresetMode || 'standard_btp',
      location: packMeta(proj.siteLocation, {
        crmPartyId: proj.crmPartyId,
        wilayaNumber: proj.wilayaNumber,
        retentionAmountDzd: proj.retentionAmountDzd,
        hasBankCautionReplacement: proj.hasBankCautionReplacement,
        bankCautionReference: proj.bankCautionReference,
        revisedEndDate: proj.revisedEndDate,
        supervisorName: proj.supervisorName,
        uiStatus: proj.status,
      }),
      contract_amount_ht_dzd: Number(proj.contractAmountDzd || 0),
      approved_avenants_dzd: Number(proj.approvedAvenantsDzd || 0),
      retention_guarantee_percent: Number(proj.retentionGuaranteePercent ?? 5),
      retention_released_dzd: Number(proj.retentionReleasedDzd || 0),
      handover_stage: proj.handoverStage || (proj.hasBankCautionReplacement ? 'BankCaution' : 'None'),
      site_notes: proj.siteNotes || null,
      progress_percent: Number(proj.progressPercent || 0),
      start_date: proj.startDate || null,
      expected_end_date: proj.targetEndDate || null,
      status: toDbProjectStatus(proj.status),
    };
    const res = await syncCoordinator.mutateOrQueueUpsert('btp_projects', payload, {
      expectedVersion: proj.version,
      entityType: 'ContractorProject',
      entityLabel: proj.projectName,
      localData: payload,
    });
    return res.success;
  },

  async fetchBoqItems(branchId: string, updatedAfter?: string | null): Promise<ContractorBoqItem[]> {
    const client = getSupabaseClient();
    if (!client) return [];

    try {
      const data = await fetchAllPages<any>((from, to) => {
        let query = (client as any)
          .from('btp_boq_items')
          .select(
            'id, account_id, business_id, branch_id, staff_id, project_id, lot_code, designation, unit, contract_qty, executed_qty, billed_qty, unit_price_dzd, price_study_margin_pct, boq_notes, version, created_at'
          )
          .eq('branch_id', toValidUuid(branchId))
          .is('deleted_at', null)
          .order('lot_code', { ascending: true })
          .order('id', { ascending: true })
          .range(from, to);

        if (updatedAfter) query = query.gt('updated_at', updatedAfter);
        return query;
      });

      return data.map((row: any): ContractorBoqItem => {
        const { plain: lotCode, meta } = unpackMeta(row.lot_code);
        const plannedQty = Number(row.contract_qty || 0);
        const executedQty = Number(row.executed_qty || 0);
        const unitPriceDzd = Number(row.unit_price_dzd || 0);
        return {
          id: row.id,
          accountId: row.account_id,
          businessId: row.business_id,
          branchId: row.branch_id,
          staffId: row.staff_id || '',
          projectId: row.project_id,
          lotCode: lotCode || undefined,
          lotTitle: meta.lotTitle,
          itemCode: meta.itemCode || lotCode || row.id.slice(0, 6),
          designation: row.designation,
          unit: (row.unit || 'm3') as ContractorBoqItem['unit'],
          plannedQty,
          executedQty,
          billedQty: row.billed_qty != null ? Number(row.billed_qty) : meta.billedQty ?? 0,
          unitPriceDzd,
          priceStudyMarginPct: row.price_study_margin_pct != null ? Number(row.price_study_margin_pct) : meta.priceStudyMarginPct ?? 15,
          totalPlannedDzd: plannedQty * unitPriceDzd,
          totalExecutedDzd: executedQty * unitPriceDzd,
          isAdditionalWork: meta.isAdditionalWork,
          avenantReference: meta.avenantReference,
          boqNotes: row.boq_notes ?? meta.boqNotes,
          version: row.version != null ? Number(row.version) : undefined,
          createdAt: row.created_at,
        };
      });
    } catch (err) {
      reportFetchFailure('contractorService', 'btp_boq_items', err);
      return [];
    }
  },

  async upsertBoqItem(item: ContractorBoqItem): Promise<boolean> {
    const trace = buildTraceEnvelope({
      accountId: item.accountId,
      businessId: item.businessId,
      branchId: item.branchId,
      staffId: item.staffId,
    });
    const payload = {
      id: toValidUuid(item.id),
      ...trace,
      project_id: toValidUuid(item.projectId),
      lot_code: packMeta(item.lotCode, {
        lotTitle: item.lotTitle,
        itemCode: item.itemCode,
        isAdditionalWork: item.isAdditionalWork,
        avenantReference: item.avenantReference,
      }),
      designation: item.designation,
      unit: item.unit,
      contract_qty: Number(item.plannedQty || 0),
      executed_qty: Number(item.executedQty || 0),
      billed_qty: Number(item.billedQty || 0),
      unit_price_dzd: Number(item.unitPriceDzd || 0),
      price_study_margin_pct: Number(item.priceStudyMarginPct ?? 15),
      boq_notes: item.boqNotes || null,
    };
    const res = await syncCoordinator.mutateOrQueueUpsert('btp_boq_items', payload, {
      expectedVersion: item.version,
      entityType: 'ContractorBoqItem',
      entityLabel: item.designation,
      localData: payload,
    });
    return res.success;
  },

  async fetchDailyLogs(branchId: string, updatedAfter?: string | null): Promise<ContractorDailyLog[]> {
    const client = getSupabaseClient();
    if (!client) return [];

    try {
      const data = await fetchAllPages<any>((from, to) => {
        let query = (client as any)
          .from('btp_daily_logs')
          .select(
            'id, account_id, business_id, branch_id, staff_id, project_id, log_date, weather, workers_count, activities_summary, incidents_noted, version, created_at'
          )
          .eq('branch_id', toValidUuid(branchId))
          .is('deleted_at', null)
          .order('log_date', { ascending: false })
          .order('id', { ascending: false })
          .range(from, to);

        if (updatedAfter) query = query.gt('updated_at', updatedAfter);
        return query;
      });

      return data
        .filter((row: any) => {
          const { meta } = unpackMeta(row.activities_summary);
          return !meta.kind || meta.kind === 'daily_log';
        })
        .map((row: any): ContractorDailyLog => {
          const { plain: tasksAccomplished, meta } = unpackMeta(row.activities_summary);
          if (meta.dailyLog) {
            return {
              ...(meta.dailyLog as ContractorDailyLog),
              version: row.version != null ? Number(row.version) : (meta.dailyLog as ContractorDailyLog).version,
            };
          }
          return {
            id: row.id,
            accountId: row.account_id,
            businessId: row.business_id,
            branchId: row.branch_id,
            staffId: row.staff_id || '',
            projectId: row.project_id,
            date: row.log_date,
            weather: row.weather || 'Ensoleillé',
            headcountWorkers: Number(row.workers_count || 0),
            equipmentOnSite: [],
            tasksAccomplished,
            incidentsSafety: row.incidents_noted || '',
            supervisorSignature: 'Chef de Chantier',
            version: row.version != null ? Number(row.version) : undefined,
            createdAt: row.created_at,
          };
        });
    } catch (err) {
      reportFetchFailure('contractorService', 'btp_daily_logs', err);
      return [];
    }
  },

  async upsertDailyLog(log: ContractorDailyLog): Promise<boolean> {
    const trace = buildTraceEnvelope({
      accountId: log.accountId,
      businessId: log.businessId,
      branchId: log.branchId,
      staffId: log.staffId,
    });
    const payload = {
      id: toValidUuid(log.id),
      ...trace,
      project_id: toValidUuid(log.projectId),
      log_date: log.date || log.logDate || new Date().toISOString().split('T')[0],
      weather: log.weather || 'Ensoleillé',
      workers_count: Number(log.headcountWorkers ?? log.workforceCount ?? 0),
      activities_summary: packMeta(log.tasksAccomplished || log.worksSummary, {
        kind: 'daily_log',
        dailyLog: log,
      }),
      incidents_noted: log.incidentsSafety || log.incidentsOrDelays || null,
    };
    const res = await syncCoordinator.mutateOrQueueUpsert('btp_daily_logs', payload, {
      expectedVersion: log.version,
      entityType: 'ContractorDailyLog',
      entityLabel: log.date || log.logDate || log.id,
      localData: payload,
    });
    return res.success;
  },

  async fetchDgps(branchId: string, updatedAfter?: string | null): Promise<ContractorDgp[]> {
    const client = getSupabaseClient();
    if (!client) return [];

    try {
      const data = await fetchAllPages<any>((from, to) => {
        let query = (client as any)
          .from('btp_decomptes')
          .select(
            'id, account_id, business_id, branch_id, staff_id, crm_party_id, project_id, situation_number, period_label, gross_cumulative_dzd, previous_cumulative_dzd, period_gross_dzd, retention_deducted_dzd, net_payable_ttc_dzd, avenant_ref, verified_by, signed_at, status, version, created_at'
          )
          .eq('branch_id', toValidUuid(branchId))
          .is('deleted_at', null)
          .order('situation_number', { ascending: true })
          .order('id', { ascending: true })
          .range(from, to);

        if (updatedAfter) query = query.gt('updated_at', updatedAfter);
        return query;
      });

      return data.map((row: any): ContractorDgp => {
        const { plain: periodLabel, meta } = unpackMeta(row.period_label);
        if (meta.dgp) {
          return {
            ...(meta.dgp as ContractorDgp),
            crmPartyId: row.crm_party_id ?? meta.dgp.crmPartyId ?? undefined,
            avenantRef: row.avenant_ref ?? meta.dgp.avenantRef,
            verifiedBy: row.verified_by ?? meta.dgp.verifiedBy,
            signedAt: row.signed_at ?? meta.dgp.signedAt,
            version: row.version != null ? Number(row.version) : (meta.dgp as ContractorDgp).version,
          };
        }
        return {
          id: row.id,
          accountId: row.account_id,
          businessId: row.business_id,
          branchId: row.branch_id,
          staffId: row.staff_id || '',
          crmPartyId: row.crm_party_id || undefined,
          projectId: row.project_id,
          dgpNumber: `DGP-${String(row.situation_number).padStart(2, '0')}`,
          periodLabel,
          grossCompletedDzd: Number(row.gross_cumulative_dzd || 0),
          previousCumulDzd: Number(row.previous_cumulative_dzd || 0),
          periodGrossDzd: Number(row.period_gross_dzd || 0),
          retentionGuaranteePercent: 5,
          retentionGuaranteeDzd: Number(row.retention_deducted_dzd || 0),
          advanceAmortizationDzd: 0,
          tvaPercent: 0,
          tvaAmountDzd: 0,
          netPayableDzd: Number(row.net_payable_ttc_dzd || 0),
          avenantRef: row.avenant_ref || undefined,
          verifiedBy: row.verified_by || undefined,
          signedAt: row.signed_at || undefined,
          status:
            row.status === 'Paid'
              ? 'Paid'
              : row.status === 'Certified'
              ? 'ApprovedBE'
              : row.status === 'Submitted'
              ? 'SubmittedClient'
              : 'Draft',
          issuedDate: row.created_at ? row.created_at.split('T')[0] : '',
          version: row.version != null ? Number(row.version) : undefined,
          createdAt: row.created_at,
        };
      });
    } catch (err) {
      reportFetchFailure('contractorService', 'btp_decomptes', err);
      return [];
    }
  },

  async upsertDgp(dgp: ContractorDgp): Promise<boolean> {
    const trace = buildTraceEnvelope({
      accountId: dgp.accountId,
      businessId: dgp.businessId,
      branchId: dgp.branchId,
      staffId: dgp.staffId,
    });
    const numMatch = String(dgp.dgpNumber || '').match(/(\d+)/);
    const payload = {
      id: toValidUuid(dgp.id),
      ...trace,
      crm_party_id: dgp.crmPartyId ? toValidUuid(dgp.crmPartyId) : null,
      project_id: toValidUuid(dgp.projectId),
      situation_number: numMatch ? Number(numMatch[1]) : 1,
      period_label: packMeta(dgp.periodLabel, { dgp }),
      gross_cumulative_dzd: Number(dgp.grossCompletedDzd || 0),
      previous_cumulative_dzd: Number(dgp.previousCumulDzd || 0),
      period_gross_dzd: Number(dgp.periodGrossDzd || 0),
      retention_deducted_dzd: Number(dgp.retentionGuaranteeDzd || 0),
      price_revision_dzd: 0,
      net_payable_ttc_dzd: Number(dgp.netPayableDzd || 0),
      avenant_ref: dgp.avenantRef || null,
      verified_by: dgp.verifiedBy || null,
      signed_at: dgp.signedAt || null,
      status: toDbDecompteStatus(dgp.status),
    };
    const res = await syncCoordinator.mutateOrQueueUpsert('btp_decomptes', payload, {
      expectedVersion: dgp.version,
      entityType: 'ContractorDgp',
      entityLabel: dgp.dgpNumber,
      localData: payload,
    });
    return res.success;
  },

  async createDecompteGuarded(dgp: ContractorDgp): Promise<boolean> {
    if (!isPhase2_5RpcQuarantined('btp_create_decompte_guarded')) {
      const trace = buildTraceEnvelope({
        accountId: dgp.accountId,
        businessId: dgp.businessId,
        branchId: dgp.branchId,
        staffId: dgp.staffId,
      });
      const numMatch = String(dgp.dgpNumber || '').match(/(\d+)/);
      const res = await syncCoordinator.rpcOrQueue('btp_create_decompte_guarded', {
        p_id: toValidUuid(dgp.id),
        p_account_id: trace.account_id,
        p_business_id: trace.business_id,
        p_branch_id: trace.branch_id,
        p_staff_id: trace.staff_id,
        p_crm_party_id: dgp.crmPartyId ? toValidUuid(dgp.crmPartyId) : null,
        p_project_id: toValidUuid(dgp.projectId),
        p_situation_number: numMatch ? Number(numMatch[1]) : 1,
        p_period_label: packMeta(dgp.periodLabel, { dgp }),
        p_gross_cumulative_dzd: Number(dgp.grossCompletedDzd || 0),
        p_previous_cumulative_dzd: Number(dgp.previousCumulDzd || 0),
        p_period_gross_dzd: Number(dgp.periodGrossDzd || 0),
        p_retention_deducted_dzd: Number(dgp.retentionGuaranteeDzd || 0),
        p_net_payable_ttc_dzd: Number(dgp.netPayableDzd || 0),
        p_avenant_ref: dgp.avenantRef || null,
        p_verified_by: dgp.verifiedBy || null,
        p_status: toDbDecompteStatus(dgp.status),
      });
      if (res.success) return true;
    }
    return this.upsertDgp(dgp);
  },

  async releaseRetentionGuarded(params: {
    project: ContractorProject;
    requestedReleaseDzd: number;
    handoverStage: 'Provisional' | 'Definitive' | 'BankCaution';
  }): Promise<boolean> {
    const { project, requestedReleaseDzd, handoverStage } = params;
    if (!isPhase2_5RpcQuarantined('btp_release_retention_guarded')) {
      const trace = buildTraceEnvelope({
        accountId: project.accountId,
        businessId: project.businessId,
        branchId: project.branchId,
        staffId: project.staffId,
      });
      const res = await syncCoordinator.rpcOrQueue('btp_release_retention_guarded', {
        p_project_id: toValidUuid(project.id),
        p_business_id: trace.business_id,
        p_branch_id: trace.branch_id,
        p_staff_id: trace.staff_id,
        p_requested_release_dzd: Number(requestedReleaseDzd || 0),
        p_handover_stage: handoverStage,
      });
      if (res.success) return true;
    }
    return this.upsertProject(project);
  },

  async signoffConcretePourGuarded(pour: ConcretePourRecord): Promise<boolean> {
    if (!isPhase2_5RpcQuarantined('btp_signoff_concrete_pour_guarded')) {
      const trace = buildTraceEnvelope({
        accountId: pour.accountId,
        businessId: pour.businessId,
        branchId: pour.branchId,
        staffId: pour.staffId,
      });
      const res = await syncCoordinator.rpcOrQueue('btp_signoff_concrete_pour_guarded', {
        p_pour_id: toValidUuid(pour.id),
        p_project_id: toValidUuid(pour.projectId),
        p_business_id: trace.business_id,
        p_branch_id: trace.branch_id,
        p_concrete_grade: pour.concreteGrade,
        p_strength_28_days_mpa: Number(pour.strength28DaysMpa || 0),
        p_signed_by: pour.signedBy || null,
        p_signed_at: pour.signedAt || new Date().toISOString(),
      });
      if (res.success) return true;
    }
    return this.upsertConcretePour(pour);
  },

  async fetchServiceOrders(branchId: string, updatedAfter?: string | null): Promise<ContractorServiceOrder[]> {
    const client = getSupabaseClient();
    if (!client) return [];

    try {
      const data = await fetchAllPages<any>((from, to) => {
        let query = (client as any)
          .from('btp_daily_logs')
          .select('id, activities_summary, version')
          .eq('branch_id', toValidUuid(branchId))
          .is('deleted_at', null)
          .ilike('activities_summary', '__atrium_btp__:%service_order%')
          .order('created_at', { ascending: false })
          .order('id', { ascending: false })
          .range(from, to);

        if (updatedAfter) query = query.gt('updated_at', updatedAfter);
        return query;
      });

      return data
        .map((row: any): ContractorServiceOrder | null => {
          const { meta } = unpackMeta(row.activities_summary);
          if (meta.kind !== 'service_order' || !meta.order) return null;
          return {
            ...(meta.order as ContractorServiceOrder),
            version: row.version != null ? Number(row.version) : (meta.order as ContractorServiceOrder).version,
          };
        })
        .filter((o: ContractorServiceOrder | null): o is ContractorServiceOrder => Boolean(o));
    } catch (err) {
      reportFetchFailure('contractorService', 'btp_daily_logs', err);
      return [];
    }
  },

  async upsertServiceOrder(os: ContractorServiceOrder): Promise<boolean> {
    const trace = buildTraceEnvelope({
      accountId: os.accountId,
      businessId: os.businessId,
      branchId: os.branchId,
      staffId: os.staffId,
    });
    const payload = {
      id: toValidUuid(`os_${os.id}`),
      ...trace,
      project_id: toValidUuid(os.projectId),
      log_date: os.effectiveDate || new Date().toISOString().split('T')[0],
      activities_summary: packMeta(os.osNumber, { kind: 'service_order', order: os }),
    };
    const res = await syncCoordinator.mutateOrQueueUpsert('btp_daily_logs', payload, {
      expectedVersion: os.version,
      entityType: 'ContractorServiceOrder',
      entityLabel: os.osNumber,
      localData: payload,
    });
    return res.success;
  },

  async fetchConcretePours(branchId: string, updatedAfter?: string | null): Promise<ConcretePourRecord[]> {
    const client = getSupabaseClient();
    if (!client) return [];

    const map = new Map<string, ConcretePourRecord>();
    try {
      // Legacy pours packed in btp_daily_logs
      const legacy = await fetchAllPages<any>((from, to) => {
        let query = (client as any)
          .from('btp_daily_logs')
          .select('id, activities_summary, version')
          .eq('branch_id', toValidUuid(branchId))
          .is('deleted_at', null)
          .ilike('activities_summary', '__atrium_btp__:%concrete_pour%')
          .order('created_at', { ascending: false })
          .order('id', { ascending: false })
          .range(from, to);
        if (updatedAfter) query = query.gt('updated_at', updatedAfter);
        return query;
      });
      for (const row of legacy) {
        const { meta } = unpackMeta(row.activities_summary);
        if (meta.kind === 'concrete_pour' && meta.pour) {
          const p = meta.pour as ConcretePourRecord;
          map.set(p.id, { ...p, version: row.version != null ? Number(row.version) : p.version });
        }
      }
    } catch {
      // ignore legacy fetch failure
    }

    try {
      const nativeRows = await fetchAllPages<any>((from, to) => {
        let query = (client as any)
          .from('btp_concrete_pours')
          .select('*')
          .eq('branch_id', toValidUuid(branchId))
          .is('deleted_at', null)
          .order('pour_date', { ascending: false })
          .order('id', { ascending: false })
          .range(from, to);
        if (updatedAfter) query = query.gt('updated_at', updatedAfter);
        return query;
      });

      for (const row of nativeRows) {
        map.set(row.id, {
          id: row.id,
          accountId: row.account_id,
          businessId: row.business_id,
          branchId: row.branch_id,
          staffId: row.staff_id || '',
          projectId: row.project_id,
          pourDate: row.pour_date,
          elementPoured: row.element_poured,
          supplierName: row.supplier_name,
          deliverySlipNumber: row.delivery_slip_number,
          volumePouredM3: Number(row.volume_poured_m3 || 0),
          concreteGrade: row.concrete_grade as ConcretePourRecord['concreteGrade'],
          slumpCm: Number(row.slump_cm || 0),
          testCylindersTaken: Number(row.test_cylinders_taken || 6),
          strength7DaysMpa: row.strength_7_days_mpa != null ? Number(row.strength_7_days_mpa) : undefined,
          strength28DaysMpa: row.strength_28_days_mpa != null ? Number(row.strength_28_days_mpa) : undefined,
          ctcClearanceObtained: Boolean(row.ctc_clearance_obtained),
          signoffStatus: (row.signoff_status || 'Pending') as ConcretePourRecord['signoffStatus'],
          signedBy: row.signed_by || undefined,
          signedAt: row.signed_at || undefined,
          status: (row.status || 'CastPending7D') as ConcretePourRecord['status'],
          version: row.version != null ? Number(row.version) : undefined,
          createdAt: row.created_at,
        });
      }
    } catch {
      // table may not exist in older local mock
    }

    return Array.from(map.values());
  },

  async upsertConcretePour(pour: ConcretePourRecord): Promise<boolean> {
    const trace = buildTraceEnvelope({
      accountId: pour.accountId,
      businessId: pour.businessId,
      branchId: pour.branchId,
      staffId: pour.staffId,
    });
    const payload = {
      id: toValidUuid(pour.id),
      ...trace,
      project_id: toValidUuid(pour.projectId),
      pour_date: pour.pourDate || new Date().toISOString().split('T')[0],
      element_poured: pour.elementPoured,
      supplier_name: pour.supplierName,
      delivery_slip_number: pour.deliverySlipNumber,
      volume_poured_m3: Number(pour.volumePouredM3 || 0),
      concrete_grade: pour.concreteGrade,
      slump_cm: Number(pour.slumpCm || 0),
      test_cylinders_taken: Number(pour.testCylindersTaken || 6),
      strength_7_days_mpa: pour.strength7DaysMpa ?? null,
      strength_28_days_mpa: pour.strength28DaysMpa ?? null,
      ctc_clearance_obtained: Boolean(pour.ctcClearanceObtained),
      signoff_status: pour.signoffStatus || (pour.ctcClearanceObtained ? 'SignedOff' : 'Pending'),
      signed_by: pour.signedBy || null,
      signed_at: pour.signedAt || null,
      status: pour.status,
    };
    const res = await syncCoordinator.mutateOrQueueUpsert('btp_concrete_pours', payload, {
      expectedVersion: pour.version,
      entityType: 'ConcretePourRecord',
      entityLabel: pour.elementPoured,
      localData: payload,
    });
    return res.success;
  },

  async fetchSubcontractors(branchId: string, updatedAfter?: string | null): Promise<SubcontractorAgreement[]> {
    const client = getSupabaseClient();
    if (!client) return [];

    try {
      const data = await fetchAllPages<any>((from, to) => {
        let query = (client as any)
          .from('btp_subcontractors')
          .select('id, nif, version')
          .eq('branch_id', toValidUuid(branchId))
          .is('deleted_at', null)
          .order('created_at', { ascending: false })
          .order('id', { ascending: false })
          .range(from, to);

        if (updatedAfter) query = query.gt('updated_at', updatedAfter);
        return query;
      });

      return data
        .map((row: any): SubcontractorAgreement | null => {
          const { meta } = unpackMeta(row.nif);
          if (!meta.agreement) return null;
          return {
            ...(meta.agreement as SubcontractorAgreement),
            version: row.version != null ? Number(row.version) : (meta.agreement as SubcontractorAgreement).version,
          };
        })
        .filter((s: SubcontractorAgreement | null): s is SubcontractorAgreement => Boolean(s));
    } catch (err) {
      reportFetchFailure('contractorService', 'btp_subcontractors', err);
      return [];
    }
  },

  async upsertSubcontractor(sub: SubcontractorAgreement): Promise<boolean> {
    const trace = buildTraceEnvelope({
      accountId: sub.accountId,
      businessId: sub.businessId,
      branchId: sub.branchId,
      staffId: sub.staffId,
    });
    const payload = {
      id: toValidUuid(sub.id),
      ...trace,
      company_name: sub.subcontractorName,
      specialty: sub.tradeType,
      phone: sub.contactPhone || null,
      nif: packMeta(undefined, { agreement: sub }),
    };
    const res = await syncCoordinator.mutateOrQueueUpsert('btp_subcontractors', payload, {
      expectedVersion: sub.version,
      entityType: 'SubcontractorAgreement',
      entityLabel: sub.subcontractorName,
      localData: payload,
    });
    return res.success;
  },

  async fetchEquipmentLogs(branchId: string, updatedAfter?: string | null): Promise<EquipmentLogRecord[]> {
    const client = getSupabaseClient();
    if (!client) return [];

    try {
      const data = await fetchAllPages<any>((from, to) => {
        let query = (client as any)
          .from('btp_equipment')
          .select('id, name, hourly_rate_dzd, version')
          .eq('branch_id', toValidUuid(branchId))
          .is('deleted_at', null)
          .order('created_at', { ascending: false })
          .order('id', { ascending: false })
          .range(from, to);

        if (updatedAfter) query = query.gt('updated_at', updatedAfter);
        return query;
      });

      return data
        .map((row: any): EquipmentLogRecord | null => {
          const { meta } = unpackMeta(row.name);
          if (!meta.log) return null;
          return {
            ...(meta.log as EquipmentLogRecord),
            hourlyRateDzd: row.hourly_rate_dzd != null ? Number(row.hourly_rate_dzd) : meta.log.hourlyRateDzd,
            version: row.version != null ? Number(row.version) : (meta.log as EquipmentLogRecord).version,
          };
        })
        .filter((e: EquipmentLogRecord | null): e is EquipmentLogRecord => Boolean(e));
    } catch (err) {
      reportFetchFailure('contractorService', 'btp_equipment', err);
      return [];
    }
  },

  async upsertEquipmentLog(log: EquipmentLogRecord): Promise<boolean> {
    const trace = buildTraceEnvelope({
      accountId: log.accountId,
      businessId: log.businessId,
      branchId: log.branchId,
      staffId: log.staffId,
    });
    const payload = {
      id: toValidUuid(log.id),
      ...trace,
      asset_code: log.matriculeNumber || log.id,
      name: packMeta(log.equipmentName, { log }),
      category: log.equipmentCategory,
      assigned_project_id: log.projectId ? toValidUuid(log.projectId) : null,
      status: 'OnSite',
      hourly_rate_dzd: Number(log.hourlyRateDzd || 0),
    };
    const res = await syncCoordinator.mutateOrQueueUpsert('btp_equipment', payload, {
      expectedVersion: log.version,
      entityType: 'EquipmentLogRecord',
      entityLabel: log.equipmentName,
      localData: payload,
    });
    return res.success;
  },

  async fetchCaisseExpenses(branchId: string, updatedAfter?: string | null): Promise<CaisseExpenseRecord[]> {
    const client = getSupabaseClient();
    if (!client) return [];

    try {
      const data = await fetchAllPages<any>((from, to) => {
        let query = (client as any)
          .from('btp_materials')
          .select('id, name, version')
          .eq('branch_id', toValidUuid(branchId))
          .is('deleted_at', null)
          .ilike('name', '__atrium_btp__:%')
          .order('created_at', { ascending: false })
          .order('id', { ascending: false })
          .range(from, to);

        if (updatedAfter) query = query.gt('updated_at', updatedAfter);
        return query;
      });

      return data
        .map((row: any): CaisseExpenseRecord | null => {
          const { meta } = unpackMeta(row.name);
          if (!meta.expense) return null;
          return {
            ...(meta.expense as CaisseExpenseRecord),
            version: row.version != null ? Number(row.version) : (meta.expense as CaisseExpenseRecord).version,
          };
        })
        .filter((e: CaisseExpenseRecord | null): e is CaisseExpenseRecord => Boolean(e));
    } catch (err) {
      reportFetchFailure('contractorService', 'btp_materials', err);
      return [];
    }
  },

  async upsertCaisseExpense(exp: CaisseExpenseRecord): Promise<boolean> {
    const trace = buildTraceEnvelope({
      accountId: exp.accountId,
      businessId: exp.businessId,
      branchId: exp.branchId,
      staffId: exp.staffId,
    });
    const payload = {
      id: toValidUuid(`exp_${exp.id}`),
      ...trace,
      project_id: exp.projectId ? toValidUuid(exp.projectId) : null,
      name: packMeta(exp.beneficiaryName, { expense: exp }),
      unit: exp.expenseCategory,
      stock_quantity: 1,
      unit_cost_dzd: Number(exp.netCashDisbursedDzd || exp.amountDzd || 0),
    };
    const res = await syncCoordinator.mutateOrQueueUpsert('btp_materials', payload, {
      expectedVersion: exp.version,
      entityType: 'CaisseExpenseRecord',
      entityLabel: exp.beneficiaryName,
      localData: payload,
    });
    return res.success;
  },

  async fetchAvenants(branchId: string, updatedAfter?: string | null): Promise<ContractorAvenant[]> {
    const client = getSupabaseClient();
    if (!client) return [];
    try {
      const data = await fetchAllPages<any>((from, to) => {
        let query = (client as any)
          .from('btp_avenants')
          .select('*')
          .eq('branch_id', toValidUuid(branchId))
          .is('deleted_at', null)
          .order('created_at', { ascending: false })
          .range(from, to);
        if (updatedAfter) query = query.gt('updated_at', updatedAfter);
        return query;
      });
      return data.map((row: any): ContractorAvenant => ({
        id: row.id,
        accountId: row.account_id,
        businessId: row.business_id,
        branchId: row.branch_id,
        staffId: row.staff_id || '',
        projectId: row.project_id,
        avenantNumber: row.avenant_number,
        title: row.title,
        reason: row.reason,
        amountDeltaDzd: Number(row.amount_delta_dzd || 0),
        timeExtensionDays: Number(row.time_extension_days || 0),
        status: row.status,
        approvedBy: row.approved_by || undefined,
        approvedAt: row.approved_at || undefined,
        version: row.version != null ? Number(row.version) : undefined,
        createdAt: row.created_at,
      }));
    } catch (err) {
      reportFetchFailure('contractorService', 'btp_avenants', err);
      return [];
    }
  },

  async upsertAvenant(item: ContractorAvenant): Promise<boolean> {
    const trace = buildTraceEnvelope({
      accountId: item.accountId,
      businessId: item.businessId,
      branchId: item.branchId,
      staffId: item.staffId,
    });
    const payload = {
      id: toValidUuid(item.id),
      ...trace,
      project_id: toValidUuid(item.projectId),
      avenant_number: item.avenantNumber,
      title: item.title,
      reason: item.reason,
      amount_delta_dzd: Number(item.amountDeltaDzd || 0),
      time_extension_days: Number(item.timeExtensionDays || 0),
      status: item.status,
      approved_by: item.approvedBy || null,
      approved_at: item.approvedAt || null,
    };
    const res = await syncCoordinator.mutateOrQueueUpsert('btp_avenants', payload, {
      expectedVersion: item.version,
      entityType: 'ContractorAvenant',
      entityLabel: item.avenantNumber,
      localData: payload,
    });
    return res.success;
  },

  async fetchTenders(branchId: string, updatedAfter?: string | null): Promise<ContractorTender[]> {
    const client = getSupabaseClient();
    if (!client) return [];
    try {
      const data = await fetchAllPages<any>((from, to) => {
        let query = (client as any)
          .from('btp_tenders')
          .select('*')
          .eq('branch_id', toValidUuid(branchId))
          .is('deleted_at', null)
          .order('submission_deadline', { ascending: false })
          .range(from, to);
        if (updatedAfter) query = query.gt('updated_at', updatedAfter);
        return query;
      });
      return data.map((row: any): ContractorTender => ({
        id: row.id,
        accountId: row.account_id,
        businessId: row.business_id,
        branchId: row.branch_id,
        staffId: row.staff_id || '',
        tenderNumber: row.tender_number,
        clientAuthority: row.client_authority,
        title: row.title,
        wilayaCode: row.wilaya_code || undefined,
        submissionDeadline: row.submission_deadline,
        dryCostDzd: Number(row.dry_cost_dzd || 0),
        overheadPct: Number(row.overhead_pct || 0),
        marginPct: Number(row.margin_pct || 0),
        bidAmountDzd: Number(row.bid_amount_dzd || 0),
        bidBondDzd: Number(row.bid_bond_dzd || 0),
        status: row.status,
        awardedProjectId: row.awarded_project_id || undefined,
        version: row.version != null ? Number(row.version) : undefined,
        createdAt: row.created_at,
      }));
    } catch (err) {
      reportFetchFailure('contractorService', 'btp_tenders', err);
      return [];
    }
  },

  async upsertTender(item: ContractorTender): Promise<boolean> {
    const trace = buildTraceEnvelope({
      accountId: item.accountId,
      businessId: item.businessId,
      branchId: item.branchId,
      staffId: item.staffId,
    });
    const payload = {
      id: toValidUuid(item.id),
      ...trace,
      tender_number: item.tenderNumber,
      client_authority: item.clientAuthority,
      title: item.title,
      wilaya_code: item.wilayaCode || '16',
      submission_deadline: item.submissionDeadline,
      dry_cost_dzd: Number(item.dryCostDzd || 0),
      overhead_pct: Number(item.overheadPct || 10),
      margin_pct: Number(item.marginPct || 12),
      bid_amount_dzd: Number(item.bidAmountDzd || 0),
      bid_bond_dzd: Number(item.bidBondDzd || 0),
      status: item.status,
      awarded_project_id: item.awardedProjectId ? toValidUuid(item.awardedProjectId) : null,
    };
    const res = await syncCoordinator.mutateOrQueueUpsert('btp_tenders', payload, {
      expectedVersion: item.version,
      entityType: 'ContractorTender',
      entityLabel: item.tenderNumber,
      localData: payload,
    });
    return res.success;
  },

  async fetchBankGuarantees(branchId: string, updatedAfter?: string | null): Promise<BankGuaranteeRecord[]> {
    const client = getSupabaseClient();
    if (!client) return [];
    try {
      const data = await fetchAllPages<any>((from, to) => {
        let query = (client as any)
          .from('btp_bank_guarantees')
          .select('*')
          .eq('branch_id', toValidUuid(branchId))
          .is('deleted_at', null)
          .order('expiry_date', { ascending: true })
          .range(from, to);
        if (updatedAfter) query = query.gt('updated_at', updatedAfter);
        return query;
      });
      return data.map((row: any): BankGuaranteeRecord => ({
        id: row.id,
        accountId: row.account_id,
        businessId: row.business_id,
        branchId: row.branch_id,
        staffId: row.staff_id || '',
        projectId: row.project_id,
        guaranteeNumber: row.guarantee_number,
        guaranteeType: row.guarantee_type,
        bankName: row.bank_name,
        amountDzd: Number(row.amount_dzd || 0),
        issueDate: row.issue_date,
        expiryDate: row.expiry_date,
        status: row.status,
        releasedAt: row.released_at || undefined,
        version: row.version != null ? Number(row.version) : undefined,
        createdAt: row.created_at,
      }));
    } catch (err) {
      reportFetchFailure('contractorService', 'btp_bank_guarantees', err);
      return [];
    }
  },

  async upsertBankGuarantee(item: BankGuaranteeRecord): Promise<boolean> {
    const trace = buildTraceEnvelope({
      accountId: item.accountId,
      businessId: item.businessId,
      branchId: item.branchId,
      staffId: item.staffId,
    });
    const payload = {
      id: toValidUuid(item.id),
      ...trace,
      project_id: toValidUuid(item.projectId),
      guarantee_number: item.guaranteeNumber,
      guarantee_type: item.guaranteeType,
      bank_name: item.bankName,
      amount_dzd: Number(item.amountDzd || 0),
      issue_date: item.issueDate,
      expiry_date: item.expiryDate,
      status: item.status,
      released_at: item.releasedAt || null,
    };
    const res = await syncCoordinator.mutateOrQueueUpsert('btp_bank_guarantees', payload, {
      expectedVersion: item.version,
      entityType: 'BankGuaranteeRecord',
      entityLabel: item.guaranteeNumber,
      localData: payload,
    });
    return res.success;
  },

  async fetchSiteMaterials(branchId: string, updatedAfter?: string | null): Promise<SiteMaterialStockRecord[]> {
    const client = getSupabaseClient();
    if (!client) return [];
    try {
      const data = await fetchAllPages<any>((from, to) => {
        let query = (client as any)
          .from('btp_materials')
          .select('*')
          .eq('branch_id', toValidUuid(branchId))
          .is('deleted_at', null)
          .not('name', 'ilike', '__atrium_btp__:%')
          .order('name', { ascending: true })
          .range(from, to);
        if (updatedAfter) query = query.gt('updated_at', updatedAfter);
        return query;
      });
      return data.map((row: any): SiteMaterialStockRecord => ({
        id: row.id,
        accountId: row.account_id,
        businessId: row.business_id,
        branchId: row.branch_id,
        staffId: row.staff_id || '',
        projectId: row.project_id || '',
        name: row.name,
        unit: row.unit,
        stockQuantity: Number(row.stock_quantity || 0),
        unitCostDzd: Number(row.unit_cost_dzd || 0),
        version: row.version != null ? Number(row.version) : undefined,
        createdAt: row.created_at,
      }));
    } catch (err) {
      reportFetchFailure('contractorService', 'btp_materials', err);
      return [];
    }
  },

  async upsertSiteMaterial(item: SiteMaterialStockRecord): Promise<boolean> {
    const trace = buildTraceEnvelope({
      accountId: item.accountId,
      businessId: item.businessId,
      branchId: item.branchId,
      staffId: item.staffId,
    });
    const payload = {
      id: toValidUuid(item.id),
      ...trace,
      crm_party_id: item.crmPartyId ? toValidUuid(item.crmPartyId) : null,
      project_id: item.projectId ? toValidUuid(item.projectId) : null,
      name: item.name,
      unit: item.unit,
      stock_quantity: Number(item.stockQuantity || 0),
      unit_cost_dzd: Number(item.unitCostDzd || 0),
    };
    const res = await syncCoordinator.mutateOrQueueUpsert('btp_materials', payload, {
      expectedVersion: item.version,
      entityType: 'SiteMaterialStockRecord',
      entityLabel: item.name,
      localData: payload,
    });
    return res.success;
  },

  async fetchMaterialRequisitions(branchId: string, updatedAfter?: string | null): Promise<MaterialRequisitionRecord[]> {
    const client = getSupabaseClient();
    if (!client) return [];
    try {
      const data = await fetchAllPages<any>((from, to) => {
        let query = (client as any)
          .from('btp_material_requisitions')
          .select('*')
          .eq('branch_id', toValidUuid(branchId))
          .is('deleted_at', null)
          .order('created_at', { ascending: false })
          .range(from, to);
        if (updatedAfter) query = query.gt('updated_at', updatedAfter);
        return query;
      });
      return data.map((row: any): MaterialRequisitionRecord => ({
        id: row.id,
        accountId: row.account_id,
        businessId: row.business_id,
        branchId: row.branch_id,
        staffId: row.staff_id || '',
        projectId: row.project_id,
        materialId: row.material_id || undefined,
        reqNumber: row.req_number,
        materialName: row.material_name,
        unit: row.unit,
        qtyRequested: Number(row.qty_requested || 0),
        qtyDelivered: Number(row.qty_delivered || 0),
        unitCostDzd: Number(row.unit_cost_dzd || 0),
        supplierName: row.supplier_name || undefined,
        requestedBy: row.requested_by || '',
        status: row.status,
        version: row.version != null ? Number(row.version) : undefined,
        createdAt: row.created_at,
      }));
    } catch (err) {
      reportFetchFailure('contractorService', 'btp_material_requisitions', err);
      return [];
    }
  },

  async upsertMaterialRequisition(item: MaterialRequisitionRecord): Promise<boolean> {
    const trace = buildTraceEnvelope({
      accountId: item.accountId,
      businessId: item.businessId,
      branchId: item.branchId,
      staffId: item.staffId,
    });
    const payload = {
      id: toValidUuid(item.id),
      ...trace,
      project_id: toValidUuid(item.projectId),
      material_id: item.materialId ? toValidUuid(item.materialId) : null,
      req_number: item.reqNumber,
      material_name: item.materialName,
      unit: item.unit,
      qty_requested: Number(item.qtyRequested || 0),
      qty_delivered: Number(item.qtyDelivered || 0),
      unit_cost_dzd: Number(item.unitCostDzd || 0),
      supplier_name: item.supplierName || null,
      requested_by: item.requestedBy || null,
      status: item.status,
    };
    const res = await syncCoordinator.mutateOrQueueUpsert('btp_material_requisitions', payload, {
      expectedVersion: item.version,
      entityType: 'MaterialRequisitionRecord',
      entityLabel: item.reqNumber,
      localData: payload,
    });
    return res.success;
  },

  async fetchSubcontractorStatements(branchId: string, updatedAfter?: string | null): Promise<SubcontractorStatementRecord[]> {
    const client = getSupabaseClient();
    if (!client) return [];
    try {
      const data = await fetchAllPages<any>((from, to) => {
        let query = (client as any)
          .from('btp_subcontract_claims')
          .select('*')
          .eq('branch_id', toValidUuid(branchId))
          .is('deleted_at', null)
          .order('created_at', { ascending: false })
          .range(from, to);
        if (updatedAfter) query = query.gt('updated_at', updatedAfter);
        return query;
      });
      return data.map((row: any): SubcontractorStatementRecord => ({
        id: row.id,
        accountId: row.account_id,
        businessId: row.business_id,
        branchId: row.branch_id,
        staffId: row.staff_id || '',
        projectId: row.project_id,
        subcontractorId: row.subcontractor_id,
        claimNumber: row.claim_number,
        grossWorkDzd: Number(row.gross_work_dzd || row.amount_dzd || 0),
        previousCumulDzd: Number(row.previous_cumul_dzd || 0),
        periodGrossDzd: Number(row.amount_dzd || 0),
        retentionPct: Number(row.retention_pct ?? 5),
        retentionHeldDzd: Number(row.retention_held_dzd || 0),
        retentionReleased: Boolean(row.retention_released),
        netPayableDzd: Number(row.net_payable_dzd || row.amount_dzd || 0),
        paymentRef: row.payment_ref || undefined,
        status: row.status,
        version: row.version != null ? Number(row.version) : undefined,
        createdAt: row.created_at,
      }));
    } catch (err) {
      reportFetchFailure('contractorService', 'btp_subcontract_claims', err);
      return [];
    }
  },

  async upsertSubcontractorStatement(item: SubcontractorStatementRecord): Promise<boolean> {
    const trace = buildTraceEnvelope({
      accountId: item.accountId,
      businessId: item.businessId,
      branchId: item.branchId,
      staffId: item.staffId,
    });
    const payload = {
      id: toValidUuid(item.id),
      ...trace,
      project_id: toValidUuid(item.projectId),
      subcontractor_id: toValidUuid(item.subcontractorId),
      claim_number: item.claimNumber,
      amount_dzd: Number(item.periodGrossDzd || 0),
      gross_work_dzd: Number(item.grossWorkDzd || 0),
      previous_cumul_dzd: Number(item.previousCumulDzd || 0),
      retention_pct: Number(item.retentionPct ?? 5),
      retention_held_dzd: Number(item.retentionHeldDzd || 0),
      retention_released: Boolean(item.retentionReleased),
      net_payable_dzd: Number(item.netPayableDzd || 0),
      payment_ref: item.paymentRef || null,
      status: item.status,
    };
    const res = await syncCoordinator.mutateOrQueueUpsert('btp_subcontract_claims', payload, {
      expectedVersion: item.version,
      entityType: 'SubcontractorStatementRecord',
      entityLabel: item.claimNumber,
      localData: payload,
    });
    return res.success;
  },

  async fetchDailyWorkerPayrolls(branchId: string, updatedAfter?: string | null): Promise<DailyWorkerPayrollRecord[]> {
    const client = getSupabaseClient();
    if (!client) return [];
    try {
      const data = await fetchAllPages<any>((from, to) => {
        let query = (client as any)
          .from('btp_daily_worker_payrolls')
          .select('*')
          .eq('branch_id', toValidUuid(branchId))
          .is('deleted_at', null)
          .order('work_date', { ascending: false })
          .range(from, to);
        if (updatedAfter) query = query.gt('updated_at', updatedAfter);
        return query;
      });
      return data.map((row: any): DailyWorkerPayrollRecord => ({
        id: row.id,
        accountId: row.account_id,
        businessId: row.business_id,
        branchId: row.branch_id,
        staffId: row.staff_id || '',
        projectId: row.project_id,
        workDate: row.work_date,
        workerName: row.worker_name,
        tradeRole: row.trade_role,
        daysWorked: Number(row.days_worked || 0),
        overtimeHours: Number(row.overtime_hours || 0),
        dailyRateDzd: Number(row.daily_rate_dzd || 0),
        totalGrossDzd: Number(row.total_gross_dzd || 0),
        cacobatphDeclared: Boolean(row.cacobatph_declared),
        paidStatus: row.paid_status,
        version: row.version != null ? Number(row.version) : undefined,
        createdAt: row.created_at,
      }));
    } catch (err) {
      reportFetchFailure('contractorService', 'btp_daily_worker_payrolls', err);
      return [];
    }
  },

  async upsertDailyWorkerPayroll(item: DailyWorkerPayrollRecord): Promise<boolean> {
    const trace = buildTraceEnvelope({
      accountId: item.accountId,
      businessId: item.businessId,
      branchId: item.branchId,
      staffId: item.staffId,
    });
    const payload = {
      id: toValidUuid(item.id),
      ...trace,
      project_id: toValidUuid(item.projectId),
      work_date: item.workDate,
      worker_name: item.workerName,
      trade_role: item.tradeRole,
      days_worked: Number(item.daysWorked || 0),
      overtime_hours: Number(item.overtimeHours || 0),
      daily_rate_dzd: Number(item.dailyRateDzd || 0),
      total_gross_dzd: Number(item.totalGrossDzd || 0),
      cacobatph_declared: Boolean(item.cacobatphDeclared),
      paid_status: item.paidStatus,
    };
    const res = await syncCoordinator.mutateOrQueueUpsert('btp_daily_worker_payrolls', payload, {
      expectedVersion: item.version,
      entityType: 'DailyWorkerPayrollRecord',
      entityLabel: item.workerName,
      localData: payload,
    });
    return res.success;
  },

  async fetchPlanningTasks(branchId: string, updatedAfter?: string | null): Promise<SitePlanningTask[]> {
    const client = getSupabaseClient();
    if (!client) return [];
    try {
      const data = await fetchAllPages<any>((from, to) => {
        let query = (client as any)
          .from('btp_planning_tasks')
          .select('*')
          .eq('branch_id', toValidUuid(branchId))
          .is('deleted_at', null)
          .order('start_date', { ascending: true })
          .range(from, to);
        if (updatedAfter) query = query.gt('updated_at', updatedAfter);
        return query;
      });
      return data.map((row: any): SitePlanningTask => ({
        id: row.id,
        accountId: row.account_id,
        businessId: row.business_id,
        branchId: row.branch_id,
        staffId: row.staff_id || '',
        projectId: row.project_id,
        lotCode: row.lot_code,
        taskName: row.task_name,
        startDate: row.start_date,
        endDate: row.end_date,
        progressPercent: Number(row.progress_percent || 0),
        milestoneCritical: Boolean(row.milestone_critical),
        photoPath: row.photo_path || undefined,
        status: row.status,
        version: row.version != null ? Number(row.version) : undefined,
        createdAt: row.created_at,
      }));
    } catch (err) {
      reportFetchFailure('contractorService', 'btp_planning_tasks', err);
      return [];
    }
  },

  async upsertPlanningTask(item: SitePlanningTask): Promise<boolean> {
    const trace = buildTraceEnvelope({
      accountId: item.accountId,
      businessId: item.businessId,
      branchId: item.branchId,
      staffId: item.staffId,
    });
    const payload = {
      id: toValidUuid(item.id),
      ...trace,
      project_id: toValidUuid(item.projectId),
      lot_code: item.lotCode,
      task_name: item.taskName,
      start_date: item.startDate,
      end_date: item.endDate,
      progress_percent: Number(item.progressPercent || 0),
      milestone_critical: Boolean(item.milestoneCritical),
      photo_path: item.photoPath || null,
      status: item.status,
    };
    const res = await syncCoordinator.mutateOrQueueUpsert('btp_planning_tasks', payload, {
      expectedVersion: item.version,
      entityType: 'SitePlanningTask',
      entityLabel: item.taskName,
      localData: payload,
    });
    return res.success;
  },

  async fetchSafetyIncidents(branchId: string, updatedAfter?: string | null): Promise<SafetyIncidentRecord[]> {
    const client = getSupabaseClient();
    if (!client) return [];
    try {
      const data = await fetchAllPages<any>((from, to) => {
        let query = (client as any)
          .from('btp_safety_incidents')
          .select('*')
          .eq('branch_id', toValidUuid(branchId))
          .is('deleted_at', null)
          .order('incident_date', { ascending: false })
          .range(from, to);
        if (updatedAfter) query = query.gt('updated_at', updatedAfter);
        return query;
      });
      return data.map((row: any): SafetyIncidentRecord => ({
        id: row.id,
        accountId: row.account_id,
        businessId: row.business_id,
        branchId: row.branch_id,
        staffId: row.staff_id || '',
        projectId: row.project_id,
        incidentDate: row.incident_date,
        severity: row.severity,
        description: row.description,
        correctiveAction: row.corrective_action || undefined,
        status: row.status || 'Open',
        injuryCount: Number(row.injury_count || 0),
        siteZone: row.site_zone || undefined,
        photoPath: row.photo_path || undefined,
        reportedByName: row.reported_by_name || undefined,
        version: row.version != null ? Number(row.version) : undefined,
        createdAt: row.created_at,
      }));
    } catch (err) {
      reportFetchFailure('contractorService', 'btp_safety_incidents', err);
      return [];
    }
  },

  async upsertSafetyIncident(item: SafetyIncidentRecord): Promise<boolean> {
    const trace = buildTraceEnvelope({
      accountId: item.accountId,
      businessId: item.businessId,
      branchId: item.branchId,
      staffId: item.staffId,
    });
    const payload = {
      id: toValidUuid(item.id),
      ...trace,
      project_id: toValidUuid(item.projectId),
      incident_date: item.incidentDate,
      severity: item.severity,
      description: item.description,
      corrective_action: item.correctiveAction || null,
      status: item.status,
      injury_count: Number(item.injuryCount || 0),
      site_zone: item.siteZone || null,
      photo_path: item.photoPath || null,
      reported_by_name: item.reportedByName || null,
    };
    const res = await syncCoordinator.mutateOrQueueUpsert('btp_safety_incidents', payload, {
      expectedVersion: item.version,
      entityType: 'SafetyIncidentRecord',
      entityLabel: item.description.slice(0, 40),
      localData: payload,
    });
    return res.success;
  },

  async fetchCacobatphDossiers(branchId: string, updatedAfter?: string | null): Promise<CacobatphDossierRecord[]> {
    const client = getSupabaseClient();
    if (!client) return [];
    try {
      const data = await fetchAllPages<any>((from, to) => {
        let query = (client as any)
          .from('btp_cacobatph_dossiers')
          .select('*')
          .eq('branch_id', toValidUuid(branchId))
          .is('deleted_at', null)
          .order('created_at', { ascending: false })
          .range(from, to);
        if (updatedAfter) query = query.gt('updated_at', updatedAfter);
        return query;
      });
      return data.map((row: any): CacobatphDossierRecord => ({
        id: row.id,
        accountId: row.account_id,
        businessId: row.business_id,
        branchId: row.branch_id,
        staffId: row.staff_id || '',
        projectId: row.project_id || '',
        periodLabel: row.period_label,
        startDate: row.start_date || '',
        endDate: row.end_date || '',
        stoppageHours: Number(row.stoppage_hours || 0),
        weatherCondition: row.weather_condition || 'Pluie / Orage',
        onmBulletinRef: row.onm_bulletin_ref || undefined,
        cacobatphCenter: row.cacobatph_center || 'CACOBATPH Alger',
        workersDeclared: Number(row.workers_declared || 0),
        workerNames: Array.isArray(row.worker_names_json) ? row.worker_names_json : [],
        totalTaxablePayrollDzd: Number(row.total_taxable_payroll_dzd || 0),
        contributionDueDzd: Number(row.contribution_due_dzd || 0),
        status: row.status,
        version: row.version != null ? Number(row.version) : undefined,
        createdAt: row.created_at,
      }));
    } catch (err) {
      reportFetchFailure('contractorService', 'btp_cacobatph_dossiers', err);
      return [];
    }
  },

  async upsertCacobatphDossier(item: CacobatphDossierRecord): Promise<boolean> {
    const trace = buildTraceEnvelope({
      accountId: item.accountId,
      businessId: item.businessId,
      branchId: item.branchId,
      staffId: item.staffId,
    });
    const payload = {
      id: toValidUuid(item.id),
      ...trace,
      project_id: item.projectId ? toValidUuid(item.projectId) : null,
      period_label: item.periodLabel,
      start_date: item.startDate || null,
      end_date: item.endDate || null,
      stoppage_hours: Number(item.stoppageHours || 0),
      weather_condition: item.weatherCondition,
      onm_bulletin_ref: item.onmBulletinRef || null,
      cacobatph_center: item.cacobatphCenter,
      workers_declared: Number(item.workersDeclared || item.workerNames.length),
      worker_names_json: item.workerNames || [],
      total_taxable_payroll_dzd: Number(item.totalTaxablePayrollDzd || 0),
      contribution_due_dzd: Number(item.contributionDueDzd || 0),
      status: item.status,
    };
    const res = await syncCoordinator.mutateOrQueueUpsert('btp_cacobatph_dossiers', payload, {
      expectedVersion: item.version,
      entityType: 'CacobatphDossierRecord',
      entityLabel: item.periodLabel,
      localData: payload,
    });
    return res.success;
  },

  async fetchQuickQuotes(branchId: string, updatedAfter?: string | null): Promise<ContractorQuickQuote[]> {
    const client = getSupabaseClient();
    if (!client) return [];
    try {
      const data = await fetchAllPages<any>((from, to) => {
        let query = (client as any)
          .from('btp_quick_quotes')
          .select('*')
          .eq('branch_id', toValidUuid(branchId))
          .is('deleted_at', null)
          .order('scheduled_date', { ascending: false })
          .range(from, to);
        if (updatedAfter) query = query.gt('updated_at', updatedAfter);
        return query;
      });
      return data.map((row: any): ContractorQuickQuote => ({
        id: row.id,
        accountId: row.account_id,
        businessId: row.business_id,
        branchId: row.branch_id,
        staffId: row.staff_id || '',
        crmPartyId: row.crm_party_id || undefined,
        projectId: row.project_id || undefined,
        quoteNumber: row.quote_number,
        tradeDomain: row.trade_domain,
        clientName: row.client_name,
        siteAddress: row.site_address,
        interventionSummary: row.intervention_summary,
        partsCostDzd: Number(row.parts_cost_dzd || 0),
        laborHours: Number(row.labor_hours || 0),
        hourlyRateDzd: Number(row.hourly_rate_dzd || 0),
        totalHtDzd: Number(row.total_ht_dzd || 0),
        tvaPercent: Number(row.tva_percent ?? 19),
        totalTtcDzd: Number(row.total_ttc_dzd || 0),
        status: row.status,
        technicianName: row.technician_name || undefined,
        scheduledDate: row.scheduled_date,
        version: row.version != null ? Number(row.version) : undefined,
        createdAt: row.created_at,
      }));
    } catch (err) {
      reportFetchFailure('contractorService', 'btp_quick_quotes', err);
      return [];
    }
  },

  async upsertQuickQuote(item: ContractorQuickQuote): Promise<boolean> {
    const trace = buildTraceEnvelope({
      accountId: item.accountId,
      businessId: item.businessId,
      branchId: item.branchId,
      staffId: item.staffId,
    });
    const payload = {
      id: toValidUuid(item.id),
      ...trace,
      project_id: item.projectId ? toValidUuid(item.projectId) : null,
      quote_number: item.quoteNumber,
      trade_domain: item.tradeDomain,
      client_name: item.clientName,
      site_address: item.siteAddress,
      intervention_summary: item.interventionSummary,
      parts_cost_dzd: Number(item.partsCostDzd || 0),
      labor_hours: Number(item.laborHours || 0),
      hourly_rate_dzd: Number(item.hourlyRateDzd || 0),
      total_ht_dzd: Number(item.totalHtDzd || 0),
      tva_percent: Number(item.tvaPercent ?? 19),
      total_ttc_dzd: Number(item.totalTtcDzd || 0),
      status: item.status,
      technician_name: item.technicianName || null,
      scheduled_date: item.scheduledDate,
    };
    const res = await syncCoordinator.mutateOrQueueUpsert('btp_quick_quotes', payload, {
      expectedVersion: item.version,
      entityType: 'ContractorQuickQuote',
      entityLabel: item.quoteNumber,
      localData: payload,
    });
    return res.success;
  },

  async deleteProject(id: string, deletedByStaffId?: string): Promise<boolean> {
    const res = await syncCoordinator.softDeleteRow('btp_projects', id, deletedByStaffId);
    return res.success;
  },

  async deleteBoqItem(id: string, deletedByStaffId?: string): Promise<boolean> {
    const res = await syncCoordinator.softDeleteRow('btp_boq_items', id, deletedByStaffId);
    return res.success;
  },

  async deleteDailyLog(id: string, deletedByStaffId?: string): Promise<boolean> {
    const res = await syncCoordinator.softDeleteRow('btp_daily_logs', id, deletedByStaffId);
    return res.success;
  },

  async deleteDgp(id: string, deletedByStaffId?: string): Promise<boolean> {
    const res = await syncCoordinator.softDeleteRow('btp_decomptes', id, deletedByStaffId);
    return res.success;
  },

  async deleteServiceOrder(id: string, deletedByStaffId?: string): Promise<boolean> {
    const res = await syncCoordinator.softDeleteRow('btp_daily_logs', `os_${id}`, deletedByStaffId);
    return res.success;
  },

  async deleteConcretePour(id: string, deletedByStaffId?: string): Promise<boolean> {
    const res = await syncCoordinator.softDeleteRow('btp_concrete_pours', id, deletedByStaffId);
    return res.success;
  },

  async deleteSubcontractor(id: string, deletedByStaffId?: string): Promise<boolean> {
    const res = await syncCoordinator.softDeleteRow('btp_subcontractors', id, deletedByStaffId);
    return res.success;
  },

  async deleteEquipmentLog(id: string, deletedByStaffId?: string): Promise<boolean> {
    const res = await syncCoordinator.softDeleteRow('btp_equipment', id, deletedByStaffId);
    return res.success;
  },

  async deleteCaisseExpense(id: string, deletedByStaffId?: string): Promise<boolean> {
    const res = await syncCoordinator.softDeleteRow('btp_materials', `exp_${id}`, deletedByStaffId);
    return res.success;
  },

  async deleteAvenant(id: string, deletedByStaffId?: string): Promise<boolean> {
    const res = await syncCoordinator.softDeleteRow('btp_avenants', id, deletedByStaffId);
    return res.success;
  },

  async deleteTender(id: string, deletedByStaffId?: string): Promise<boolean> {
    const res = await syncCoordinator.softDeleteRow('btp_tenders', id, deletedByStaffId);
    return res.success;
  },

  async deleteBankGuarantee(id: string, deletedByStaffId?: string): Promise<boolean> {
    const res = await syncCoordinator.softDeleteRow('btp_bank_guarantees', id, deletedByStaffId);
    return res.success;
  },

  async deleteMaterialRequisition(id: string, deletedByStaffId?: string): Promise<boolean> {
    const res = await syncCoordinator.softDeleteRow('btp_material_requisitions', id, deletedByStaffId);
    return res.success;
  },

  async deleteSiteMaterial(id: string, deletedByStaffId?: string): Promise<boolean> {
    const res = await syncCoordinator.softDeleteRow('btp_materials', id, deletedByStaffId);
    return res.success;
  },

  async deleteSubcontractorStatement(id: string, deletedByStaffId?: string): Promise<boolean> {
    const res = await syncCoordinator.softDeleteRow('btp_subcontract_claims', id, deletedByStaffId);
    return res.success;
  },

  async deleteDailyWorkerPayroll(id: string, deletedByStaffId?: string): Promise<boolean> {
    const res = await syncCoordinator.softDeleteRow('btp_daily_worker_payrolls', id, deletedByStaffId);
    return res.success;
  },

  async deletePlanningTask(id: string, deletedByStaffId?: string): Promise<boolean> {
    const res = await syncCoordinator.softDeleteRow('btp_planning_tasks', id, deletedByStaffId);
    return res.success;
  },

  async deleteSafetyIncident(id: string, deletedByStaffId?: string): Promise<boolean> {
    const res = await syncCoordinator.softDeleteRow('btp_safety_incidents', id, deletedByStaffId);
    return res.success;
  },

  async deleteCacobatphDossier(id: string, deletedByStaffId?: string): Promise<boolean> {
    const res = await syncCoordinator.softDeleteRow('btp_cacobatph_dossiers', id, deletedByStaffId);
    return res.success;
  },

  async deleteQuickQuote(id: string, deletedByStaffId?: string): Promise<boolean> {
    const res = await syncCoordinator.softDeleteRow('btp_quick_quotes', id, deletedByStaffId);
    return res.success;
  },
};
