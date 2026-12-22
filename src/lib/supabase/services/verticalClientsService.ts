import { getSupabaseClient, toValidUuid } from '../client';
import { fetchAllPages } from '../pagination';
import { buildTraceEnvelope, syncCoordinator } from '../syncCoordinator';
import { isEffectiveOnline } from '../syncStatusStore';
import type {
  CrmLifecycleStage,
  CrmRfmTier,
  VerticalClientRecord,
} from '../../../types/index';

export type VerticalClientTableName =
  | 'pos_customers'
  | 'salon_clients'
  | 're_clients'
  | 'pm_clients'
  | 'legal_clients'
  | 'garage_clients'
  | 'logistics_clients'
  | 'mfg_clients'
  | 'contractor_clients'
  | 'agri_clients';

const CACHE_KEY = 'atrium_vertical_clients_v1';

function readLocalClientsCache(): Record<string, VerticalClientRecord[]> {
  if (typeof window === 'undefined' || !window.localStorage) return {};
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (err) {
    void err;
    return {};
  }
}

function writeLocalClientsCache(map: Record<string, VerticalClientRecord[]>): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(map));
  } catch (err) {
    void err;
  }
}

function cacheBucketKey(table: VerticalClientTableName, businessId: string): string {
  return `${table}::${businessId}`;
}

export function getCachedVerticalClients(
  table: VerticalClientTableName,
  businessId: string
): VerticalClientRecord[] {
  const all = readLocalClientsCache();
  return (all[cacheBucketKey(table, businessId)] || []).filter((r) => !r.deletedAt);
}

export function setCachedVerticalClients(
  table: VerticalClientTableName,
  businessId: string,
  records: VerticalClientRecord[]
): void {
  const all = readLocalClientsCache();
  all[cacheBucketKey(table, businessId)] = records;
  writeLocalClientsCache(all);
}

function mapDbRowToVerticalClient(
  table: VerticalClientTableName,
  row: Record<string, any>
): VerticalClientRecord {
  const isPm = table === 'pm_clients';
  const fullName = String(row.full_name || row.name || '');
  const balanceCentimes =
    row.balance_centimes != null
      ? Number(row.balance_centimes)
      : row.cod_held_centimes != null
        ? Number(row.cod_held_centimes)
        : row.credit_balance_dzd != null
          ? Math.round(Number(row.credit_balance_dzd) * 100)
          : row.balance != null
            ? Math.round(Number(row.balance) * 100)
            : table === 'salon_clients'
              ? 0
              : row.total_spent != null
                ? Math.round(Number(row.total_spent) * 100)
                : 0;

  const clientRole = String(
    row.client_role ||
      row.client_type ||
      row.client_kind ||
      row.vip_tier ||
      'Standard'
  );

  const meta: Record<string, string | number | boolean | undefined> = {};
  const metaKeys = [
    'client_type',
    'hair_type',
    'hair_length',
    'scalp_condition',
    'patch_test_date',
    'preferred_drink',
    'color_formulas',
    'last_visit_date',
    'hair_skin_notes',
    'color_formula',
    'total_visits',
    'total_spent',
    'allergies',
    'skin_type',
    'preferred_stylist',
    'vip_tier',
    'nin',
    'budget_dzd',
    'preferred_wilaya',
    'financing_mode',
    'contact_person',
    'wilaya',
    'retainer_monthly_dzd',
    'conflict_check_status',
    'cnas_number',
    'driver_license_no',
    'insurance_company',
    'insurance_policy_no',
    'commune',
    'store_url',
    'cod_fee_percent',
    'return_fee_dzd',
    'settlement_rib',
    'ccp_account',
    'incoterm',
    'quality_tier',
    'agrement_number',
    'cacobatph_number',
    'retention_rate_percent',
    'carte_fellah_no',
    'sanitary_agrement_no',
    'cold_storage_pref',
  ];
  for (const k of metaKeys) {
    if (row[k] !== undefined && row[k] !== null) {
      meta[k] = row[k];
    }
  }

  return {
    id: String(row.id),
    accountId: String(row.account_id || row.tenant_id || ''),
    businessId: String(row.business_id || row.facility_id || ''),
    branchId: String(row.branch_id || row.facility_id || ''),
    fullName,
    clientRole,
    phone: row.phone || undefined,
    email: row.email || undefined,
    wilayaCode: row.wilaya_code || row.preferred_wilaya || row.wilaya || undefined,
    address: row.address || undefined,
    nif: row.nif || row.tax_id || undefined,
    rc: row.rc || row.rc_number || undefined,
    nis: row.nis || row.nis_number || undefined,
    ai: row.ai || row.ai_number || undefined,
    balanceCentimes,
    creditLimitCentimes:
      row.credit_limit_centimes != null
        ? Number(row.credit_limit_centimes)
        : row.credit_limit_dzd != null
          ? Math.round(Number(row.credit_limit_dzd) * 100)
          : undefined,
    loyaltyPoints: row.loyalty_points != null ? Number(row.loyalty_points) : 0,
    lifecycleStage: (row.lifecycle_stage || 'customer') as CrmLifecycleStage,
    rfmTier: (row.rfm_tier || 'new') as CrmRfmTier,
    crmPartyId: row.crm_party_id || undefined,
    cardToken: row.card_token || undefined,
    barcodeValue: row.barcode_value || undefined,
    nfcUid: row.nfc_uid || undefined,
    tags: Array.isArray(row.tags) ? row.tags : [],
    notes: row.notes || undefined,
    meta,
    version: row.version != null ? Number(row.version) : 1,
    createdAt: row.created_at || new Date().toISOString(),
    updatedAt: row.updated_at || row.created_at || new Date().toISOString(),
    deletedAt: row.deleted_at || undefined,
    ...(isPm ? {} : {}),
  };
}

function buildDbPayloadForVerticalClient(
  table: VerticalClientTableName,
  rec: VerticalClientRecord,
  staffId?: string
): Record<string, any> {
  const trace = buildTraceEnvelope({
    accountId: rec.accountId,
    businessId: rec.businessId,
    branchId: rec.branchId || rec.businessId,
    staffId,
  });
  const nowIso = new Date().toISOString();

  if (table === 'pm_clients') {
    return {
      id: toValidUuid(rec.id),
      tenant_id: trace.account_id,
      facility_id: toValidUuid(rec.branchId || rec.businessId),
      name: rec.fullName.trim(),
      contact_person: String(rec.meta.contact_person || rec.fullName).trim(),
      email: rec.email || '',
      phone: rec.phone || '',
      wilaya: String(rec.meta.wilaya || rec.wilayaCode || '16 - Alger'),
      address: rec.address || null,
      is_active: rec.lifecycleStage !== 'churned',
      nif: rec.nif || null,
      rc_number: rec.rc || null,
      nis: rec.nis || null,
      ai_number: rec.ai || null,
      retainer_monthly_dzd: Number(rec.meta.retainer_monthly_dzd || 0),
      crm_party_id: rec.crmPartyId ? toValidUuid(rec.crmPartyId) : null,
      card_token: rec.cardToken || null,
      barcode_value: rec.barcodeValue || null,
      nfc_uid: rec.nfcUid || null,
      lifecycle_stage: rec.lifecycleStage,
      rfm_tier: rec.rfmTier,
      tags: rec.tags || [],
    };
  }

  const common = {
    id: toValidUuid(rec.id),
    account_id: trace.account_id,
    business_id: toValidUuid(rec.businessId),
    branch_id: toValidUuid(rec.branchId || rec.businessId),
    staff_id: trace.staff_id,
    updated_by_staff_id: trace.updated_by_staff_id,
    device_id: trace.device_id,
    full_name: rec.fullName.trim(),
    phone: rec.phone || null,
    email: rec.email || null,
    crm_party_id: rec.crmPartyId ? toValidUuid(rec.crmPartyId) : null,
    card_token: rec.cardToken || null,
    barcode_value: rec.barcodeValue || null,
    nfc_uid: rec.nfcUid || null,
    lifecycle_stage: rec.lifecycleStage,
    rfm_tier: rec.rfmTier,
    tags: rec.tags || [],
    updated_at: nowIso,
  };

  switch (table) {
    case 'pos_customers':
      return {
        ...common,
        loyalty_points: Math.round(rec.loyaltyPoints || 0),
        credit_balance_dzd: Number((rec.balanceCentimes / 100).toFixed(2)),
        credit_limit_dzd: Number(((rec.creditLimitCentimes || 0) / 100).toFixed(2)),
        tax_id: rec.nif || null,
        wilaya_code: rec.wilayaCode || null,
        notes: rec.notes || null,
      };
    case 'salon_clients':
      return {
        ...common,
        client_type:
          rec.meta.client_type ||
          (rec.clientRole?.toLowerCase() === 'vip'
            ? 'vip'
            : rec.clientRole?.toLowerCase() === 'walkin'
              ? 'walkin'
              : 'regular'),
        hair_type: rec.meta.hair_type || null,
        hair_length: rec.meta.hair_length || null,
        scalp_condition: rec.meta.scalp_condition || null,
        allergies: rec.meta.allergies || null,
        patch_test_date: rec.meta.patch_test_date || null,
        preferred_stylist: rec.meta.preferred_stylist || null,
        preferred_drink: rec.meta.preferred_drink || null,
        skin_type: rec.meta.skin_type || null,
        vip_tier: rec.clientRole || 'Standard',
        hair_skin_notes: rec.meta.hair_skin_notes || null,
        color_formula: rec.meta.color_formula || null,
        color_formulas: Array.isArray(rec.meta.color_formulas) ? rec.meta.color_formulas : [],
        loyalty_points: Math.round(rec.loyaltyPoints || 0),
        balance: Number((rec.balanceCentimes / 100).toFixed(2)),
        total_visits: Number(rec.meta.total_visits || 0),
        total_spent: Number(rec.meta.total_spent || 0),
        last_visit_date: rec.meta.last_visit_date || null,
        notes: rec.notes || null,
      };
    case 're_clients':
      return {
        ...common,
        client_type: rec.clientRole || 'Buyer',
        nin: rec.meta.nin || null,
        budget_dzd: Number(rec.meta.budget_dzd || 0),
        preferred_wilaya: rec.wilayaCode || null,
        financing_mode: rec.meta.financing_mode || null,
        notes: rec.notes || null,
      };
    case 'legal_clients':
      return {
        ...common,
        client_kind: rec.clientRole === 'Corporate' ? 'Corporate' : 'Individual',
        nif: rec.nif || null,
        rc_number: rec.rc || null,
        nis_number: rec.nis || null,
        ai_number: rec.ai || null,
        cnas_number: rec.meta.cnas_number || null,
        address: rec.address || null,
        escrow_balance_dzd: Number((rec.balanceCentimes / 100).toFixed(2)),
        conflict_check_status: rec.meta.conflict_check_status || 'clear',
      };
    case 'garage_clients':
      return {
        ...common,
        client_role: rec.clientRole || 'Individual',
        wilaya_code: rec.wilayaCode || null,
        address: rec.address || null,
        nif: rec.nif || null,
        rc: rec.rc || null,
        nis: rec.nis || null,
        ai: rec.ai || null,
        driver_license_no: rec.meta.driver_license_no || null,
        insurance_company: rec.meta.insurance_company || null,
        insurance_policy_no: rec.meta.insurance_policy_no || null,
        credit_limit_centimes: Math.round(rec.creditLimitCentimes || 0),
        balance_centimes: Math.round(rec.balanceCentimes || 0),
        notes: rec.notes || null,
      };
    case 'logistics_clients':
      return {
        ...common,
        client_role: rec.clientRole || 'Merchant',
        wilaya_code: rec.wilayaCode || null,
        commune: rec.meta.commune || null,
        address: rec.address || null,
        store_url: rec.meta.store_url || null,
        cod_fee_percent: Number(rec.meta.cod_fee_percent || 1.5),
        return_fee_dzd: Number(rec.meta.return_fee_dzd || 200),
        settlement_rib: rec.meta.settlement_rib || null,
        ccp_account: rec.meta.ccp_account || null,
        cod_held_centimes: Math.round(rec.balanceCentimes || 0),
        notes: rec.notes || null,
      };
    case 'mfg_clients':
      return {
        ...common,
        client_role: rec.clientRole || 'Distributor',
        wilaya_code: rec.wilayaCode || null,
        address: rec.address || null,
        nif: rec.nif || null,
        rc: rec.rc || null,
        nis: rec.nis || null,
        ai: rec.ai || null,
        incoterm: rec.meta.incoterm || 'EXW',
        quality_tier: rec.meta.quality_tier || 'Standard',
        credit_limit_centimes: Math.round(rec.creditLimitCentimes || 0),
        balance_centimes: Math.round(rec.balanceCentimes || 0),
        notes: rec.notes || null,
      };
    case 'contractor_clients':
      return {
        ...common,
        client_role: rec.clientRole || 'MaitreOuvragePublic',
        wilaya_code: rec.wilayaCode || null,
        address: rec.address || null,
        nif: rec.nif || null,
        rc: rec.rc || null,
        nis: rec.nis || null,
        ai: rec.ai || null,
        agrement_number: rec.meta.agrement_number || null,
        cnas_number: rec.meta.cnas_number || null,
        cacobatph_number: rec.meta.cacobatph_number || null,
        retention_rate_percent: Number(rec.meta.retention_rate_percent || 5),
        balance_centimes: Math.round(rec.balanceCentimes || 0),
        notes: rec.notes || null,
      };
    case 'agri_clients':
      return {
        ...common,
        client_role: rec.clientRole || 'Grossiste',
        wilaya_code: rec.wilayaCode || null,
        address: rec.address || null,
        carte_fellah_no: rec.meta.carte_fellah_no || null,
        sanitary_agrement_no: rec.meta.sanitary_agrement_no || null,
        nif: rec.nif || null,
        rc: rec.rc || null,
        cold_storage_pref: rec.meta.cold_storage_pref || null,
        balance_centimes: Math.round(rec.balanceCentimes || 0),
        notes: rec.notes || null,
      };
  }
}

export const verticalClientsService = {
  async fetchClients(
    table: VerticalClientTableName,
    businessId: string,
    branchId?: string
  ): Promise<VerticalClientRecord[]> {
    const cached = getCachedVerticalClients(table, businessId);
    const client = getSupabaseClient();
    if (!client) return cached;

    try {
      const bizUuid = toValidUuid(branchId && table === 'pm_clients' ? branchId : businessId);
      const filterCol = table === 'pm_clients' ? 'facility_id' : 'business_id';
      const rows = await fetchAllPages<any>((from, to) => {
        let query = (client as any)
          .from(table)
          .select('*')
          .eq(filterCol, bizUuid);
        if (table !== 'pm_clients') {
          query = query.is('deleted_at', null);
        }
        return query.order('created_at', { ascending: false }).range(from, to);
      });
      const mapped = rows.map((r) => mapDbRowToVerticalClient(table, r));
      if (mapped.length > 0 || isEffectiveOnline()) {
        setCachedVerticalClients(table, businessId, mapped);
        return mapped;
      }
      return cached;
    } catch (err) {
      void err;
      return cached;
    }
  },

  async upsertClient(
    table: VerticalClientTableName,
    record: VerticalClientRecord,
    staffId?: string
  ): Promise<{ success: boolean; record: VerticalClientRecord }> {
    const updated: VerticalClientRecord = {
      ...record,
      updatedAt: new Date().toISOString(),
    };
    const existing = getCachedVerticalClients(table, record.businessId);
    const idx = existing.findIndex((r) => r.id === updated.id);
    const nextList =
      idx >= 0
        ? existing.map((r) => (r.id === updated.id ? updated : r))
        : [updated, ...existing];
    setCachedVerticalClients(table, record.businessId, nextList);

    const payload = buildDbPayloadForVerticalClient(table, updated, staffId);
    const res = await syncCoordinator.mutateOrQueueUpsert(table, payload, {
      expectedVersion: table === 'pm_clients' ? undefined : updated.version,
      entityType: table,
      entityLabel: updated.fullName,
      localData: payload,
    });
    return { success: res.success, record: updated };
  },

  async deleteClient(
    table: VerticalClientTableName,
    record: VerticalClientRecord,
    staffId?: string
  ): Promise<boolean> {
    const existing = getCachedVerticalClients(table, record.businessId);
    setCachedVerticalClients(
      table,
      record.businessId,
      existing.filter((r) => r.id !== record.id)
    );
    const res = await syncCoordinator.softDeleteRow(
      table,
      toValidUuid(record.id),
      staffId || null
    );
    return res.success;
  },
};
