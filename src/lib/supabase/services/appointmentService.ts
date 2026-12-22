import { getSupabaseClient, toValidUuid } from '../client';
import { fetchAllPages } from '../pagination';
import { mapAppointmentFromDb } from '../mappers';
import { buildTraceEnvelope, getActiveDeviceId, syncCoordinator } from '../syncCoordinator';
import { normalizeSalonMemberRecord } from '../../../utils/appointmentDepth';
import type {
  Appointment,
  AppointmentStatus,
  Member,
  Sale,
  SalonChairStation,
  SalonConsentForm,
  SalonGiftCard,
  SalonHammamSession,
  SalonLoyaltyEntry,
  SalonPrepaidPackage,
  SalonWorkstation,
  ServiceItem,
  StylistPayout,
  StylistScheduleConfig,
} from '../../../types/index';

export const mapSalonServiceFromDb = (row: any): ServiceItem => ({
  id: row.id,
  facilityId: row.branch_id,
  accountId: row.account_id,
  businessId: row.business_id,
  branchId: row.branch_id,
  staffId: row.staff_id || undefined,
  name: row.name,
  category: (row.category || 'Hair') as ServiceItem['category'],
  durationMinutes: Number(row.duration_minutes || 45),
  price: Number(row.price_dzd || 0),
  commissionRate: Number(row.commission_percent || 40),
  bufferMinutes: row.buffer_minutes != null ? Number(row.buffer_minutes) : undefined,
  costPrice: row.cost_price_centimes != null ? Number(row.cost_price_centimes) / 100 : undefined,
  consumables: Array.isArray(row.consumables) ? row.consumables : [],
  allergyKeywords: Array.isArray(row.allergy_keywords) ? row.allergy_keywords : [],
  requiresConsent: Boolean(row.requires_consent),
  description: row.description || undefined,
  colorCode: row.color_code || undefined,
  isActive: row.is_active ?? true,
  version: row.version != null ? Number(row.version) : undefined,
});

export const mapSalonWorkstationFromDb = (row: any): SalonWorkstation => ({
  id: row.id,
  accountId: row.account_id || undefined,
  businessId: row.business_id || undefined,
  branchId: row.branch_id || undefined,
  name: row.name,
  type: (row.zone || 'StylingChair') as SalonWorkstation['type'],
  assignedStaffName: row.assigned_stylist_name || undefined,
  isAvailable: row.status !== 'Occupied',
  version: row.version != null ? Number(row.version) : undefined,
});

export const mapStylistPayoutFromDb = (row: any): StylistPayout => {
  const [periodStart = '', periodEnd = ''] = String(row.period_label || '').split('..');
  const commissionAmount = Number(row.commission_amount_dzd || 0);
  const retailCommissionAmount = Number(row.retail_commission_amount_dzd || 0);
  const manualAdjustmentDzd = Number(row.manual_adjustment_dzd || 0);
  const computedTotal = Math.max(0, commissionAmount + retailCommissionAmount + manualAdjustmentDzd);
  return {
    id: row.id,
    accountId: row.account_id,
    businessId: row.business_id,
    branchId: row.branch_id,
    staffId: row.stylist_id || '',
    staffName: row.stylist_name,
    periodStart,
    periodEnd: periodEnd || periodStart,
    totalServicesCount: Number(row.services_count || 0),
    totalServiceRevenue: Number(row.gross_revenue_dzd || 0),
    commissionRate: Number(row.commission_rate || 40),
    commissionAmount,
    retailSalesCount: Number(row.retail_sales_count || 0),
    retailSalesRevenue: Number(row.retail_sales_revenue_dzd || 0),
    retailCommissionAmount,
    retailCommissionRate:
      row.retail_commission_rate != null ? Number(row.retail_commission_rate) : undefined,
    manualAdjustmentDzd,
    totalPayout: row.total_payout_dzd != null ? Number(row.total_payout_dzd) : computedTotal,
    status: row.status || 'Pending',
    paymentMethod: row.payment_method || undefined,
    paidAt: row.paid_at || undefined,
    notes: row.notes || undefined,
    paymentId: row.payment_id || undefined,
    payrollRunId: row.payroll_run_id || undefined,
    version: row.version != null ? Number(row.version) : undefined,
  };
};

export const mapSalonClientFromDb = (row: any): Member => {
  const allergiesArr = Array.isArray(row.allergies)
    ? row.allergies
    : typeof row.allergies === 'string' && row.allergies.trim()
      ? row.allergies
          .split(',')
          .map((s: string) => s.trim())
          .filter(Boolean)
      : [];
  const rawFormulas = Array.isArray(row.color_formulas) ? row.color_formulas : [];
  const colorFormulas =
    rawFormulas.length > 0
      ? rawFormulas
      : row.color_formula
        ? [
            {
              id: `legacy_${row.id}`,
              date: (row.updated_at || row.created_at || new Date().toISOString()).slice(0, 10),
              formula: String(row.color_formula),
              stylist: row.preferred_stylist || '',
            },
          ]
        : [];
  const clientTypeRaw = String(row.client_type || '').toLowerCase();
  const vipTierRaw = String(row.vip_tier || '').toLowerCase();
  const clientType: Member['clientType'] =
    clientTypeRaw === 'walkin'
      ? 'walkin'
      : clientTypeRaw === 'vip' || vipTierRaw === 'vip'
        ? 'vip'
        : 'regular';

  return normalizeSalonMemberRecord({
    id: row.id,
    accountId: row.account_id,
    businessId: row.business_id || undefined,
    branchId: row.branch_id,
    staffId: row.staff_id || undefined,
    tenantId: row.account_id,
    facilityId: row.branch_id,
    fullName: row.full_name,
    email: row.email || '',
    phoneNumber: row.phone || '',
    cardId: row.card_token || row.barcode_value || undefined,
    nfcUid: row.nfc_uid || undefined,
    crmPartyId: row.crm_party_id || undefined,
    status: 'Active',
    startDate: (row.created_at || new Date().toISOString()).split('T')[0],
    expirationDate: '2099-12-31',
    remainingSessions: 0,
    gender: 'Female',
    notes: row.notes || row.hair_skin_notes || undefined,
    balance: row.balance != null ? Number(row.balance) : 0,
    lastVisitDate: row.last_visit_date || undefined,
    clientType,
    segmentData: {
      hairType: row.hair_type || '',
      hairLength: row.hair_length || '',
      scalpCondition: row.scalp_condition || row.skin_type || '',
      allergies: allergiesArr,
      patchTestDate: row.patch_test_date || '',
      preferredStylistName: row.preferred_stylist || '',
      preferredDrink: row.preferred_drink || '',
      colorFormulas,
      loyaltyPoints: Number(row.loyalty_points || 0),
      totalVisits: Number(row.total_visits || 0),
      lifetimeSpent: Number(row.total_spent || 0),
      lastVisitDate: row.last_visit_date || undefined,
      isVip: clientType === 'vip',
      isWalkIn: clientType === 'walkin',
      clientType,
    },
    version: row.version != null ? Number(row.version) : undefined,
    deletedAt: row.deleted_at || undefined,
    createdAt: row.created_at || new Date().toISOString(),
    updatedAt: row.updated_at || row.created_at || new Date().toISOString(),
  });
};

export const mapSalonSaleFromDb = (row: any): Sale => {
  const items = Array.isArray(row.salon_sale_items)
    ? row.salon_sale_items.map((it: any) => ({
        productId: it.item_ref_id || '',
        productName: it.item_name || 'Salon Item',
        quantity: Number(it.quantity || 1),
        unitPrice: Number(it.unit_price || 0),
        totalPrice: Number(it.total_price || 0),
      }))
    : [];
  return {
    id: row.id,
    accountId: row.account_id,
    businessId: row.business_id || undefined,
    branchId: row.branch_id,
    staffId: row.stylist_id || row.staff_id || undefined,
    tenantId: row.account_id,
    facilityId: row.branch_id,
    memberId: row.client_id || undefined,
    memberName: row.client_name || undefined,
    subtotal: row.subtotal != null ? Number(row.subtotal) : Number(row.total_amount || 0),
    discountAmount: Number(row.discount_amount || 0),
    taxAmount: Number(row.tax_amount || 0),
    tipAmount: row.tip_centimes != null ? Number(row.tip_centimes) / 100 : undefined,
    totalAmount: Number(row.total_amount || 0),
    paymentMethod: (row.payment_method || 'Cash') as Sale['paymentMethod'],
    status: (row.status || 'Completed') as Sale['status'],
    cashierName: row.stylist_name || undefined,
    items,
    notes: row.notes || undefined,
    source: row.source_type || 'salon_checkout',
    stylistId: row.stylist_id || undefined,
    stylistName: row.stylist_name || undefined,
    appointmentId: row.appointment_id || undefined,
    hammamSessionId: row.hammam_session_id || undefined,
    voidReason: row.void_reason || undefined,
    voidedAt: row.voided_at || undefined,
    voidedByStaffId: row.voided_by_staff_id || undefined,
    version: row.version != null ? Number(row.version) : undefined,
    createdAt: row.sold_at || row.created_at || new Date().toISOString(),
  };
};

const CHAIR_META_PREFIX = '__atrium_chair__:';

function packChairMeta(
  clientName: string | undefined,
  meta: { partyId?: string; clientPhone?: string }
): string | null {
  const cleanName = (clientName || '').trim();
  const hasMeta = Boolean(meta.partyId || meta.clientPhone);
  if (!cleanName && !hasMeta) return null;
  if (!hasMeta) return cleanName;
  return `${CHAIR_META_PREFIX}${JSON.stringify({
    name: cleanName,
    ...(meta.partyId ? { partyId: meta.partyId } : {}),
    ...(meta.clientPhone ? { clientPhone: meta.clientPhone } : {}),
  })}`;
}

function unpackChairMeta(raw: string | null | undefined): {
  clientName?: string;
  partyId?: string;
  clientPhone?: string;
} {
  if (!raw) return {};
  if (raw.startsWith(CHAIR_META_PREFIX)) {
    try {
      const parsed = JSON.parse(raw.slice(CHAIR_META_PREFIX.length)) as {
        name?: string;
        partyId?: string;
        clientPhone?: string;
      };
      return {
        clientName: parsed.name || undefined,
        partyId: parsed.partyId || undefined,
        clientPhone: parsed.clientPhone || undefined,
      };
    } catch (err) {
      void err;
    }
  }
  return { clientName: raw || undefined };
}

export const mapChairStationFromDb = (row: any): SalonChairStation => {
  const priceCentimes =
    row.service_price_centimes != null ? Number(row.service_price_centimes) : undefined;
  const stage =
    row.stage === 'in_progress' || row.stage === 'completed' || row.stage === 'paid'
      ? row.stage
      : row.status === 'Occupied'
        ? 'in_progress'
        : row.status === 'Free'
          ? 'waiting'
          : 'completed';
  const decodedClient = unpackChairMeta(row.current_client_name);
  return {
    workstationId: row.id,
    workstationName: row.chair_number,
    currentStylistId: row.stylist_id || undefined,
    currentStylistName: row.stylist_name || '',
    currentAppointmentId: row.current_appointment_id || undefined,
    currentSaleId: row.current_sale_id || undefined,
    partyId: decodedClient.partyId,
    clientName: decodedClient.clientName,
    clientPhone: decodedClient.clientPhone,
    serviceName: row.current_service_name || undefined,
    servicePriceCentimes: priceCentimes,
    servicePriceDzd: priceCentimes != null ? priceCentimes / 100 : undefined,
    stage,
    startTime: row.started_at || undefined,
    version: row.version != null ? Number(row.version) : undefined,
  };
};

export const mapStylistScheduleFromDb = (r: any): StylistScheduleConfig => ({
  id: r.id,
  accountId: r.account_id,
  businessId: r.business_id,
  branchId: r.branch_id,
  staffId: r.staff_id,
  staffName: r.staff_name || '',
  salonClosingTime: r.salon_closing_time || '20:00',
  weeklyHours: r.weekly_hours || {},
  timeOffRanges: Array.isArray(r.time_off_ranges) ? r.time_off_ranges : [],
  version: r.version != null ? Number(r.version) : undefined,
  updatedAt: r.updated_at || undefined,
});

export const mapPrepaidPackageFromDb = (r: any): SalonPrepaidPackage => ({
  id: r.id,
  accountId: r.account_id,
  businessId: r.business_id,
  branchId: r.branch_id,
  clientId: r.client_id || '',
  clientName: r.client_name,
  packageName: r.package_name,
  serviceIds: Array.isArray(r.service_ids) ? r.service_ids : [],
  categoryFilter: r.category_filter || undefined,
  totalSessions: Number(r.total_sessions || 1),
  remainingSessions: Number(r.remaining_sessions || 0),
  priceCentimes: Number(r.price_centimes || 0),
  expiresAt: r.expires_at || undefined,
  paymentMethod: r.payment_method || undefined,
  saleId: r.sale_id || undefined,
  status: r.status || 'active',
  createdAt: r.created_at,
  version: r.version != null ? Number(r.version) : undefined,
});

export const mapGiftCardFromDb = (r: any): SalonGiftCard => ({
  id: r.id,
  accountId: r.account_id,
  businessId: r.business_id,
  branchId: r.branch_id,
  code: r.code,
  recipientName: r.recipient_name,
  recipientPhone: r.recipient_phone || undefined,
  purchaserName: r.purchaser_name || undefined,
  initialCentimes: Number(r.initial_centimes || 0),
  remainingCentimes: Number(r.remaining_centimes || 0),
  expiresAt: r.expires_at || undefined,
  paymentMethod: r.payment_method || undefined,
  saleId: r.sale_id || undefined,
  status: (r.status === 'voided' ? 'void' : r.status || 'active') as SalonGiftCard['status'],
  createdAt: r.created_at,
  version: r.version != null ? Number(r.version) : undefined,
});

export const mapLoyaltyEntryFromDb = (r: any): SalonLoyaltyEntry => ({
  id: r.id,
  accountId: r.account_id,
  businessId: r.business_id,
  branchId: r.branch_id,
  clientId: r.client_id,
  clientName: r.client_name || undefined,
  appointmentId: r.appointment_id || undefined,
  pointsDelta: Number(r.points_delta || 0),
  balanceAfter: Number(r.balance_after || 0),
  reason: r.reason,
  recordedAt: r.recorded_at,
  version: r.version != null ? Number(r.version) : undefined,
});

export const mapConsentFormFromDb = (r: any): SalonConsentForm => ({
  id: r.id,
  accountId: r.account_id,
  businessId: r.business_id,
  branchId: r.branch_id,
  clientId: r.client_id || '',
  clientName: r.client_name,
  appointmentId: r.appointment_id || undefined,
  serviceId: r.service_id || undefined,
  serviceName: r.service_name,
  protocolType: r.protocol_type,
  medicalChecklist: r.medical_checklist || {},
  allergiesAcknowledged: Boolean(r.allergies_acknowledged),
  signatureDataUrl: r.signature_data_url,
  beforePhotoPath: r.before_photo_path || undefined,
  afterPhotoPath: r.after_photo_path || undefined,
  signedAt: r.signed_at,
  version: r.version != null ? Number(r.version) : undefined,
});

export const mapHammamSessionFromDb = (r: any): SalonHammamSession => ({
  id: r.id,
  accountId: r.account_id,
  businessId: r.business_id,
  branchId: r.branch_id,
  cabinName: r.cabin_name,
  genderBlock: r.gender_block,
  clientId: r.client_id || undefined,
  clientName: r.client_name,
  clientPhone: r.client_phone || undefined,
  attendantId: r.attendant_id || undefined,
  attendantName: r.attendant_name || undefined,
  date: r.session_date,
  startTime: r.start_time,
  endTime: r.end_time,
  capacity: Number(r.capacity || 1),
  bookedCount: Number(r.booked_count || 1),
  addons: Array.isArray(r.addons) ? r.addons : [],
  priceCentimes: Number(r.price_centimes || 0),
  status: r.status || 'Booked',
  isPaid: r.is_paid != null ? Boolean(r.is_paid) : false,
  paymentMethod: r.payment_method || undefined,
  saleId: r.sale_id || undefined,
  notes: r.notes || undefined,
  createdAt: r.created_at,
  version: r.version != null ? Number(r.version) : undefined,
});

function isMissingColumnError(err: any): boolean {
  const msg = String(err?.message || err || '');
  return (
    err?.code === '42703' ||
    err?.code === 'PGRST204' ||
    /column .* does not exist|could not find the .* column/i.test(msg)
  );
}

export const appointmentService = {
  async fetchClients(branchId: string, updatedAfter?: string | null): Promise<Member[]> {
    const client = getSupabaseClient();
    if (!client) return [];

    try {
      const rows = await fetchAllPages<any>((from, to) => {
        let query = (client as any)
          .from('salon_clients')
          .select('*')
          .eq('branch_id', toValidUuid(branchId))
          .is('deleted_at', null)
          .order('full_name', { ascending: true })
          .order('id', { ascending: true })
          .range(from, to);

        if (updatedAfter) query = query.gt('updated_at', updatedAfter);
        return query;
      });
      return rows.map(mapSalonClientFromDb);
    } catch {
      return [];
    }
  },

  async upsertClient(member: Member): Promise<boolean> {
    const trace = buildTraceEnvelope({
      accountId: member.accountId || member.tenantId,
      businessId: member.businessId,
      branchId: member.branchId || member.facilityId,
      staffId: member.staffId,
    });
    const seg = member.segmentData && typeof member.segmentData === 'object' ? member.segmentData : {};
    const allergiesList = Array.isArray(seg.allergies) ? seg.allergies.filter(Boolean) : [];
    const colorFormulas = Array.isArray(seg.colorFormulas) ? seg.colorFormulas : [];
    const latestFormula = colorFormulas[0]?.formula || null;
    const clientType =
      member.clientType ||
      (seg.isWalkIn ? 'walkin' : seg.isVip ? 'vip' : 'regular');

    const payload: Record<string, any> = {
      id: toValidUuid(member.id),
      ...trace,
      full_name: member.fullName,
      phone: member.phoneNumber || null,
      email: member.email || null,
      client_type: clientType,
      vip_tier: clientType === 'vip' ? 'VIP' : clientType === 'walkin' ? 'WalkIn' : 'Standard',
      hair_type: seg.hairType || null,
      hair_length: seg.hairLength || null,
      scalp_condition: seg.scalpCondition || null,
      skin_type: seg.scalpCondition || null,
      allergies: allergiesList.length > 0 ? allergiesList.join(', ') : null,
      patch_test_date: seg.patchTestDate || null,
      preferred_stylist: seg.preferredStylistName || null,
      preferred_drink: seg.preferredDrink || null,
      hair_skin_notes: member.notes || null,
      notes: member.notes || null,
      color_formula: latestFormula,
      color_formulas: colorFormulas,
      loyalty_points: Math.round(Number(seg.loyaltyPoints || 0)),
      balance: Number(member.balance ?? 0),
      total_visits: Math.max(0, Math.round(Number(seg.totalVisits || 0))),
      total_spent: Number(seg.lifetimeSpent || 0),
      last_visit_date: member.lastVisitDate || seg.lastVisitDate || null,
      crm_party_id: member.crmPartyId ? toValidUuid(member.crmPartyId) : null,
      card_token: member.cardId || null,
      nfc_uid: member.nfcUid || null,
    };

    const res = await syncCoordinator.mutateOrQueueUpsert('salon_clients', payload, {
      expectedVersion: member.version,
      entityType: 'SalonClient',
      entityLabel: member.fullName,
      localData: payload,
    });
    return res.success;
  },

  async deleteClient(clientId: string, deletedByStaffId?: string): Promise<boolean> {
    const res = await syncCoordinator.softDeleteRow('salon_clients', clientId, deletedByStaffId);
    return res.success;
  },

  async fetchAppointments(branchId: string, updatedAfter?: string | null): Promise<Appointment[]> {
    const client = getSupabaseClient();
    if (!client) return [];

    const extSelect =
      'id, account_id, business_id, branch_id, stylist_id, staff_id, workstation_id, sale_id, client_id, client_name, client_phone, staff_name, service_id, service_name, appointment_date, start_time, end_time, duration_minutes, price, status, notes, deposit_centimes, deposit_status, cancellation_cutoff_hours, refunded_deposit_centimes, allergy_override_confirmed, booking_channel, consumables_deducted, package_id, gift_card_code, loyalty_points_used, loyalty_points_earned, is_paid, payment_method, retail_products_total, tip_amount, version, created_at';
    const baseSelect =
      'id, account_id, business_id, branch_id, stylist_id, staff_id, workstation_id, sale_id, client_id, client_name, client_phone, staff_name, service_id, service_name, appointment_date, start_time, end_time, duration_minutes, price, status, notes, deposit_centimes, deposit_status, cancellation_cutoff_hours, refunded_deposit_centimes, allergy_override_confirmed, booking_channel, consumables_deducted, package_id, gift_card_code, loyalty_points_used, loyalty_points_earned, is_paid, payment_method, version, created_at';

    const runQuery = async (cols: string) =>
      fetchAllPages<any>(
        (from, to) => {
          let query = (client as any)
            .from('salon_appointments')
            .select(cols)
            .eq('branch_id', toValidUuid(branchId))
            .is('deleted_at', null)
            .order('appointment_date', { ascending: true })
            .order('id', { ascending: true })
            .range(from, to);

          if (updatedAfter) query = query.gt('updated_at', updatedAfter);
          return query;
        },
        { throwOnError: true }
      );

    try {
      let rows: any[];
      try {
        rows = await runQuery(extSelect);
      } catch (err: any) {
        if (isMissingColumnError(err)) {
          rows = await runQuery(baseSelect);
        } else {
          throw err;
        }
      }

      return rows.map(mapAppointmentFromDb);
    } catch {
      return [];
    }
  },

  async upsertAppointment(apt: Appointment): Promise<boolean> {
    const trace = buildTraceEnvelope({
      accountId: apt.accountId || apt.tenantId,
      businessId: apt.businessId,
      branchId: apt.branchId || apt.facilityId,
      staffId: apt.staffId,
    });

    const payload = {
      id: toValidUuid(apt.id),
      ...trace,
      client_id: apt.clientId ? toValidUuid(apt.clientId) : null,
      client_name: apt.clientName,
      client_phone: apt.clientPhone || null,
      stylist_id: apt.staffId ? toValidUuid(apt.staffId) : null,
      staff_name: apt.staffName,
      workstation_id: apt.chairId ? toValidUuid(apt.chairId) : null,
      service_id: apt.serviceId ? toValidUuid(apt.serviceId) : null,
      service_name: apt.serviceName,
      appointment_date: apt.date,
      start_time: apt.startTime,
      end_time: apt.endTime,
      duration_minutes: apt.durationMinutes,
      price: apt.price,
      status: apt.status,
      notes: apt.notes || null,
      deposit_centimes: apt.depositCentimes ?? 0,
      deposit_status: apt.depositStatus ?? 'none',
      cancellation_cutoff_hours: apt.cancellationCutoffHours ?? 24,
      refunded_deposit_centimes: apt.refundedDepositCentimes ?? 0,
      allergy_override_confirmed: Boolean(apt.allergyOverrideConfirmed),
      booking_channel: apt.bookingChannel ?? 'desk',
      consumables_deducted: Boolean(apt.consumablesDeducted),
      package_id: apt.packageId ? toValidUuid(apt.packageId) : null,
      gift_card_code: apt.giftCardCode || null,
      loyalty_points_used: apt.loyaltyPointsUsed ?? 0,
      loyalty_points_earned: apt.loyaltyPointsEarned ?? 0,
      is_paid: Boolean(apt.isPaid),
      payment_method: apt.paymentMethod || null,
      sale_id: apt.saleId ? toValidUuid(apt.saleId) : null,
      retail_products_total: Number(apt.retailProductsTotal || 0),
      tip_amount: Number(apt.tipAmount || 0),
    };

    const res = await syncCoordinator.mutateOrQueueUpsert('salon_appointments', payload, {
      expectedVersion: apt.version,
      entityType: 'Appointment',
      entityLabel: `${apt.clientName} — ${apt.serviceName}`,
      localData: payload,
    });
    return res.success;
  },

  async updateStatus(
    id: string,
    status: AppointmentStatus,
    expectedVersion?: number
  ): Promise<boolean> {
    const res = await syncCoordinator.mutateOrQueueUpdate(
      'salon_appointments',
      id,
      { status },
      {
        expectedVersion,
        entityType: 'Appointment',
        localData: { status },
      }
    );
    return res.success;
  },

  async deleteAppointment(id: string, deletedByStaffId?: string): Promise<boolean> {
    const res = await syncCoordinator.softDeleteRow('salon_appointments', id, deletedByStaffId);
    return res.success;
  },

  async checkoutAppointment(
    appointmentId: string,
    paymentMethod: 'Cash' | 'Card' | 'MemberBalance' | 'Dahabia_CIB' | 'BaridiMob' = 'Cash',
    deviceId?: string
  ) {
    return syncCoordinator.rpcOrQueue('salon_checkout_appointment', {
      p_appointment_id: toValidUuid(appointmentId),
      p_payment_method: paymentMethod,
      p_device_id: deviceId || getActiveDeviceId() || null,
    });
  },

  async fetchSalonSales(branchId: string, updatedAfter?: string | null): Promise<Sale[]> {
    const client = getSupabaseClient();
    if (!client) return [];

    const runQuery = async (selectCols: string) =>
      fetchAllPages<any>(
        (from, to) => {
          let query = (client as any)
            .from('salon_sales')
            .select(selectCols)
            .eq('branch_id', toValidUuid(branchId))
            .is('deleted_at', null)
            .order('sold_at', { ascending: false })
            .order('id', { ascending: false })
            .range(from, to);

          if (updatedAfter) query = query.gt('updated_at', updatedAfter);
          return query;
        },
        { throwOnError: true }
      );

    const extSelect =
      'id, account_id, business_id, branch_id, staff_id, appointment_id, client_id, client_name, subtotal, discount_amount, tax_amount, tip_centimes, timbre_fiscal_dzd, total_amount, payment_method, status, source_type, stylist_id, stylist_name, hammam_session_id, void_reason, voided_at, voided_by_staff_id, notes, sold_at, created_at, version, salon_sale_items(item_ref_id, item_name, quantity, unit_price, total_price)';
    const baseSelect =
      'id, account_id, business_id, branch_id, staff_id, appointment_id, client_id, client_name, total_amount, payment_method, notes, sold_at, created_at, salon_sale_items(item_ref_id, item_name, quantity, unit_price, total_price)';

    try {
      let rows: any[];
      try {
        rows = await runQuery(extSelect);
      } catch (err: any) {
        if (isMissingColumnError(err)) {
          rows = await runQuery(baseSelect);
        } else {
          throw err;
        }
      }
      return rows.map(mapSalonSaleFromDb);
    } catch {
      return [];
    }
  },

  async createSalonSale(
    sale: Sale,
    meta?: {
      appointmentId?: string;
      hammamSessionId?: string;
      sourceType?: string;
      stylistId?: string;
      stylistName?: string;
      timbreFiscalDzd?: number;
      lineItemTypes?: Array<'service' | 'product' | 'package' | 'gift_card' | 'hammam'>;
    }
  ): Promise<boolean> {
    const trace = buildTraceEnvelope({
      accountId: sale.accountId || sale.tenantId,
      businessId: sale.businessId,
      branchId: sale.branchId || sale.facilityId,
      staffId: sale.staffId,
    });
    const saleUuid = toValidUuid(sale.id);
    const payload: Record<string, any> = {
      id: saleUuid,
      ...trace,
      appointment_id: meta?.appointmentId
        ? toValidUuid(meta.appointmentId)
        : sale.appointmentId
          ? toValidUuid(sale.appointmentId)
          : null,
      client_id: sale.memberId ? toValidUuid(sale.memberId) : null,
      client_name: sale.memberName || 'Walk-in Client',
      subtotal: Number(sale.subtotal ?? sale.totalAmount ?? 0),
      discount_amount: Number(sale.discountAmount ?? sale.discount ?? 0),
      tax_amount: Number(sale.taxAmount || 0),
      tip_centimes: Math.round(Number(sale.tipAmount || 0) * 100),
      timbre_fiscal_dzd: Number(meta?.timbreFiscalDzd || 0),
      total_amount: Number(sale.totalAmount || 0),
      payment_method: sale.paymentMethod || 'Cash',
      status: sale.status || 'Completed',
      source_type: meta?.sourceType || sale.source || 'checkout',
      stylist_id: meta?.stylistId
        ? toValidUuid(meta.stylistId)
        : sale.stylistId
          ? toValidUuid(sale.stylistId)
          : null,
      stylist_name: meta?.stylistName || sale.stylistName || sale.cashierName || null,
      hammam_session_id: meta?.hammamSessionId
        ? toValidUuid(meta.hammamSessionId)
        : sale.hammamSessionId
          ? toValidUuid(sale.hammamSessionId)
          : null,
      notes: sale.notes || null,
      sold_at: sale.createdAt || new Date().toISOString(),
    };

    const res = await syncCoordinator.mutateOrQueueUpsert('salon_sales', payload, {
      expectedVersion: sale.version,
      entityType: 'SalonSale',
      entityLabel: sale.memberName || `Sale #${sale.id.slice(-6)}`,
      localData: payload,
    });

    const items = Array.isArray(sale.items) ? sale.items : [];
    for (let idx = 0; idx < items.length; idx++) {
      const it = items[idx];
      const itemType =
        meta?.lineItemTypes?.[idx] ||
        (it.productId && String(it.productId).startsWith('srv_')
          ? 'service'
          : it.productId && String(it.productId).startsWith('pkg_')
            ? 'package'
            : it.productId && String(it.productId).startsWith('gc_')
              ? 'gift_card'
              : it.productId && String(it.productId).startsWith('hammam_')
                ? 'hammam'
                : 'product');
      const itemPayload = {
        id: toValidUuid(`${sale.id}_item_${idx}`),
        ...trace,
        sale_id: saleUuid,
        item_type: itemType,
        item_ref_id: it.productId ? toValidUuid(it.productId) : null,
        item_name: it.productName,
        quantity: Number(it.quantity || 1),
        unit_price: Number(it.unitPrice || 0),
        total_price: Number(it.totalPrice || 0),
        stylist_id: payload.stylist_id,
      };
      await syncCoordinator
        .mutateOrQueueUpsert('salon_sale_items', itemPayload, {
          entityType: 'SalonSaleItem',
          entityLabel: it.productName,
          localData: itemPayload,
        })
        .catch(() => {});
    }

    return res.success;
  },

  async deleteSalonSale(saleId: string, deletedByStaffId?: string): Promise<boolean> {
    const res = await syncCoordinator.softDeleteRow('salon_sales', saleId, deletedByStaffId);
    return res.success;
  },

  async fetchServices(branchId: string, updatedAfter?: string | null): Promise<ServiceItem[]> {
    const client = getSupabaseClient();
    if (!client) return [];

    const data = await fetchAllPages<any>((from, to) => {
      let query = (client as any)
        .from('salon_services')
        .select(
          'id, account_id, business_id, branch_id, staff_id, name, category, duration_minutes, price_dzd, commission_percent, buffer_minutes, cost_price_centimes, consumables, allergy_keywords, requires_consent, description, color_code, is_active, version'
        )
        .eq('branch_id', toValidUuid(branchId))
        .is('deleted_at', null)
        .order('name', { ascending: true })
        .order('id', { ascending: true })
        .range(from, to);

      if (updatedAfter) query = query.gt('updated_at', updatedAfter);
      return query;
    });
    return data.map(mapSalonServiceFromDb);
  },

  async upsertService(srv: ServiceItem): Promise<boolean> {
    const trace = buildTraceEnvelope({
      accountId: srv.accountId,
      businessId: srv.businessId,
      branchId: srv.branchId || srv.facilityId,
      staffId: srv.staffId,
    });
    const payload = {
      id: toValidUuid(srv.id),
      ...trace,
      name: srv.name,
      category: srv.category || 'Hair',
      duration_minutes: srv.durationMinutes,
      price_dzd: srv.price,
      commission_percent: srv.commissionRate ?? 40,
      buffer_minutes: srv.bufferMinutes ?? 0,
      cost_price_centimes: srv.costPrice != null ? Math.round(srv.costPrice * 100) : 0,
      consumables: Array.isArray(srv.consumables) ? srv.consumables : [],
      allergy_keywords: Array.isArray(srv.allergyKeywords) ? srv.allergyKeywords : [],
      requires_consent: Boolean(srv.requiresConsent),
      description: srv.description || null,
      color_code: srv.colorCode || srv.color || null,
      is_active: srv.isActive ?? true,
    };
    const res = await syncCoordinator.mutateOrQueueUpsert('salon_services', payload, {
      expectedVersion: srv.version,
      entityType: 'ServiceItem',
      entityLabel: srv.name,
      localData: payload,
    });
    return res.success;
  },

  async deleteService(id: string, deletedByStaffId?: string): Promise<boolean> {
    const res = await syncCoordinator.softDeleteRow('salon_services', id, deletedByStaffId);
    return res.success;
  },

  async fetchChairStations(branchId: string, updatedAfter?: string | null): Promise<SalonChairStation[]> {
    const client = getSupabaseClient();
    if (!client) return [];

    const data = await fetchAllPages<any>((from, to) => {
      let query = (client as any)
        .from('salon_chair_stations')
        .select(
          'id, chair_number, stylist_id, stylist_name, current_appointment_id, current_client_name, current_service_name, service_price_centimes, stage, current_sale_id, status, started_at, version'
        )
        .eq('branch_id', toValidUuid(branchId))
        .is('deleted_at', null)
        .order('id', { ascending: true })
        .range(from, to);

      if (updatedAfter) query = query.gt('updated_at', updatedAfter);
      return query;
    });
    return data.map(mapChairStationFromDb);
  },

  async upsertChairStation(
    station: SalonChairStation,
    ctx: { accountId: string; businessId: string; branchId: string; staffId?: string | null }
  ): Promise<boolean> {
    const trace = buildTraceEnvelope(ctx);
    const dbStatus =
      station.stage === 'in_progress'
        ? 'Occupied'
        : station.stage === 'completed'
        ? 'Occupied'
        : station.clientName
        ? 'Occupied'
        : 'Free';
    const priceCentimes =
      station.servicePriceCentimes != null
        ? Math.round(station.servicePriceCentimes)
        : station.servicePriceDzd != null
        ? Math.round(station.servicePriceDzd * 100)
        : null;
    const payload = {
      id: toValidUuid(station.workstationId),
      ...trace,
      chair_number: station.workstationName,
      stylist_id: station.currentStylistId ? toValidUuid(station.currentStylistId) : null,
      stylist_name: station.currentStylistName || null,
      current_appointment_id: station.currentAppointmentId
        ? toValidUuid(station.currentAppointmentId)
        : null,
      current_sale_id: station.currentSaleId ? toValidUuid(station.currentSaleId) : null,
      current_client_name: packChairMeta(station.clientName, {
        partyId: station.partyId,
        clientPhone: station.clientPhone,
      }),
      current_service_name: station.serviceName || null,
      service_price_centimes: priceCentimes,
      stage: station.stage || 'waiting',
      status: dbStatus,
      started_at: station.startTime || null,
    };
    const res = await syncCoordinator.mutateOrQueueUpsert('salon_chair_stations', payload, {
      expectedVersion: station.version,
      entityType: 'SalonChairStation',
      entityLabel: station.workstationName,
      localData: payload,
    });
    return res.success;
  },

  async fetchWorkstations(branchId: string): Promise<SalonWorkstation[]> {
    const client = getSupabaseClient();
    if (!client) return [];

    const data = await fetchAllPages<any>((from, to) =>
      (client as any)
        .from('salon_workstations')
        .select('id, account_id, business_id, branch_id, name, zone, assigned_stylist_name, status, version')
        .eq('branch_id', toValidUuid(branchId))
        .is('deleted_at', null)
        .order('id', { ascending: true })
        .range(from, to)
    );
    return data.map(mapSalonWorkstationFromDb);
  },

  async upsertWorkstation(
    ws: SalonWorkstation,
    ctx: { accountId: string; businessId: string; branchId: string; staffId?: string | null }
  ): Promise<boolean> {
    const trace = buildTraceEnvelope(ctx);
    const payload = {
      id: toValidUuid(ws.id),
      ...trace,
      name: ws.name,
      zone: ws.type || 'StylingChair',
      assigned_stylist_name: ws.assignedStaffName || null,
      status: ws.isAvailable ? 'Available' : 'Occupied',
    };
    const res = await syncCoordinator.mutateOrQueueUpsert('salon_workstations', payload, {
      expectedVersion: ws.version,
      entityType: 'SalonWorkstation',
      entityLabel: ws.name,
      localData: payload,
    });
    return res.success;
  },

  async deleteWorkstation(id: string, deletedByStaffId?: string): Promise<boolean> {
    const res = await syncCoordinator.softDeleteRow('salon_workstations', id, deletedByStaffId);
    return res.success;
  },

  async fetchStylistPayouts(branchId: string): Promise<StylistPayout[]> {
    const client = getSupabaseClient();
    if (!client) return [];

    const extSelect =
      'id, account_id, business_id, branch_id, stylist_id, stylist_name, period_label, services_count, gross_revenue_dzd, commission_rate, commission_amount_dzd, retail_sales_count, retail_sales_revenue_dzd, retail_commission_amount_dzd, retail_commission_rate, manual_adjustment_dzd, total_payout_dzd, status, payment_method, paid_at, notes, payment_id, payroll_run_id, version';
    const baseSelect =
      'id, account_id, business_id, branch_id, stylist_id, stylist_name, period_label, services_count, gross_revenue_dzd, commission_rate, commission_amount_dzd, status, payment_method, paid_at, version';

    const runQuery = async (cols: string) =>
      fetchAllPages<any>(
        (from, to) =>
          (client as any)
            .from('salon_stylist_payouts')
            .select(cols)
            .eq('branch_id', toValidUuid(branchId))
            .is('deleted_at', null)
            .order('created_at', { ascending: false })
            .order('id', { ascending: false })
            .range(from, to),
        { throwOnError: true }
      );

    try {
      let data: any[];
      try {
        data = await runQuery(extSelect);
      } catch (err: any) {
        if (isMissingColumnError(err)) {
          data = await runQuery(baseSelect);
        } else {
          throw err;
        }
      }
      return data.map(mapStylistPayoutFromDb);
    } catch {
      return [];
    }
  },

  async upsertStylistPayout(
    payout: StylistPayout,
    ctx: { accountId: string; businessId: string; branchId: string; staffId?: string | null }
  ): Promise<boolean> {
    const trace = buildTraceEnvelope(ctx);
    const payload = {
      id: toValidUuid(payout.id),
      ...trace,
      stylist_id: payout.staffId ? toValidUuid(payout.staffId) : null,
      stylist_name: payout.staffName,
      period_label: `${payout.periodStart}..${payout.periodEnd}`,
      services_count: payout.totalServicesCount,
      gross_revenue_dzd: payout.totalServiceRevenue,
      commission_rate: payout.commissionRate,
      commission_amount_dzd: payout.commissionAmount,
      retail_sales_count: payout.retailSalesCount ?? 0,
      retail_sales_revenue_dzd: payout.retailSalesRevenue ?? 0,
      retail_commission_amount_dzd: payout.retailCommissionAmount ?? 0,
      ...(payout.retailCommissionRate !== undefined
        ? { retail_commission_rate: payout.retailCommissionRate }
        : {}),
      manual_adjustment_dzd: payout.manualAdjustmentDzd ?? 0,
      total_payout_dzd: payout.totalPayout,
      status: payout.status,
      payment_method: payout.paymentMethod || null,
      paid_at: payout.paidAt || null,
      notes: payout.notes || null,
      payment_id: payout.paymentId ? toValidUuid(payout.paymentId) : null,
      payroll_run_id: payout.payrollRunId ? toValidUuid(payout.payrollRunId) : null,
    };
    const res = await syncCoordinator.mutateOrQueueUpsert('salon_stylist_payouts', payload, {
      expectedVersion: payout.version,
      entityType: 'StylistPayout',
      entityLabel: `${payout.staffName} (${payout.periodStart}..${payout.periodEnd})`,
      localData: payload,
    });
    return res.success;
  },

  async deleteStylistPayout(id: string, deletedByStaffId?: string): Promise<boolean> {
    const res = await syncCoordinator.softDeleteRow('salon_stylist_payouts', id, deletedByStaffId);
    return res.success;
  },

  async cancelWithDeposit(
    appointmentId: string,
    cancelledAtIso: string,
    newStatus: 'Cancelled' | 'NoShow' = 'Cancelled'
  ) {
    return syncCoordinator.rpcOrQueue('cancel_salon_appointment_with_deposit', {
      p_appointment_id: toValidUuid(appointmentId),
      p_cancelled_at: cancelledAtIso,
      p_new_status: newStatus,
    });
  },

  async redeemPackageOrGiftCard(params: {
    packageId?: string;
    giftCardId?: string;
    amountCentimes?: number;
  }) {
    return syncCoordinator.rpcOrQueue('redeem_salon_package_or_gift_card', {
      p_package_id: params.packageId ? toValidUuid(params.packageId) : null,
      p_gift_card_id: params.giftCardId ? toValidUuid(params.giftCardId) : null,
      p_amount_centimes: Math.max(0, Math.round(Number(params.amountCentimes || 0))),
    });
  },

  async fetchStylistSchedules(branchId: string): Promise<StylistScheduleConfig[]> {
    const client = getSupabaseClient();
    if (!client) return [];
    try {
      const rows = await fetchAllPages<any>((from, to) =>
        (client as any)
          .from('salon_stylist_schedules')
          .select('id, account_id, business_id, branch_id, staff_id, staff_name, salon_closing_time, weekly_hours, time_off_ranges, version, updated_at')
          .eq('branch_id', toValidUuid(branchId))
          .is('deleted_at', null)
          .order('id', { ascending: true })
          .range(from, to)
      );
      return rows.map(mapStylistScheduleFromDb);
    } catch {
      return [];
    }
  },

  async upsertStylistSchedule(
    sched: StylistScheduleConfig,
    ctx: { accountId: string; businessId: string; branchId: string; staffId?: string | null }
  ): Promise<boolean> {
    const trace = buildTraceEnvelope(ctx);
    const payload = {
      id: toValidUuid(sched.id),
      ...trace,
      staff_id: toValidUuid(sched.staffId),
      staff_name: sched.staffName,
      salon_closing_time: sched.salonClosingTime || '20:00',
      weekly_hours: sched.weeklyHours || {},
      time_off_ranges: Array.isArray(sched.timeOffRanges) ? sched.timeOffRanges : [],
    };
    const res = await syncCoordinator.mutateOrQueueUpsert('salon_stylist_schedules', payload, {
      expectedVersion: sched.version,
      entityType: 'StylistScheduleConfig',
      entityLabel: sched.staffName,
      localData: payload,
    });
    return res.success;
  },

  async fetchPrepaidPackages(branchId: string): Promise<SalonPrepaidPackage[]> {
    const client = getSupabaseClient();
    if (!client) return [];
    try {
      const rows = await fetchAllPages<any>((from, to) =>
        (client as any)
          .from('salon_prepaid_packages')
          .select('id, account_id, business_id, branch_id, client_id, client_name, package_name, service_ids, category_filter, total_sessions, remaining_sessions, price_centimes, expires_at, payment_method, sale_id, status, version, created_at')
          .eq('branch_id', toValidUuid(branchId))
          .is('deleted_at', null)
          .order('created_at', { ascending: false })
          .range(from, to)
      );
      return rows.map(mapPrepaidPackageFromDb);
    } catch {
      return [];
    }
  },

  async upsertPrepaidPackage(
    pkg: SalonPrepaidPackage,
    ctx: { accountId: string; businessId: string; branchId: string; staffId?: string | null }
  ): Promise<boolean> {
    const trace = buildTraceEnvelope(ctx);
    const payload = {
      id: toValidUuid(pkg.id),
      ...trace,
      client_id: pkg.clientId ? toValidUuid(pkg.clientId) : null,
      client_name: pkg.clientName,
      package_name: pkg.packageName,
      service_ids: pkg.serviceIds || [],
      category_filter: pkg.categoryFilter || null,
      total_sessions: pkg.totalSessions,
      remaining_sessions: pkg.remainingSessions,
      price_centimes: pkg.priceCentimes,
      expires_at: pkg.expiresAt || null,
      payment_method: pkg.paymentMethod || null,
      sale_id: pkg.saleId ? toValidUuid(pkg.saleId) : null,
      status: pkg.status,
    };
    const res = await syncCoordinator.mutateOrQueueUpsert('salon_prepaid_packages', payload, {
      expectedVersion: pkg.version,
      entityType: 'SalonPrepaidPackage',
      entityLabel: pkg.packageName,
      localData: payload,
    });
    return res.success;
  },

  async deletePrepaidPackage(id: string, deletedByStaffId?: string): Promise<boolean> {
    const res = await syncCoordinator.softDeleteRow('salon_prepaid_packages', id, deletedByStaffId);
    return res.success;
  },

  async fetchGiftCards(branchId: string): Promise<SalonGiftCard[]> {
    const client = getSupabaseClient();
    if (!client) return [];
    try {
      const rows = await fetchAllPages<any>((from, to) =>
        (client as any)
          .from('salon_gift_cards')
          .select('id, account_id, business_id, branch_id, code, recipient_name, recipient_phone, purchaser_name, initial_centimes, remaining_centimes, expires_at, payment_method, sale_id, status, version, created_at')
          .eq('branch_id', toValidUuid(branchId))
          .is('deleted_at', null)
          .order('created_at', { ascending: false })
          .range(from, to)
      );
      return rows.map(mapGiftCardFromDb);
    } catch {
      return [];
    }
  },

  async upsertGiftCard(
    gc: SalonGiftCard,
    ctx: { accountId: string; businessId: string; branchId: string; staffId?: string | null }
  ): Promise<boolean> {
    const trace = buildTraceEnvelope(ctx);
    const payload = {
      id: toValidUuid(gc.id),
      ...trace,
      code: gc.code,
      recipient_name: gc.recipientName,
      recipient_phone: gc.recipientPhone || null,
      purchaser_name: gc.purchaserName || null,
      initial_centimes: gc.initialCentimes,
      remaining_centimes: gc.remainingCentimes,
      expires_at: gc.expiresAt || null,
      payment_method: gc.paymentMethod || null,
      sale_id: gc.saleId ? toValidUuid(gc.saleId) : null,
      status: gc.status,
    };
    const res = await syncCoordinator.mutateOrQueueUpsert('salon_gift_cards', payload, {
      expectedVersion: gc.version,
      entityType: 'SalonGiftCard',
      entityLabel: gc.code,
      localData: payload,
    });
    return res.success;
  },

  async deleteGiftCard(id: string, deletedByStaffId?: string): Promise<boolean> {
    const res = await syncCoordinator.softDeleteRow('salon_gift_cards', id, deletedByStaffId);
    return res.success;
  },

  async fetchLoyaltyLedger(branchId: string): Promise<SalonLoyaltyEntry[]> {
    const client = getSupabaseClient();
    if (!client) return [];
    try {
      const rows = await fetchAllPages<any>((from, to) =>
        (client as any)
          .from('salon_loyalty_ledger')
          .select('id, account_id, business_id, branch_id, client_id, client_name, appointment_id, points_delta, balance_after, reason, recorded_at, version')
          .eq('branch_id', toValidUuid(branchId))
          .is('deleted_at', null)
          .order('recorded_at', { ascending: false })
          .range(from, to)
      );
      return rows.map(mapLoyaltyEntryFromDb);
    } catch {
      return [];
    }
  },

  async upsertLoyaltyEntry(
    entry: SalonLoyaltyEntry,
    ctx: { accountId: string; businessId: string; branchId: string; staffId?: string | null }
  ): Promise<boolean> {
    const trace = buildTraceEnvelope(ctx);
    const payload = {
      id: toValidUuid(entry.id),
      ...trace,
      client_id: toValidUuid(entry.clientId),
      client_name: entry.clientName || null,
      appointment_id: entry.appointmentId ? toValidUuid(entry.appointmentId) : null,
      points_delta: entry.pointsDelta,
      balance_after: entry.balanceAfter,
      reason: entry.reason,
      recorded_at: entry.recordedAt,
    };
    const res = await syncCoordinator.mutateOrQueueUpsert('salon_loyalty_ledger', payload, {
      expectedVersion: entry.version,
      entityType: 'SalonLoyaltyEntry',
      entityLabel: entry.reason,
      localData: payload,
    });
    return res.success;
  },

  async fetchConsentForms(branchId: string): Promise<SalonConsentForm[]> {
    const client = getSupabaseClient();
    if (!client) return [];
    try {
      const rows = await fetchAllPages<any>((from, to) =>
        (client as any)
          .from('salon_consent_forms')
          .select('id, account_id, business_id, branch_id, client_id, client_name, appointment_id, service_id, service_name, protocol_type, medical_checklist, allergies_acknowledged, signature_data_url, before_photo_path, after_photo_path, signed_at, version')
          .eq('branch_id', toValidUuid(branchId))
          .is('deleted_at', null)
          .order('signed_at', { ascending: false })
          .range(from, to)
      );
      return rows.map(mapConsentFormFromDb);
    } catch {
      return [];
    }
  },

  async upsertConsentForm(
    form: SalonConsentForm,
    ctx: { accountId: string; businessId: string; branchId: string; staffId?: string | null }
  ): Promise<boolean> {
    const trace = buildTraceEnvelope(ctx);
    const payload = {
      id: toValidUuid(form.id),
      ...trace,
      client_id: form.clientId ? toValidUuid(form.clientId) : null,
      client_name: form.clientName,
      appointment_id: form.appointmentId ? toValidUuid(form.appointmentId) : null,
      service_id: form.serviceId ? toValidUuid(form.serviceId) : null,
      service_name: form.serviceName,
      protocol_type: form.protocolType,
      medical_checklist: form.medicalChecklist || {},
      allergies_acknowledged: Boolean(form.allergiesAcknowledged),
      signature_data_url: form.signatureDataUrl,
      before_photo_path: form.beforePhotoPath || null,
      after_photo_path: form.afterPhotoPath || null,
      signed_at: form.signedAt,
    };
    const res = await syncCoordinator.mutateOrQueueUpsert('salon_consent_forms', payload, {
      expectedVersion: form.version,
      entityType: 'SalonConsentForm',
      entityLabel: `${form.clientName} — ${form.serviceName}`,
      localData: payload,
    });
    return res.success;
  },

  async deleteConsentForm(id: string, deletedByStaffId?: string): Promise<boolean> {
    const res = await syncCoordinator.softDeleteRow('salon_consent_forms', id, deletedByStaffId);
    return res.success;
  },

  async fetchHammamSessions(branchId: string): Promise<SalonHammamSession[]> {
    const client = getSupabaseClient();
    if (!client) return [];
    try {
      const rows = await fetchAllPages<any>((from, to) =>
        (client as any)
          .from('salon_hammam_sessions')
          .select('id, account_id, business_id, branch_id, cabin_name, gender_block, client_id, client_name, client_phone, attendant_id, attendant_name, session_date, start_time, end_time, capacity, booked_count, addons, price_centimes, status, is_paid, payment_method, sale_id, notes, created_at, version')
          .eq('branch_id', toValidUuid(branchId))
          .is('deleted_at', null)
          .order('session_date', { ascending: true })
          .range(from, to)
      );
      return rows.map(mapHammamSessionFromDb);
    } catch {
      return [];
    }
  },

  async upsertHammamSession(
    session: SalonHammamSession,
    ctx: { accountId: string; businessId: string; branchId: string; staffId?: string | null }
  ): Promise<boolean> {
    const trace = buildTraceEnvelope(ctx);
    const payload = {
      id: toValidUuid(session.id),
      ...trace,
      cabin_name: session.cabinName,
      gender_block: session.genderBlock,
      client_id: session.clientId ? toValidUuid(session.clientId) : null,
      client_name: session.clientName,
      client_phone: session.clientPhone || null,
      attendant_id: session.attendantId ? toValidUuid(session.attendantId) : null,
      attendant_name: session.attendantName || null,
      session_date: session.date,
      start_time: session.startTime,
      end_time: session.endTime,
      capacity: session.capacity,
      booked_count: session.bookedCount,
      addons: session.addons || [],
      price_centimes: session.priceCentimes,
      status: session.status,
      is_paid: Boolean(session.isPaid),
      payment_method: session.paymentMethod || null,
      sale_id: session.saleId ? toValidUuid(session.saleId) : null,
      notes: session.notes || null,
    };
    const res = await syncCoordinator.mutateOrQueueUpsert('salon_hammam_sessions', payload, {
      expectedVersion: session.version,
      entityType: 'SalonHammamSession',
      entityLabel: `${session.cabinName} — ${session.clientName}`,
      localData: payload,
    });
    return res.success;
  },

  async deleteHammamSession(id: string, deletedByStaffId?: string): Promise<boolean> {
    const res = await syncCoordinator.softDeleteRow('salon_hammam_sessions', id, deletedByStaffId);
    return res.success;
  },
};
