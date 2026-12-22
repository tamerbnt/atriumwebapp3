import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as clientMod from '../client';
import {
  __resetAuthenticatedFetchForTests,
  authenticatedFetch,
  generateEntityUuid,
  parseJsonSafe,
} from '../authenticatedFetch';
import {
  executeWithColumnFallback,
  extractMissingColumnName,
  filterSelectColumns,
  isMissingColumnSchemaError,
} from '../columnFallback';
import { buildTraceEnvelope, syncCoordinator } from '../syncCoordinator';
import { staffService } from '../services/staffService';
import type { StaffMember } from '../../../types/index';

describe('authenticatedFetch & parseJsonSafe', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    __resetAuthenticatedFetchForTests();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    globalThis.fetch = originalFetch;
    __resetAuthenticatedFetchForTests();
  });

  it('deduplicates concurrent 401 refreshes, clones custom headers, and retries once', async () => {
    let activeToken = 'stale-token';
    const refreshSession = vi.fn(async () => {
      await new Promise((r) => setTimeout(r, 15));
      activeToken = 'fresh-token';
      return { data: { session: { access_token: 'fresh-token' } }, error: null };
    });
    const getSession = vi.fn(async () => ({
      data: { session: { access_token: activeToken } },
      error: null,
    }));

    vi.spyOn(clientMod, 'getSupabaseClient').mockReturnValue({
      auth: { getSession, refreshSession },
    } as any);

    const seenAuths: Array<{ url: string; auth: string | null; stepUp: string | null; idem: string | null }> = [];
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      const auth = headers.get('Authorization');
      seenAuths.push({
        url: String(input),
        auth,
        stepUp: headers.get('x-step-up-token'),
        idem: headers.get('Idempotency-Key'),
      });
      if (auth === 'Bearer stale-token') {
        return new Response(JSON.stringify({ ok: false }), { status: 401 });
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }) as any;

    const [r1, r2] = await Promise.all([
      authenticatedFetch('/api/security/policy', {
        method: 'PUT',
        headers: { 'x-step-up-token': 'step-1', 'Idempotency-Key': 'idem-1' },
      }),
      authenticatedFetch('/api/staff/provision-access', {
        method: 'POST',
        headers: { 'Idempotency-Key': 'idem-2' },
      }),
    ]);

    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);
    expect(refreshSession).toHaveBeenCalledTimes(1);

    const retry1 = seenAuths.find((s) => s.url === '/api/security/policy' && s.auth === 'Bearer fresh-token');
    expect(retry1?.stepUp).toBe('step-1');
    expect(retry1?.idem).toBe('idem-1');

    const retry2 = seenAuths.find(
      (s) => s.url === '/api/staff/provision-access' && s.auth === 'Bearer fresh-token'
    );
    expect(retry2?.idem).toBe('idem-2');
  });

  it('caps 401 retry to a single attempt even if retry also returns 401', async () => {
    const refreshSession = vi.fn(async () => ({
      data: { session: { access_token: 'still-bad-token' } },
      error: null,
    }));
    vi.spyOn(clientMod, 'getSupabaseClient').mockReturnValue({
      auth: {
        getSession: vi.fn(async () => ({ data: { session: { access_token: 'old-token' } }, error: null })),
        refreshSession,
      },
    } as any);

    const fetchMock = vi.fn(async () => new Response('unauthorized', { status: 401 }));
    globalThis.fetch = fetchMock as any;

    const resp = await authenticatedFetch('/api/cards/sync', { method: 'POST' });
    expect(resp.status).toBe(401);
    expect(refreshSession).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('respects AbortSignal and does not retry an aborted request', async () => {
    const refreshSession = vi.fn(async () => ({
      data: { session: { access_token: 'new-token' } },
      error: null,
    }));
    vi.spyOn(clientMod, 'getSupabaseClient').mockReturnValue({
      auth: {
        getSession: vi.fn(async () => ({ data: { session: { access_token: 'old-token' } }, error: null })),
        refreshSession,
      },
    } as any);

    const controller = new AbortController();
    globalThis.fetch = vi.fn(async () => {
      controller.abort();
      return new Response('unauthorized', { status: 401 });
    }) as any;

    const resp = await authenticatedFetch('/api/email/send', { signal: controller.signal });
    expect(resp.status).toBe(401);
    expect(refreshSession).not.toHaveBeenCalled();
  });

  it('returns status 0 silently in nonBlocking mode when fetch throws', async () => {
    vi.spyOn(clientMod, 'getSupabaseClient').mockReturnValue(null);
    globalThis.fetch = vi.fn(async () => {
      throw new Error('network down');
    }) as any;

    const resp = await authenticatedFetch('/api/integrations/email/funnel', {}, { nonBlocking: true });
    expect(resp.status).toBe(0);
    expect(resp.ok).toBe(false);
  });

  it('parseJsonSafe handles non-JSON HTML 502 responses without throwing', async () => {
    const resp = new Response('<html><body>502 Bad Gateway</body></html>', { status: 502 });
    const parsed = await parseJsonSafe(resp);
    expect(parsed.ok).toBe(false);
    expect(parsed.status).toBe(502);
    expect(parsed.isJson).toBe(false);
    expect(parsed.data).toBeNull();
    expect(parsed.errorText).toContain('502 Bad Gateway');
  });

  it('generateEntityUuid returns valid RFC 4122 UUID v4 strings', () => {
    const id1 = generateEntityUuid();
    const id2 = generateEntityUuid();
    const uuidV4Re = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    expect(id1).toMatch(uuidV4Re);
    expect(id2).toMatch(uuidV4Re);
    expect(id1).not.toBe(id2);
  });
});

describe('columnFallback per-column schema drift handling', () => {
  it('extracts missing column identifiers from both PGRST204 and 42703 errors', () => {
    const pgrst = {
      code: 'PGRST204',
      message: "Could not find the 'plu_code' column of 'pos_products' in the schema cache",
    };
    const pg = {
      code: '42703',
      message: 'column pos_products.expiry_date does not exist',
    };
    expect(isMissingColumnSchemaError(pgrst)).toBe(true);
    expect(extractMissingColumnName(pgrst)).toBe('plu_code');
    expect(isMissingColumnSchemaError(pg)).toBe(true);
    expect(extractMissingColumnName(pg)).toBe('expiry_date');
  });

  it('strips only the missing optional column while preserving other extended columns', async () => {
    const seenPayloads: Array<Record<string, any>> = [];
    const { result, strippedColumns } = await executeWithColumnFallback(
      {
        id: '11111111-1111-4111-8111-111111111111',
        name: 'Coffee',
        variants: [{ label: 'Large' }],
        modifier_groups: [{ name: 'Milk' }],
        recipe_bom: [{ sku: 'BEAN-1' }],
        plu_code: '4011',
        version: 2,
      },
      async (payload) => {
        seenPayloads.push(payload);
        if ('plu_code' in payload) {
          return {
            success: false,
            queued: false,
            error: "Could not find the 'plu_code' column of 'pos_products' in the schema cache",
          };
        }
        return { success: true, queued: false };
      },
      {
        optionalColumns: ['variants', 'modifier_groups', 'recipe_bom', 'plu_code', 'version'],
        getError: (r) => r.error,
        shouldRetry: (r) => !r.success && !r.queued,
      }
    );

    expect(result.success).toBe(true);
    expect(strippedColumns).toEqual(['plu_code']);
    expect(seenPayloads).toHaveLength(2);
    expect(seenPayloads[1]).not.toHaveProperty('plu_code');
    expect(seenPayloads[1]).toHaveProperty('variants');
    expect(seenPayloads[1]).toHaveProperty('modifier_groups');
    expect(seenPayloads[1]).toHaveProperty('recipe_bom');
    expect(seenPayloads[1]).toHaveProperty('version', 2);
  });

  it('filterSelectColumns removes only the missing columns from SELECT lists', () => {
    const filtered = filterSelectColumns(
      'id, name, variants, modifier_groups, plu_code, unit, version',
      new Set(['plu_code'])
    );
    expect(filtered).toBe('id, name, variants, modifier_groups, unit, version');
  });

  it('stops retrying when the cap is reached', async () => {
    let calls = 0;
    const { result } = await executeWithColumnFallback(
      { id: '1', a: 1, b: 2, c: 3 },
      async () => {
        calls += 1;
        const missing = ['a', 'b', 'c'][calls - 1];
        return {
          success: false,
          queued: false,
          error: `column tbl.${missing} does not exist`,
        };
      },
      {
        optionalColumns: ['a', 'b', 'c'],
        maxRetries: 1,
        getError: (r) => r.error,
        shouldRetry: (r) => !r.success && !r.queued,
      }
    );
    expect(result.success).toBe(false);
    expect(calls).toBe(2); // initial + 1 retry
  });
});

describe('buildTraceEnvelope UUID normalization', () => {
  it('normalizes whitespace-only staffId to null and never hashes whitespace', () => {
    const env = buildTraceEnvelope({
      accountId: '11111111-1111-4111-8111-111111111111',
      businessId: '  22222222-2222-4222-8222-222222222222  ',
      branchId: '33333333-3333-4333-8333-333333333333',
      staffId: '   ',
    });
    expect(env.business_id).toBe('22222222-2222-4222-8222-222222222222');
    expect(env.staff_id).toBeNull();
    expect(env.updated_by_staff_id).toBeNull();
  });

  it('preserves valid UUID staffId and mirrors it to updated_by_staff_id', () => {
    const staffUuid = '44444444-4444-4444-8444-444444444444';
    const env = buildTraceEnvelope({
      accountId: '11111111-1111-4111-8111-111111111111',
      businessId: '22222222-2222-4222-8222-222222222222',
      branchId: '33333333-3333-4333-8333-333333333333',
      staffId: staffUuid,
    });
    expect(env.staff_id).toBe(staffUuid);
    expect(env.updated_by_staff_id).toBe(staffUuid);
  });
});

describe('staffService auth/profile payload & failure propagation', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const sampleStaff: StaffMember = {
    id: '55555555-5555-4555-8555-555555555555',
    tenantId: '11111111-1111-4111-8111-111111111111',
    facilityId: '33333333-3333-4333-8333-333333333333',
    accountId: '11111111-1111-4111-8111-111111111111',
    businessId: '22222222-2222-4222-8222-222222222222',
    branchId: '33333333-3333-4333-8333-333333333333',
    authUserId: '66666666-6666-4666-8666-666666666666',
    fullName: 'Amina Benali',
    email: 'amina@example.dz',
    phoneNumber: '0550112233',
    avatarId: 'avatar_01',
    role: 'Manager',
    roleKey: 'branch_manager',
    customJobTitle: 'Lead Stylist',
    gender: 'female',
    age: 29,
    address: 'Algiers',
    canLoginEmail: true,
    canLoginPhone: false,
    canLoginPin: true,
    mustChangePassword: true,
    salary: 65000,
    paymentDay: 1,
    paymentMethod: 'cash',
    status: 'active',
    isActive: true,
  } as StaffMember;

  it('includes auth_user_id, login flags, role_key, and profile columns in upsert payload', async () => {
    const spy = vi.spyOn(syncCoordinator, 'mutateOrQueueUpsert').mockResolvedValue({
      success: true,
      queued: false,
    } as any);

    const res = await staffService.createStaffWithResult(sampleStaff);
    expect(res.success).toBe(true);
    expect(spy).toHaveBeenCalledTimes(1);
    const [table, payload] = spy.mock.calls[0];
    expect(table).toBe('staff');
    expect(payload).toMatchObject({
      id: sampleStaff.id,
      auth_user_id: sampleStaff.authUserId,
      avatar_id: 'avatar_01',
      role_key: 'branch_manager',
      custom_job_title: 'Lead Stylist',
      gender: 'female',
      age: 29,
      address: 'Algiers',
      can_login_email: true,
      can_login_phone: false,
      can_login_pin: true,
      must_change_password: true,
    });
  });

  it('throws from createStaff on hard rejection and preserves queued offline writes', async () => {
    vi.spyOn(syncCoordinator, 'mutateOrQueueUpsert').mockResolvedValueOnce({
      success: false,
      queued: false,
      error: 'permission denied for table staff',
    } as any);
    await expect(staffService.createStaff(sampleStaff)).rejects.toThrow(/permission denied/i);

    vi.spyOn(syncCoordinator, 'mutateOrQueueUpsert').mockResolvedValueOnce({
      success: false,
      queued: true,
    } as any);
    const queuedRes = await staffService.createStaffWithResult(sampleStaff);
    expect(queuedRes.queued).toBe(true);
    expect(queuedRes.success).toBe(false);
  });
});

describe('202612230001 SQL migration static safety verification', () => {
  const migrationsDir = path.resolve(process.cwd(), 'supabase/migrations');
  const newMigrationPath = path.join(
    migrationsDir,
    '202612230001_staff_traceability_and_persistence_hardening.sql'
  );

  it('exists, sets search_path on all SECURITY DEFINER functions, returns staff_id, and attaches triggers only to verified 7-column tables', () => {
    const newSql = fs.readFileSync(newMigrationPath, 'utf8');

    // 1. All SECURITY DEFINER functions explicitly set search_path
    const definerBlocks = newSql.match(/SECURITY\s+DEFINER[\s\S]{0,120}/gi) || [];
    expect(definerBlocks.length).toBeGreaterThanOrEqual(3);
    for (const block of definerBlocks) {
      expect(block).toMatch(/SET\s+search_path\s+TO\s+'public'/i);
    }

    // 2. onboard_owner_account returns staff_id
    expect(newSql).toContain("'staff_id', v_staff_id");

    // 3. fn_enforce_traceability_envelope sets updated_by_staff_id on INSERT
    expect(newSql).toMatch(/IF\s+TG_OP\s*=\s*'INSERT'[\s\S]*?NEW\.updated_by_staff_id\s*:=\s*COALESCE/i);

    // 4. sale_items trigger does NOT reference nonexistent business_id / branch_id / updated_at
    const saleItemsFnMatch = newSql.match(
      /FUNCTION\s+public\.fn_enforce_sale_items_staff_trace\(\)[\s\S]*?\$function\$;/i
    );
    expect(saleItemsFnMatch).not.toBeNull();
    expect(saleItemsFnMatch![0]).not.toMatch(/NEW\.business_id|NEW\.branch_id|NEW\.updated_at/i);

    // 5. Parse all migration schemas to verify every table attached to fn_enforce_traceability_envelope()
    const files = fs
      .readdirSync(migrationsDir)
      .filter((f) => f.endsWith('.sql'))
      .sort();
    const tables = new Map<string, Set<string>>();

    for (const file of files) {
      const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
      const createRe = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:public\.)?([a-z0-9_]+)\s*\(([\s\S]*?)\n\s*\);/gi;
      let m: RegExpExecArray | null;
      while ((m = createRe.exec(sql))) {
        const tbl = m[1].toLowerCase();
        if (!tables.has(tbl)) tables.set(tbl, new Set());
        const cols = tables.get(tbl)!;
        for (const line of m[2].split('\n')) {
          const cm = line.match(
            /^\s*(?:"([^"]+)"|([a-zA-Z_][a-zA-Z0-9_]*))\s+(?:uuid|text|integer|bigint|numeric|boolean|timestamptz|timestamp|date|jsonb|json|double|real|smallint|serial|character|varchar)/i
          );
          if (cm) {
            const cname = (cm[1] || cm[2]).toLowerCase();
            if (!['constraint', 'primary', 'foreign', 'unique', 'check'].includes(cname)) cols.add(cname);
          }
        }
      }
      const alterRe = /ALTER\s+TABLE\s+(?:IF\s+EXISTS\s+)?(?:ONLY\s+)?(?:public\.)?([a-z0-9_]+)\s+([\s\S]*?);/gi;
      while ((m = alterRe.exec(sql))) {
        const tbl = m[1].toLowerCase();
        if (!tables.has(tbl)) continue;
        const cols = tables.get(tbl)!;
        const addRe = /ADD\s+COLUMN\s+(?:IF\s+NOT\s+EXISTS\s+)?([a-z0-9_]+)/gi;
        let am: RegExpExecArray | null;
        while ((am = addRe.exec(m[2]))) cols.add(am[1].toLowerCase());
      }
    }

    const extractArray = (name: string): string[] => {
      const m = newSql.match(new RegExp(`${name}\\s+text\\[\\]\\s*:=\\s*ARRAY\\[([\\s\\S]*?)\\];`, 'i'));
      expect(m).not.toBeNull();
      return Array.from(m![1].matchAll(/'([a-z0-9_]+)'/gi), (x) => x[1].toLowerCase());
    };

    const uniformTables = extractArray('v_uniform_tables');
    const coreTables = extractArray('v_core_tables');
    expect(uniformTables).toHaveLength(93);
    expect(coreTables).toEqual(['unified_documents', 'unified_payments', 'crm_parties', 'tasks']);

    const excluded = new Set([
      'products',
      'sales',
      'staff_invites',
      'staff_pin_lockouts',
      'staff',
      'devices',
      'members_directory',
      'platform_approval_rules',
      'security_workspace_policies',
      'staff_module_permissions',
      'registrations',
      'registration_requests',
    ]);

    for (const tbl of uniformTables) {
      expect(excluded.has(tbl)).toBe(false);
      const cols = tables.get(tbl);
      expect(cols, `table ${tbl} must exist in migration history`).toBeDefined();
      for (const req of ['account_id', 'business_id', 'branch_id', 'staff_id', 'created_at', 'updated_at']) {
        expect(cols!.has(req), `${tbl} missing ${req}`).toBe(true);
      }
    }

    for (const tbl of coreTables) {
      const cols = tables.get(tbl);
      expect(cols, `core table ${tbl} must exist in migration history`).toBeDefined();
      for (const req of ['account_id', 'business_id', 'branch_id', 'created_at', 'updated_at']) {
        expect(cols!.has(req), `${tbl} missing ${req}`).toBe(true);
      }
    }
  });
});
