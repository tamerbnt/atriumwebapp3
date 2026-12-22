import { getSupabaseClient, isUuid, toValidUuid } from '../client';
import { fetchAllPages } from '../pagination';
import { buildTraceEnvelope, recordSyncOutcome, syncCoordinator } from '../syncCoordinator';
import type { CardEventRecord, CardRecord, CardStatus } from '../../cards/types';

export function mapCardFromDb(row: any): CardRecord {
  return {
    id: row.id,
    tenantId: row.account_id,
    businessId: row.business_id,
    clientId: row.client_id || '',
    clientName: row.client_name || '',
    vertical: row.vertical || 'membership_session',
    templateKey: row.template_key || 's1-roman',
    templateVersion: row.template_version != null ? Number(row.template_version) : 1,
    brandHex: row.brand_hex || '#E8643F',
    brandEffectiveHex: row.brand_effective_hex || row.brand_hex || '#E8643F',
    logoAssetId: row.logo_asset_id || null,
    logoUrl: row.logo_url || null,
    logoHasTransparency: Boolean(row.logo_has_transparency),
    logoEngraved: Boolean(row.logo_engraved),
    displayName: row.display_name || '',
    kindLabel: row.kind_label || undefined,
    cardNumber: row.card_number || '',
    tokenHash: row.token_hash || '',
    rotation: row.rotation != null ? Number(row.rotation) : 1,
    nfcUid: row.nfc_uid || null,
    nfcFitted: Boolean(row.nfc_fitted),
    nfcNdefWrittenAt: row.nfc_ndef_written_at || null,
    status: (row.status || 'active') as CardStatus,
    validUntil: row.valid_until || null,
    printBatchId: row.print_batch_id || null,
    createdAt: row.created_at,
    activatedAt: row.activated_at || null,
    revokedAt: row.revoked_at || null,
  };
}

export function mapCardEventFromDb(row: any): CardEventRecord {
  return {
    id: row.id,
    cardId: row.card_id,
    tenantId: row.account_id,
    type: row.type,
    actorId: row.actor_id || null,
    meta: row.meta && typeof row.meta === 'object' ? row.meta : {},
    at: row.at || row.created_at,
  };
}

export const cardService = {
  async fetchCards(accountId: string, businessId?: string): Promise<CardRecord[]> {
    const client = getSupabaseClient();
    if (!client || !isUuid(accountId)) return [];
    try {
      const rows = await fetchAllPages<any>(
        (from, to) => {
          let q = (client as any)
            .from('card')
            .select(
              'id, account_id, business_id, branch_id, client_id, client_name, vertical, template_key, template_version, brand_hex, brand_effective_hex, logo_asset_id, logo_url, logo_has_transparency, logo_engraved, display_name, kind_label, card_number, token_hash, rotation, nfc_uid, nfc_fitted, nfc_ndef_written_at, status, valid_until, print_batch_id, created_at, activated_at, revoked_at'
            )
            .eq('account_id', accountId)
            .is('deleted_at', null);
          if (businessId && isUuid(businessId)) {
            q = q.eq('business_id', businessId);
          }
          return q.order('created_at', { ascending: false }).range(from, to);
        },
        { throwOnError: true }
      );
      return rows.map(mapCardFromDb);
    } catch (err: any) {
      const code = String(err?.code || '');
      const msg = err?.message || String(err);
      const permanentError = ['42P01', 'PGRST205', '42501', '42703'].includes(code);
      console[permanentError ? 'error' : 'warn'](
        `[cardService] fetchCards failed${code ? ` (${code})` : ''}:`,
        msg
      );
      recordSyncOutcome('card', undefined, {
        success: false,
        queued: false,
        permanentError,
        error: msg,
      });
      return [];
    }
  },

  async fetchCardEvents(accountId: string, businessId?: string): Promise<CardEventRecord[]> {
    const client = getSupabaseClient();
    if (!client || !isUuid(accountId)) return [];
    try {
      const rows = await fetchAllPages<any>(
        (from, to) => {
          let q = (client as any)
            .from('card_event')
            .select('id, account_id, business_id, card_id, type, actor_id, meta, at, created_at')
            .eq('account_id', accountId)
            .is('deleted_at', null);
          if (businessId && isUuid(businessId)) {
            q = q.eq('business_id', businessId);
          }
          return q.order('at', { ascending: false }).range(from, to);
        },
        { throwOnError: true }
      );
      return rows.map(mapCardEventFromDb);
    } catch (err: any) {
      const code = String(err?.code || '');
      const msg = err?.message || String(err);
      const permanentError = ['42P01', 'PGRST205', '42501', '42703'].includes(code);
      console[permanentError ? 'error' : 'warn'](
        `[cardService] fetchCardEvents failed${code ? ` (${code})` : ''}:`,
        msg
      );
      recordSyncOutcome('card_event', undefined, {
        success: false,
        queued: false,
        permanentError,
        error: msg,
      });
      return [];
    }
  },

  async upsertCard(
    card: CardRecord,
    ctx?: { accountId?: string; branchId?: string; staffId?: string }
  ) {
    const trace = buildTraceEnvelope({
      accountId: card.tenantId || ctx?.accountId,
      businessId: card.businessId,
      branchId: ctx?.branchId || card.businessId,
      staffId: ctx?.staffId,
    });
    const payload = {
      id: toValidUuid(card.id),
      account_id: trace.account_id,
      business_id: toValidUuid(card.businessId),
      branch_id: trace.branch_id,
      client_id: card.clientId,
      client_name: card.clientName,
      vertical: card.vertical,
      template_key: card.templateKey,
      template_version: card.templateVersion || 1,
      brand_hex: card.brandHex,
      brand_effective_hex: card.brandEffectiveHex,
      logo_asset_id: card.logoAssetId || null,
      logo_url: card.logoUrl || null,
      logo_has_transparency: Boolean(card.logoHasTransparency),
      logo_engraved: Boolean(card.logoEngraved),
      display_name: card.displayName,
      kind_label: card.kindLabel || null,
      card_number: card.cardNumber,
      token_hash: card.tokenHash,
      rotation: card.rotation || 1,
      nfc_uid: card.nfcUid || null,
      nfc_fitted: Boolean(card.nfcFitted),
      nfc_ndef_written_at: card.nfcNdefWrittenAt || null,
      status: card.status,
      valid_until: card.validUntil || null,
      print_batch_id: card.printBatchId || null,
      activated_at: card.activatedAt || null,
      revoked_at: card.revokedAt || null,
      updated_at: new Date().toISOString(),
    };

    return syncCoordinator.mutateOrQueueUpsert('card', payload, {
      onConflict: 'id',
      entityType: 'Card',
      entityLabel: card.cardNumber,
      localData: payload,
    });
  },

  async appendCardEvent(
    event: CardEventRecord,
    businessId: string,
    ctx?: { accountId?: string; staffId?: string }
  ) {
    const trace = buildTraceEnvelope({
      accountId: event.tenantId || ctx?.accountId,
      businessId,
      staffId: ctx?.staffId,
    });
    const payload = {
      id: toValidUuid(event.id),
      account_id: trace.account_id,
      business_id: toValidUuid(businessId),
      card_id: toValidUuid(event.cardId),
      type: event.type,
      actor_id: event.actorId || null,
      meta: event.meta || {},
      at: event.at || new Date().toISOString(),
    };
    return syncCoordinator.mutateOrQueueUpsert('card_event', payload, {
      onConflict: 'id',
      entityType: 'CardEvent',
      entityLabel: event.type,
      localData: payload,
    });
  },
};
