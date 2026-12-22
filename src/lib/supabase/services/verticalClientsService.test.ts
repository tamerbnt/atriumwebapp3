import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getCachedVerticalClients,
  setCachedVerticalClients,
  verticalClientsService,
} from './verticalClientsService';
import { resetTabSyncBridgeForTests } from '../tabLeader';
import type { VerticalClientRecord } from '../../../types/index';

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
    removeItem(key: string) {
      store.delete(key);
    },
    clear() {
      store.clear();
    },
  };
}

const sampleRecord = (overrides: Partial<VerticalClientRecord> = {}): VerticalClientRecord => ({
  id: '00000000-0000-4000-8000-000000000101',
  accountId: 'acc_dz_01',
  businessId: 'biz_garage_01',
  branchId: 'br_alger_01',
  fullName: 'SARL Transport El Djazair',
  clientRole: 'Fleet',
  phone: '0550112233',
  email: 'flotte@eldjazair.dz',
  wilayaCode: '16',
  address: 'Zone Industrielle Oued Smar',
  nif: '001916001234567',
  rc: '16/00-0012345B19',
  balanceCentimes: 4500000,
  creditLimitCentimes: 20000000,
  loyaltyPoints: 120,
  lifecycleStage: 'vip',
  rfmTier: 'champion',
  cardToken: 'ATRIUM:CLI:auto_garage:00000000-0000-4000-8000-000000000101:biz_gara',
  barcodeValue: '6130000001015',
  nfcUid: '04AABBCCDD',
  tags: ['Flotte B2B', 'VIP'],
  meta: {
    insurance_company: 'SAA',
    driver_license_no: '16-99881',
  },
  version: 1,
  createdAt: '2026-12-01T08:00:00Z',
  updatedAt: '2026-12-01T08:00:00Z',
  ...overrides,
});

test('verticalClientsService caches, filters soft-deletes, and fetches per table and businessId', async () => {
  const prevWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = {
    localStorage: createMemoryStorage(),
  };

  try {
    const c1 = sampleRecord();
    const c2 = sampleRecord({
      id: '00000000-0000-4000-8000-000000000102',
      fullName: 'Deleted Client',
      deletedAt: '2026-12-02T00:00:00Z',
    });

    setCachedVerticalClients('garage_clients', 'biz_garage_01', [c1, c2]);
    const activeOnly = getCachedVerticalClients('garage_clients', 'biz_garage_01');
    assert.equal(activeOnly.length, 1);
    assert.equal(activeOnly[0].fullName, 'SARL Transport El Djazair');
    assert.equal(activeOnly[0].nfcUid, '04AABBCCDD');

    const fetched = await verticalClientsService.fetchClients(
      'garage_clients',
      'biz_garage_01',
      'br_alger_01'
    );
    assert.equal(fetched.length, 1);
    assert.equal(fetched[0].id, c1.id);
    assert.equal(fetched[0].tags.includes('VIP'), true);
  } finally {
    resetTabSyncBridgeForTests();
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  }
});

test('verticalClientsService upserts and deletes records cleanly in local-first cache', async () => {
  const prevWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = {
    localStorage: createMemoryStorage(),
  };

  try {
    const rec = sampleRecord({
      id: '00000000-0000-4000-8000-000000000202',
      businessId: 'biz_pos_01',
      fullName: 'Amine Retail VIP',
      clientRole: 'VIP',
      cardToken: 'ATRIUM:CLI:pos_inventory:202:biz_pos_',
      barcodeValue: '6130000002029',
    });

    await verticalClientsService.upsertClient('pos_customers', rec, 'staff_1');
    const cachedAfterInsert = getCachedVerticalClients('pos_customers', 'biz_pos_01');
    assert.equal(cachedAfterInsert.length, 1);
    assert.equal(cachedAfterInsert[0].fullName, 'Amine Retail VIP');

    await verticalClientsService.upsertClient(
      'pos_customers',
      { ...rec, balanceCentimes: 950000, loyaltyPoints: 340 },
      'staff_1'
    );
    const cachedAfterUpdate = getCachedVerticalClients('pos_customers', 'biz_pos_01');
    assert.equal(cachedAfterUpdate.length, 1);
    assert.equal(cachedAfterUpdate[0].balanceCentimes, 950000);
    assert.equal(cachedAfterUpdate[0].loyaltyPoints, 340);

    await verticalClientsService.deleteClient('pos_customers', rec, 'staff_1');
    const cachedAfterDelete = getCachedVerticalClients('pos_customers', 'biz_pos_01');
    assert.equal(cachedAfterDelete.length, 0);
  } finally {
    resetTabSyncBridgeForTests();
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  }
});
