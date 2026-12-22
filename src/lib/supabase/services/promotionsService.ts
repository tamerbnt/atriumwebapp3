import { getSupabaseClient, isUuid, toValidUuid } from '../client';
import { fetchAllPages } from '../pagination';
import { mapCategoryPromotionFromDb, mapPromotionRedemptionFromDb } from '../mappers';
import { buildTraceEnvelope, syncCoordinator } from '../syncCoordinator';
import type {
  CategoryPromotion,
  PromotionRedemption,
  PromotionSourceType,
} from '../../../types/index';

export const promotionsService = {
  async fetchCategoryPromotions(
    accountId: string,
    businessId?: string,
    updatedAfter?: string | null
  ): Promise<CategoryPromotion[]> {
    const client = getSupabaseClient();
    if (!client || !isUuid(accountId)) return [];

    try {
      const rows = await fetchAllPages<any>(
        (from, to) => {
          let query = (client as any)
            .from('category_promotions')
            .select(
              'id, account_id, business_id, branch_id, category, code, name, description, discount_type, discount_value, max_discount_cap_dzd, min_order_amount_dzd, applies_to, target_ids, valid_from, valid_to, active_days_of_week, happy_hour_start, happy_hour_end, usage_limit_total, usage_limit_per_customer, used_count, auto_apply, stackable, tax_discount_mode, currency, is_active, version, created_at, updated_at'
            )
            .eq('account_id', accountId)
            .is('deleted_at', null)
            .order('updated_at', { ascending: false })
            .range(from, to);

          if (businessId && isUuid(businessId)) {
            query = query.eq('business_id', businessId);
          }
          if (updatedAfter) {
            query = query.gt('updated_at', updatedAfter);
          }
          return query;
        },
        { throwOnError: true }
      );
      return rows.map(mapCategoryPromotionFromDb);
    } catch (error: any) {
      console.warn('[promotionsService] fetchCategoryPromotions failed:', error?.message || error);
      return [];
    }
  },

  async fetchPromotionRedemptions(
    accountId: string,
    businessId?: string,
    updatedAfter?: string | null
  ): Promise<PromotionRedemption[]> {
    const client = getSupabaseClient();
    if (!client || !isUuid(accountId)) return [];

    try {
      const rows = await fetchAllPages<any>(
        (from, to) => {
          let query = (client as any)
            .from('promotion_redemptions')
            .select(
              'id, account_id, business_id, branch_id, promotion_id, promotion_code, promotion_name, party_id, customer_name, source_type, source_id, order_subtotal_ht_dzd, discount_applied_dzd, tva_rate, tva_saved_dzd, net_payable_ttc_dzd, staff_id, redeemed_at, created_at, updated_at'
            )
            .eq('account_id', accountId)
            .is('deleted_at', null)
            .order('redeemed_at', { ascending: false })
            .range(from, to);

          if (businessId && isUuid(businessId)) {
            query = query.eq('business_id', businessId);
          }
          if (updatedAfter) {
            query = query.gt('updated_at', updatedAfter);
          }
          return query;
        },
        { throwOnError: true }
      );
      return rows.map(mapPromotionRedemptionFromDb);
    } catch (error: any) {
      console.warn('[promotionsService] fetchPromotionRedemptions failed:', error?.message || error);
      return [];
    }
  },

  async upsertCategoryPromotion(
    promo: CategoryPromotion,
    ctx: { accountId: string; businessId: string; branchId?: string | null; staffId?: string }
  ) {
    const trace = buildTraceEnvelope({
      accountId: promo.accountId || ctx.accountId,
      businessId: promo.businessId || ctx.businessId,
      branchId: promo.branchId || ctx.branchId || ctx.businessId,
      staffId: ctx.staffId,
    });

    const payload = {
      id: toValidUuid(promo.id),
      account_id: trace.account_id,
      business_id: toValidUuid(promo.businessId || ctx.businessId),
      branch_id: promo.branchId ? toValidUuid(promo.branchId) : null,
      category: promo.category,
      code: promo.code ? promo.code.trim().toUpperCase() : null,
      name: promo.name.trim(),
      description: promo.description?.trim() || null,
      discount_type: promo.discountType,
      discount_value: Number(promo.discountValue ?? 0),
      max_discount_cap_dzd:
        promo.maxDiscountCapDzd != null ? Number(promo.maxDiscountCapDzd) : null,
      min_order_amount_dzd: Math.max(0, Number(promo.minOrderAmountDzd ?? 0)),
      applies_to: promo.appliesTo || 'all',
      target_ids: Array.isArray(promo.targetIds) ? promo.targetIds : [],
      valid_from: promo.validFrom || null,
      valid_to: promo.validTo || null,
      active_days_of_week: Array.isArray(promo.activeDaysOfWeek) ? promo.activeDaysOfWeek : [],
      happy_hour_start: promo.happyHourStart || null,
      happy_hour_end: promo.happyHourEnd || null,
      usage_limit_total:
        promo.usageLimitTotal != null ? Math.max(1, Math.round(Number(promo.usageLimitTotal))) : null,
      usage_limit_per_customer:
        promo.usageLimitPerCustomer != null
          ? Math.max(1, Math.round(Number(promo.usageLimitPerCustomer)))
          : null,
      used_count: Math.max(0, Math.round(Number(promo.usedCount ?? 0))),
      auto_apply: Boolean(promo.autoApply),
      stackable: Boolean(promo.stackable),
      tax_discount_mode: 'pre_tax_discount',
      currency: promo.currency || 'DZD',
      is_active: Boolean(promo.isActive),
      staff_id: trace.staff_id,
      updated_by_staff_id: trace.updated_by_staff_id,
      device_id: trace.device_id,
      updated_at: new Date().toISOString(),
    };

    return syncCoordinator.mutateOrQueueUpsert('category_promotions', payload, {
      expectedVersion: promo.version,
      entityType: 'CategoryPromotion',
      entityLabel: promo.name,
      localData: payload,
    });
  },

  async deleteCategoryPromotion(promotionId: string, deletedByStaffId?: string): Promise<boolean> {
    const res = await syncCoordinator.softDeleteRow(
      'category_promotions',
      promotionId,
      deletedByStaffId
    );
    return res.success;
  },

  async recordPromotionRedemption(
    redemption: PromotionRedemption,
    ctx: { accountId: string; businessId: string; branchId?: string | null; staffId?: string }
  ): Promise<{ success: boolean; error?: string }> {
    const client = getSupabaseClient();
    const trace = buildTraceEnvelope({
      accountId: redemption.accountId || ctx.accountId,
      businessId: redemption.businessId || ctx.businessId,
      branchId: redemption.branchId || ctx.branchId || ctx.businessId,
      staffId: ctx.staffId,
    });

    if (client && isUuid(redemption.promotionId) && isUuid(redemption.businessId)) {
      try {
        const { data, error } = await (client as any).rpc('apply_promotion_atomic', {
          p_promotion_id: toValidUuid(redemption.promotionId),
          p_business_id: toValidUuid(redemption.businessId),
          p_branch_id: redemption.branchId ? toValidUuid(redemption.branchId) : null,
          p_party_id: redemption.partyId && isUuid(redemption.partyId) ? redemption.partyId : null,
          p_customer_name: redemption.customerName || null,
          p_source_type: redemption.sourceType as PromotionSourceType,
          p_source_id: redemption.sourceId,
          p_order_subtotal_ht_dzd: Number(redemption.orderSubtotalHtDzd ?? 0),
          p_tva_rate: Number(redemption.tvaRate ?? 19),
          p_staff_id: trace.staff_id,
        });
        if (!error && data?.success) {
          return { success: true };
        }
        if (!error && data && data.success === false) {
          return { success: false, error: data.error || 'PROMOTION_REJECTED' };
        }
      } catch {
        // Offline/network fallback to durable mutation queue below
      }
    }

    const payload = {
      id: toValidUuid(redemption.id),
      account_id: trace.account_id,
      business_id: toValidUuid(redemption.businessId || ctx.businessId),
      branch_id: redemption.branchId ? toValidUuid(redemption.branchId) : null,
      promotion_id: toValidUuid(redemption.promotionId),
      promotion_code: redemption.promotionCode || null,
      promotion_name: redemption.promotionName || null,
      party_id: redemption.partyId && isUuid(redemption.partyId) ? redemption.partyId : null,
      customer_name: redemption.customerName || null,
      source_type: redemption.sourceType,
      source_id: redemption.sourceId,
      order_subtotal_ht_dzd: Number(redemption.orderSubtotalHtDzd ?? 0),
      discount_applied_dzd: Number(redemption.discountAppliedDzd ?? 0),
      tva_rate: Number(redemption.tvaRate ?? 19),
      tva_saved_dzd: Number(redemption.tvaSavedDzd ?? 0),
      net_payable_ttc_dzd: Number(redemption.netPayableTtcDzd ?? 0),
      staff_id: trace.staff_id,
      updated_by_staff_id: trace.updated_by_staff_id,
      device_id: trace.device_id,
      redeemed_at: redemption.redeemedAt || new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const queued = await syncCoordinator.mutateOrQueueUpsert('promotion_redemptions', payload, {
      entityType: 'PromotionRedemption',
      entityLabel: redemption.promotionName || redemption.promotionCode || redemption.promotionId,
      localData: payload,
    });
    return { success: queued.success };
  },
};
