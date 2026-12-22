import { getSupabaseClient, isSupabaseConfigured, toValidUuid } from '../client';
import { getActiveDeviceId } from '../syncCoordinator';
import { publishTabSyncEvent, subscribeTabSyncEvents, withLeaderLock } from '../tabLeader';

export type ServerSequenceDocType =
  | 'z_report'
  | 'walk_in_ticket'
  | 'deposit_receipt'
  | 'salon_ticket'
  | 'payroll_run'
  | 'ncr'
  | 'inspection'
  | 'quittance'
  | 're_mandate'
  | 're_lease'
  | 're_fund_call'
  | 'mfg_alert'
  | 'mfg_maint'
  | 'mfg_fg_lot'
  | 'mfg_cut'
  | 'legal_inv'
  | 'legal_bailiff'
  | 'legal_arb'
  | 'legal_tpl'
  | 'legal_ledger'
  | 'log_parcel'
  | 'log_manifest'
  | 'log_discharge'
  | 'log_remittance'
  | 'log_waybill'
  | 'log_towing'
  | 'log_customs'
  | 'log_driver_pay'
  | 'btp_tender'
  | 'btp_avenant'
  | 'btp_req'
  | 'btp_guarantee'
  | 'btp_sub_stmt'
  | 'btp_incident'
  | 'btp_quick_quote';

export type DeviceBlockDocType = 'walk_in_ticket' | 'deposit_receipt' | 'salon_ticket';

export interface ServerSequenceAllocation {
  docType: ServerSequenceDocType;
  fiscalYear: number;
  seqNumber: number;
  prefix: string;
  formattedNumber: string;
}

export interface DeviceSequenceBlock {
  businessId: string;
  branchId: string;
  deviceId: string;
  docType: DeviceBlockDocType;
  fiscalYear: number;
  rangeStart: number;
  rangeEnd: number;
  nextNumber: number;
  prefix: string;
  allocatedAt: string;
}

export interface OfflineBlockAllocationResult {
  formattedNumber: string;
  seqNumber: number;
  fiscalYear: number;
  source: 'device_block' | 'server_rpc';
}

const DEVICE_BLOCKS_STORAGE_KEY = 'atrium_device_seq_blocks_v1';
const ALLOWED_DEVICE_BLOCK_TYPES = new Set<string>([
  'walk_in_ticket',
  'deposit_receipt',
  'salon_ticket',
]);

const DOC_PREFIX: Record<string, string> = {
  z_report: 'Z',
  walk_in_ticket: 'WI',
  deposit_receipt: 'DR',
  salon_ticket: 'SAL',
  payroll_run: 'PAY',
  ncr: 'NCR',
  inspection: 'INSP',
  quittance: 'QTC',
  re_mandate: 'MND',
  re_lease: 'BAIL',
  re_fund_call: 'APP',
  mfg_alert: 'ANDN',
  mfg_maint: 'MNT',
  mfg_fg_lot: 'PFG',
  mfg_cut: 'CUT',
  legal_inv: 'HNR',
  legal_bailiff: 'HUI',
  legal_arb: 'ARB',
  legal_tpl: 'TPL',
  legal_ledger: 'EXP',
  log_parcel: 'AWB',
  log_manifest: 'LVR',
  log_discharge: 'DECH',
  log_remittance: 'REM',
  log_waybill: 'FRT',
  log_towing: 'TOW',
  log_customs: 'D10',
  log_driver_pay: 'LPAY',
  btp_tender: 'AO',
  btp_avenant: 'AVN',
  btp_req: 'BSM',
  btp_guarantee: 'CAU',
  btp_sub_stmt: 'ST',
  btp_incident: 'HSE',
  btp_quick_quote: 'DEVB',
};

export function formatSequenceNumber(docType: ServerSequenceDocType, fiscalYear: number, seqNumber: number): string {
  const prefix = DOC_PREFIX[docType] || 'DOC';
  return `${prefix}-${fiscalYear}-${String(seqNumber).padStart(5, '0')}`;
}

export function getCachedDeviceBlocks(): DeviceSequenceBlock[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(DEVICE_BLOCKS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveCachedDeviceBlocks(blocks: DeviceSequenceBlock[]): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(DEVICE_BLOCKS_STORAGE_KEY, JSON.stringify(blocks));
      publishTabSyncEvent('sequence_block_updated', DEVICE_BLOCKS_STORAGE_KEY, { count: blocks.length });
    }
  } catch (err) {
    console.warn('[sequenceService] Failed to persist device blocks cache:', err);
  }
}

export function clearCachedDeviceBlocks(): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(DEVICE_BLOCKS_STORAGE_KEY);
      publishTabSyncEvent('sequence_block_updated', DEVICE_BLOCKS_STORAGE_KEY, { count: 0 });
    }
  } catch (err) {
    console.warn('[sequenceService] Failed to clear device blocks cache:', err);
  }
}

export function subscribeDeviceBlockChanges(listener: () => void): () => void {
  return subscribeTabSyncEvents((ev) => {
    if (ev.topic === 'sequence_block_updated' || ev.storageKey === DEVICE_BLOCKS_STORAGE_KEY) {
      listener();
    }
  });
}

export function seedLocalDeviceBlock(block: DeviceSequenceBlock): void {
  if (!ALLOWED_DEVICE_BLOCK_TYPES.has(block.docType)) {
    throw new Error(`DEVICE_BLOCK_UNSUPPORTED_DOC_TYPE: ${block.docType}`);
  }
  const existing = getCachedDeviceBlocks().filter(
    (b) =>
      !(
        b.businessId === block.businessId &&
        b.branchId === block.branchId &&
        b.deviceId === block.deviceId &&
        b.docType === block.docType &&
        b.fiscalYear === block.fiscalYear &&
        b.rangeStart === block.rangeStart
      )
  );
  existing.push(block);
  saveCachedDeviceBlocks(existing);
}

export const sequenceService = {
  /**
   * Allocates a strict gap-free sequential number on the Supabase server via
   * `allocate_sequence_number`. Never falls back to device blocks for Z-reports or fiscal docs.
   */
  async allocateServerSequence(ctx: {
    businessId: string;
    branchId: string;
    docType: ServerSequenceDocType;
    fiscalYear?: number;
  }): Promise<{ data?: ServerSequenceAllocation; error?: string }> {
    if (!ctx.businessId || !ctx.branchId) {
      return { error: 'Missing businessId or branchId for server sequence allocation.' };
    }
    const client = getSupabaseClient();
    if (!client || !isSupabaseConfigured()) {
      return { error: 'Server connection required for sequential document numbering.' };
    }

    const year = ctx.fiscalYear ?? new Date().getFullYear();
    try {
      const { data, error } = await (client as any).rpc('allocate_sequence_number', {
        p_business_id: toValidUuid(ctx.businessId),
        p_branch_id: toValidUuid(ctx.branchId),
        p_doc_type: ctx.docType,
        p_fiscal_year: year,
      });

      if (error || !data) {
        return { error: error?.message || 'Sequence allocation RPC failed.' };
      }

      return {
        data: {
          docType: (data.doc_type || ctx.docType) as ServerSequenceDocType,
          fiscalYear: Number(data.fiscal_year ?? year),
          seqNumber: Number(data.seq_number),
          prefix: String(data.prefix || DOC_PREFIX[ctx.docType] || 'DOC'),
          formattedNumber: String(
            data.formatted_number || formatSequenceNumber(ctx.docType, year, Number(data.seq_number))
          ),
        },
      };
    } catch (err: any) {
      return { error: err?.message || 'Sequence allocation failed.' };
    }
  },

  /**
   * Reserves an offline device block strictly for walk-in tickets (`1.1`), deposit receipts (`3.9`),
   * or non-fiscal salon tickets (`1.3`). Fiscal invoices and Z-reports are explicitly rejected.
   */
  async reserveDeviceBlock(ctx: {
    businessId: string;
    branchId: string;
    docType: DeviceBlockDocType;
    blockSize?: number;
    fiscalYear?: number;
    deviceId?: string;
  }): Promise<{ block?: DeviceSequenceBlock; error?: string }> {
    if (!ALLOWED_DEVICE_BLOCK_TYPES.has(ctx.docType as string)) {
      return { error: `DEVICE_BLOCK_UNSUPPORTED_DOC_TYPE: ${ctx.docType}` };
    }
    if (!ctx.businessId || !ctx.branchId) {
      return { error: 'Missing businessId or branchId for device sequence block reservation.' };
    }

    const client = getSupabaseClient();
    if (!client || !isSupabaseConfigured()) {
      return { error: 'Supabase connection required to reserve a new device sequence block.' };
    }

    const businessUuid = toValidUuid(ctx.businessId);
    const branchUuid = toValidUuid(ctx.branchId);
    const deviceId = ctx.deviceId || getActiveDeviceId();
    const year = ctx.fiscalYear ?? new Date().getFullYear();
    const blockSize = Math.min(500, Math.max(1, Math.floor(ctx.blockSize ?? 50)));

    return withLeaderLock(`atrium:seq:${businessUuid}:${branchUuid}:${ctx.docType}`, async () => {
      try {
        const { data, error } = await (client as any).rpc('reserve_sequence_block', {
          p_business_id: businessUuid,
          p_branch_id: branchUuid,
          p_device_id: deviceId,
          p_doc_type: ctx.docType,
          p_block_size: blockSize,
          p_fiscal_year: year,
        });

        if (error || !data) {
          return { error: error?.message || 'reserve_sequence_block RPC failed.' };
        }

        const block: DeviceSequenceBlock = {
          businessId: businessUuid,
          branchId: branchUuid,
          deviceId,
          docType: ctx.docType,
          fiscalYear: Number(data.fiscal_year ?? year),
          rangeStart: Number(data.range_start),
          rangeEnd: Number(data.range_end),
          nextNumber: Number(data.range_start),
          prefix: String(data.prefix || DOC_PREFIX[ctx.docType]),
          allocatedAt: new Date().toISOString(),
        };
        seedLocalDeviceBlock(block);
        return { block };
      } catch (err: any) {
        return { error: err?.message || 'Failed to reserve device sequence block.' };
      }
    });
  },

  /**
   * Consumes the next number from a cached device block (offline-safe) for walk-in tickets,
   * deposit receipts, or salon tickets, serialized across browser tabs via Web Locks.
   */
  async allocateFromDeviceBlock(ctx: {
    businessId: string;
    branchId: string;
    docType: DeviceBlockDocType;
    fiscalYear?: number;
    deviceId?: string;
    blockSize?: number;
  }): Promise<{ data?: OfflineBlockAllocationResult; error?: string }> {
    if (!ALLOWED_DEVICE_BLOCK_TYPES.has(ctx.docType as string)) {
      return { error: `DEVICE_BLOCK_UNSUPPORTED_DOC_TYPE: ${ctx.docType}` };
    }
    if (!ctx.businessId || !ctx.branchId) {
      return { error: 'Missing businessId or branchId for document numbering.' };
    }

    const businessUuid = toValidUuid(ctx.businessId);
    const branchUuid = toValidUuid(ctx.branchId);
    const deviceId = ctx.deviceId || getActiveDeviceId();
    const year = ctx.fiscalYear ?? new Date().getFullYear();

    return withLeaderLock(`atrium:seq:${businessUuid}:${branchUuid}:${ctx.docType}`, async () => {
      const blocks = getCachedDeviceBlocks();
      const idx = blocks.findIndex(
        (b) =>
          b.businessId === businessUuid &&
          b.branchId === branchUuid &&
          b.deviceId === deviceId &&
          b.docType === ctx.docType &&
          b.fiscalYear === year &&
          b.nextNumber <= b.rangeEnd
      );

      if (idx >= 0) {
        const block = blocks[idx];
        const seqNumber = block.nextNumber;
        blocks[idx] = { ...block, nextNumber: seqNumber + 1 };
        saveCachedDeviceBlocks(blocks);
        return {
          data: {
            seqNumber,
            fiscalYear: year,
            formattedNumber: formatSequenceNumber(ctx.docType, year, seqNumber),
            source: 'device_block',
          },
        };
      }

      const client = getSupabaseClient();
      if (!client || !isSupabaseConfigured()) {
        return {
          error: 'Supabase connection required to reserve a new device sequence block.',
        };
      }

      const blockSize = Math.min(500, Math.max(1, Math.floor(ctx.blockSize ?? 50)));
      try {
        const { data, error } = await (client as any).rpc('reserve_sequence_block', {
          p_business_id: businessUuid,
          p_branch_id: branchUuid,
          p_device_id: deviceId,
          p_doc_type: ctx.docType,
          p_block_size: blockSize,
          p_fiscal_year: year,
        });

        if (error || !data) {
          return {
            error:
              error?.message ||
              'No offline sequence block is cached on this device. Connect to reserve a sequence block.',
          };
        }

        const block: DeviceSequenceBlock = {
          businessId: businessUuid,
          branchId: branchUuid,
          deviceId,
          docType: ctx.docType,
          fiscalYear: Number(data.fiscal_year ?? year),
          rangeStart: Number(data.range_start),
          rangeEnd: Number(data.range_end),
          nextNumber: Number(data.range_start) + 1,
          prefix: String(data.prefix || DOC_PREFIX[ctx.docType]),
          allocatedAt: new Date().toISOString(),
        };
        const latestBlocks = getCachedDeviceBlocks().filter(
          (b) =>
            !(
              b.businessId === block.businessId &&
              b.branchId === block.branchId &&
              b.deviceId === block.deviceId &&
              b.docType === block.docType &&
              b.fiscalYear === block.fiscalYear &&
              b.rangeStart === block.rangeStart
            )
        );
        latestBlocks.push(block);
        saveCachedDeviceBlocks(latestBlocks);

        const seqNumber = Number(data.range_start);
        return {
          data: {
            seqNumber,
            fiscalYear: year,
            formattedNumber: formatSequenceNumber(ctx.docType, year, seqNumber),
            source: 'device_block',
          },
        };
      } catch (err: any) {
        return {
          error:
            err?.message ||
            'No offline sequence block is cached on this device. Connect to reserve a sequence block.',
        };
      }
    });
  },
};
