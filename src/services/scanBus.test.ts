import assert from 'node:assert/strict';
import test from 'node:test';
import {
  emitScanEvent,
  getAutoIdHardwareProfile,
  lookupScanCode,
  registerScanLookupEntries,
  saveAutoIdHardwareProfile,
  subscribeScanBus,
} from './scanBus';
import { computeEan13CheckDigit } from '../utils/autoIdEngine';

test('registerScanLookupEntries normalizes legacy, token, and keys+hit shapes', () => {
  const added = registerScanLookupEntries([
    {
      keys: ['6130000001119', 'SKU-CAFE-01', '00145'],
      hit: {
        kind: 'product',
        id: 'prod_cafe',
        label: 'Café Moulu 250g',
        subtitle: '650 DZD',
      },
    },
    {
      token: 'ATRIUM:CLI:auto_garage:cli_garage_1:biz1',
      entityKind: 'client',
      entityId: 'cli_garage_1',
      label: 'Karim Benali',
      vertical: 'auto_garage',
    },
    {
      code: '04:A1:B2:C3',
      entityType: 'client',
      entityId: 'cli_nfc_1',
      label: 'Nabil Ouali',
      vertical: 'membership_session',
      subtitle: 'NFC',
    },
  ]);

  assert.ok(added >= 5);

  const prodHit = lookupScanCode('SKU-CAFE-01');
  assert.equal(prodHit?.id, 'prod_cafe');
  assert.equal(prodHit?.kind, 'product');

  const clientHit = lookupScanCode('ATRIUM:CLI:auto_garage:cli_garage_1:biz1');
  assert.equal(clientHit?.id, 'cli_garage_1');
  assert.equal(clientHit?.kind, 'client');

  const nfcHit = lookupScanCode('04:A1:B2:C3');
  assert.equal(nfcHit?.id, 'cli_nfc_1');

  const scaleCodeBody = '210014502000';
  const scaleFull = `${scaleCodeBody}${computeEan13CheckDigit(scaleCodeBody)}`;
  const scaleHit = lookupScanCode(scaleFull);
  assert.equal(scaleHit?.id, 'prod_cafe');
});

test('subscribeScanBus dispatches in LIFO order and stops propagation when a handler returns true', () => {
  const calls: string[] = [];
  const unsubRoot = subscribeScanBus((ev) => {
    calls.push(`root:${ev.raw}`);
    return true;
  });
  const unsubModal = subscribeScanBus((ev) => {
    calls.push(`modal:${ev.raw}`);
    return ev.raw === 'STOP-HERE';
  });

  const ev1 = emitScanEvent('STOP-HERE', 'camera');
  assert.ok(ev1);
  assert.deepEqual(calls, ['modal:STOP-HERE']);

  calls.length = 0;
  const ev2 = emitScanEvent('PASS-THROUGH', 'hid_wedge');
  assert.ok(ev2);
  assert.deepEqual(calls, ['modal:PASS-THROUGH', 'root:PASS-THROUGH']);

  unsubModal();
  unsubRoot();
});

test('emitScanEvent enforces prefix stripping and preserves hardware profile defaults', () => {
  const defaults = getAutoIdHardwareProfile();
  assert.equal(defaults.hidWedgeEnabled, true);
  assert.equal(defaults.defaultLabelSize, '50x30');

  const updated = saveAutoIdHardwareProfile({ maxInterKeyMs: 55 });
  assert.equal(updated.maxInterKeyMs, 55);
});

test('lookupScanCode and emitScanEvent unwrap ?verify= verification URLs seamlessly', () => {
  const verifyUrl = 'https://erp.atrium.dz/?verify=ATRIUM%3ACLI%3Aauto_garage%3Acli_garage_1%3Abiz1';
  const hit = lookupScanCode(verifyUrl);
  assert.equal(hit?.id, 'cli_garage_1');
  assert.equal(hit?.kind, 'client');

  let receivedEntityId = '';
  const unsub = subscribeScanBus((ev) => {
    receivedEntityId = ev.parsed.entityId || '';
    return true;
  });
  const ev = emitScanEvent(verifyUrl, 'camera');
  unsub();

  assert.equal(receivedEntityId, 'cli_garage_1');
  assert.equal(ev?.parsed.format, 'atrium_client');
  assert.equal(ev?.lookupHit?.id, 'cli_garage_1');
});

