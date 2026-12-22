import { getSupabaseClient, isUuid, toValidUuid } from '../client';
import { fetchAllPages } from '../pagination';
import { mapBusinessConfigFromDb, mapCategoryFormuleFromDb } from '../mappers';
import { buildTraceEnvelope, getActiveDeviceId, recordSyncOutcome, syncCoordinator } from '../syncCoordinator';
import type { BusinessCategoryConfig, CategoryFormule } from '../../../types/index';

export const configService = {
  async fetchBusinessConfigs(accountId: string): Promise<BusinessCategoryConfig[]> {
    const client = getSupabaseClient();
    if (!client || !isUuid(accountId)) return [];

    try {
      const rows = await fetchAllPages<any>(
        (from, to) =>
          (client as any)
            .from('business_configs')
            .select(
              'id, account_id, business_id, branch_id, category, business_size, currency, default_tva_rate, apply_timbre_fiscal, fiscal_ids, onboarding_context, category_settings, fiscal_calendar, numbering_series, default_template_ids, currency_locked, setup_state, neg_variance_pin_threshold_centimes, trade_preset_id, enabled_modules, disabled_modules, terminology_overrides, active_field_sets, default_document_template, invoice_footer, rewards_policy, version, updated_at'
            )
            .eq('account_id', accountId)
            .is('deleted_at', null)
            .order('updated_at', { ascending: false })
            .range(from, to),
        { throwOnError: true }
      );
      return rows.map(mapBusinessConfigFromDb);
    } catch (error: any) {
      console.warn('[configService] fetchBusinessConfigs failed:', error?.message || error);
      return [];
    }
  },

  async upsertBusinessConfig(
    config: BusinessCategoryConfig,
    ctx?: { accountId?: string; branchId?: string; staffId?: string }
  ) {
    const trace = buildTraceEnvelope({
      accountId: config.accountId || ctx?.accountId,
      businessId: config.businessId,
      branchId: config.branchId || ctx?.branchId || config.businessId,
      staffId: ctx?.staffId,
    });

    const mirroredSettings = {
      ...(config.categorySettings || {}),
      ...(config.fiscalCalendar ? { __fiscalCalendar: config.fiscalCalendar } : {}),
      ...(config.numberingSeries ? { __numberingSeries: config.numberingSeries } : {}),
      ...(config.defaultTemplateIds ? { __defaultTemplateIds: config.defaultTemplateIds } : {}),
      ...(config.currencyLocked !== undefined ? { __currencyLocked: config.currencyLocked } : {}),
      ...(config.tradePresetId !== undefined ? { __tradePresetId: config.tradePresetId } : {}),
      ...(config.enabledModules !== undefined ? { __enabledModules: config.enabledModules } : {}),
      ...(config.disabledModules !== undefined ? { __disabledModules: config.disabledModules } : {}),
      ...(config.terminologyOverrides !== undefined
        ? { __terminologyOverrides: config.terminologyOverrides }
        : {}),
      ...(config.activeFieldSets !== undefined ? { __activeFieldSets: config.activeFieldSets } : {}),
      ...(config.defaultDocumentTemplate !== undefined
        ? { __defaultDocumentTemplate: config.defaultDocumentTemplate }
        : {}),
      ...(config.invoiceFooter !== undefined ? { __invoiceFooter: config.invoiceFooter } : {}),
      ...(config.rewardsPolicy !== undefined ? { __rewardsPolicy: config.rewardsPolicy } : {}),
    };

    const payload = {
      id: toValidUuid(config.id),
      account_id: trace.account_id,
      business_id: toValidUuid(config.businessId),
      branch_id: config.branchId ? toValidUuid(config.branchId) : trace.branch_id,
      category: config.category,
      business_size: config.businessSize || config.onboardingContext?.teamScale || null,
      currency: config.currency || 'DZD',
      default_tva_rate: Number(config.defaultTvaRate ?? 19),
      apply_timbre_fiscal: Boolean(config.applyTimbreFiscal),
      fiscal_ids: config.fiscalProfile || {},
      onboarding_context: config.onboardingContext || {},
      category_settings: mirroredSettings,
      fiscal_calendar: config.fiscalCalendar || {},
      numbering_series: config.numberingSeries || [],
      default_template_ids: config.defaultTemplateIds || {},
      currency_locked: Boolean(config.currencyLocked ?? false),
      setup_state: config.setupState || { dismissed: false },
      neg_variance_pin_threshold_centimes: Math.max(
        0,
        Math.round(Number(config.negativeVariancePinThresholdCentimes ?? 50000))
      ),
      trade_preset_id: config.tradePresetId || null,
      enabled_modules: config.enabledModules ?? null,
      disabled_modules: config.disabledModules ?? null,
      terminology_overrides: config.terminologyOverrides ?? null,
      active_field_sets: config.activeFieldSets ?? null,
      default_document_template: config.defaultDocumentTemplate || null,
      invoice_footer: config.invoiceFooter || null,
      rewards_policy: config.rewardsPolicy ?? null,
      is_active: true,
      staff_id: trace.staff_id,
      updated_by_staff_id: trace.updated_by_staff_id,
      device_id: trace.device_id,
      updated_at: new Date().toISOString(),
    };

    return syncCoordinator.mutateOrQueueUpsert('business_configs', payload, {
      onConflict: 'business_id',
      expectedVersion: config.version,
      entityType: 'BusinessConfig',
      entityLabel: config.businessId,
      localData: payload,
    });
  },

  async upsertBusinessConfigAtomic(
    config: BusinessCategoryConfig,
    ctx?: { branchId?: string }
  ) {
    const mirroredSettings = {
      ...(config.categorySettings || {}),
      ...(config.fiscalCalendar ? { __fiscalCalendar: config.fiscalCalendar } : {}),
      ...(config.numberingSeries ? { __numberingSeries: config.numberingSeries } : {}),
      ...(config.defaultTemplateIds ? { __defaultTemplateIds: config.defaultTemplateIds } : {}),
      ...(config.currencyLocked !== undefined ? { __currencyLocked: config.currencyLocked } : {}),
      ...(config.tradePresetId !== undefined ? { __tradePresetId: config.tradePresetId } : {}),
      ...(config.enabledModules !== undefined ? { __enabledModules: config.enabledModules } : {}),
      ...(config.disabledModules !== undefined ? { __disabledModules: config.disabledModules } : {}),
      ...(config.terminologyOverrides !== undefined
        ? { __terminologyOverrides: config.terminologyOverrides }
        : {}),
      ...(config.activeFieldSets !== undefined ? { __activeFieldSets: config.activeFieldSets } : {}),
      ...(config.defaultDocumentTemplate !== undefined
        ? { __defaultDocumentTemplate: config.defaultDocumentTemplate }
        : {}),
      ...(config.invoiceFooter !== undefined ? { __invoiceFooter: config.invoiceFooter } : {}),
      ...(config.rewardsPolicy !== undefined ? { __rewardsPolicy: config.rewardsPolicy } : {}),
    };

    return syncCoordinator.rpcOrQueue(
      'upsert_business_config',
      {
        p_business_id: toValidUuid(config.businessId),
        p_branch_id: config.branchId
          ? toValidUuid(config.branchId)
          : ctx?.branchId
          ? toValidUuid(ctx.branchId)
          : null,
        p_category: config.category,
        p_currency: config.currency || 'DZD',
        p_default_tva_rate: Number(config.defaultTvaRate ?? 19),
        p_apply_timbre_fiscal: Boolean(config.applyTimbreFiscal),
        p_fiscal_ids: config.fiscalProfile || {},
        p_onboarding_context: config.onboardingContext || {},
        p_category_settings: mirroredSettings,
        p_setup_state: config.setupState || { dismissed: false },
        p_expected_version: config.version ?? null,
        p_device_id: getActiveDeviceId(),
        p_neg_variance_pin_threshold_centimes: Math.max(
          0,
          Math.round(Number(config.negativeVariancePinThresholdCentimes ?? 50000))
        ),
      },
      {
        table: 'business_configs',
        recordId: config.id,
        expectedVersion: config.version,
        entityType: 'BusinessConfig',
        entityLabel: config.businessId,
        localData: config as any,
      }
    );
  },

  async updateBusinessIdentity(params: {
    businessId: string;
    name: string;
    displayName?: string;
    address?: string;
    phone?: string;
    email?: string;
    logoUrl?: string;
    expectedVersion?: number;
  }) {
    const rpcRes = await syncCoordinator.rpcOrQueue(
      'update_business_identity',
      {
        p_business_id: toValidUuid(params.businessId),
        p_name: params.name,
        p_display_name: params.displayName || params.name,
        p_address: params.address || null,
        p_phone: params.phone || null,
      },
      {
        table: 'businesses',
        recordId: params.businessId,
        expectedVersion: params.expectedVersion,
        entityType: 'Business',
        entityLabel: params.name,
        localData: params,
      }
    );
    if ((params.logoUrl !== undefined || params.email !== undefined) && isUuid(params.businessId)) {
      const client = getSupabaseClient();
      if (client) {
        try {
          const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
          if (params.logoUrl !== undefined) patch.logo_url = params.logoUrl || null;
          if (params.email !== undefined) patch.email = params.email || null;
          const updQuery = (client as any)
            .from('businesses')
            .update(patch)
            .eq('id', params.businessId);
          const { data: updData, error: updErr } = await (
            typeof updQuery?.select === 'function' ? updQuery.select('id') : updQuery
          );
          if (updErr || (Array.isArray(updData) && updData.length === 0)) {
            const msg = updErr?.message || 'ROW_NOT_FOUND_OR_RLS_DENIED';
            console.warn('[configService] logo_url/email sync failed:', msg);
            const failRes = {
              success: false,
              queued: false,
              permanentError: !updErr,
              error: msg,
            };
            recordSyncOutcome('businesses', params.businessId, failRes);
            return failRes;
          }
        } catch (err: any) {
          const msg = err?.message || String(err);
          console.warn('[configService] logo_url/email sync skipped:', msg);
          const failRes = {
            success: false,
            queued: false,
            error: msg,
          };
          recordSyncOutcome('businesses', params.businessId, failRes);
          return failRes;
        }
      }
    }
    return rpcRes;
  },

  async fetchCategoryFormules(
    accountId: string,
    businessId?: string,
    updatedAfter?: string | null
  ): Promise<CategoryFormule[]> {
    const client = getSupabaseClient();
    if (!client || !isUuid(accountId)) return [];

    try {
      const rows = await fetchAllPages<any>(
        (from, to) => {
          let query = (client as any)
            .from('category_formules')
            .select(
              'id, account_id, business_id, branch_id, category, formule_type, code, name, description, price_amount, rate_percent, duration_value, duration_unit, currency, tax_rate, metadata, is_active, sort_order, version, created_at, updated_at'
            )
            .eq('account_id', accountId)
            .is('deleted_at', null)
            .order('sort_order', { ascending: true })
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
      return rows.map(mapCategoryFormuleFromDb);
    } catch (error: any) {
      console.warn('[configService] fetchCategoryFormules failed:', error?.message || error);
      return [];
    }
  },

  async upsertCategoryFormule(
    formule: CategoryFormule,
    ctx: { accountId: string; businessId: string; branchId?: string; staffId?: string }
  ) {
    const trace = buildTraceEnvelope({
      accountId: formule.accountId || ctx.accountId,
      businessId: formule.businessId || ctx.businessId,
      branchId: formule.branchId || ctx.branchId || ctx.businessId,
      staffId: ctx.staffId,
    });

    const payload = {
      id: toValidUuid(formule.id),
      account_id: trace.account_id,
      business_id: toValidUuid(formule.businessId || ctx.businessId),
      branch_id: formule.branchId ? toValidUuid(formule.branchId) : trace.branch_id,
      category: formule.category,
      formule_type: formule.formuleType,
      code: formule.code || null,
      name: formule.name,
      description: formule.description || null,
      price_amount: Number(formule.priceAmount ?? 0),
      rate_percent: Number(formule.ratePercent ?? 0),
      duration_value: Math.max(0, Math.round(Number(formule.durationValue ?? 0))),
      duration_unit: formule.durationUnit || 'days',
      currency: formule.currency || 'DZD',
      tax_rate: Number(formule.taxRate ?? 19),
      metadata: formule.metadata || {},
      is_active: Boolean(formule.isActive),
      sort_order: Number(formule.sortOrder ?? 0),
      staff_id: trace.staff_id,
      updated_by_staff_id: trace.updated_by_staff_id,
      device_id: trace.device_id,
      updated_at: new Date().toISOString(),
    };

    return syncCoordinator.mutateOrQueueUpsert('category_formules', payload, {
      expectedVersion: formule.version,
      entityType: 'CategoryFormule',
      entityLabel: formule.name,
      localData: payload,
    });
  },

  async deleteCategoryFormule(formuleId: string, deletedByStaffId?: string): Promise<boolean> {
    const res = await syncCoordinator.softDeleteRow('category_formules', formuleId, deletedByStaffId);
    return res.success;
  },
};
