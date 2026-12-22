import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeServerRoleRank,
  isAllowedInviteRoleString,
  isBlockedIpAddress,
  isNonStandardNumericHost,
  validateOutboundWebhookTarget,
  escapeXml,
  sanitizeEmailHtml,
  sanitizeSvgStrictServer,
  sanitizeAttachmentFilename,
  checkAndRecordWebhookReplay,
  resetWebhookReplayCacheForTests,
  checkCardUnlockLockout,
  recordCardUnlockFailure,
  clearCardUnlockFailures,
  cardPatchSchema,
  sanitizeSiteSnapshotFields,
  sanitizeFunnelMetadata,
  securityPolicyUpdateSchema,
  autoIdSignSchema,
} from './securityHelpers';
import {
  issueActingStaffToken,
  verifyActingStaffToken,
  revokeActingStaffJti,
  clearPinLockoutsForTests,
} from './actingStaffAuth';
import { hashRecoveryCode } from './mfaService';
import {
  lookupCustomerTrackingStatus,
  recordSiteBeaconEvent,
  resolveSiteBySlugOrHost,
  setParcelTrackingProjection,
  syncPublicSiteSnapshotToServer,
} from './publicSiteEngine';
import { validateFileForBucket } from '../lib/supabase/services/storageService';
import {
  validateVaultUploadFile,
  validateSignatureSvg,
  buildLegalPortalTokenAndUrl,
} from '../utils/legalDepth';
import { sanitizeSvgMarkup } from '../website/illustrations/generator';

describe('Security Hardening Regression Tests', () => {
  beforeEach(() => {
    resetWebhookReplayCacheForTests();
    clearPinLockoutsForTests();
  });

  it('derives authoritative role ranks server-side', () => {
    assert.equal(computeServerRoleRank('owner'), 8);
    assert.equal(computeServerRoleRank('Owner'), 8);
    assert.equal(computeServerRoleRank('admin'), 6);
    assert.equal(computeServerRoleRank('branch manager'), 5);
    assert.equal(computeServerRoleRank('accountant'), 4);
    assert.equal(computeServerRoleRank('auditor'), 1);
    assert.equal(computeServerRoleRank('cashier'), 2);
    assert.equal(isAllowedInviteRoleString('manager'), true);
    assert.equal(isAllowedInviteRoleString('admin<script>'), false);
  });

  it('blocks private, loopback, metadata, NAT64, IPv4-mapped IPv6, and obfuscated hosts (SSRF)', async () => {
    for (const ip of [
      '127.0.0.1',
      '10.0.0.5',
      '172.16.0.1',
      '192.168.1.1',
      '169.254.169.254',
      '100.64.0.1',
      '0.0.0.0',
      '::1',
      '::ffff:127.0.0.1',
      '::ffff:7f00:0001',
      '::ffff:a9fe:a9fe',
      'fe80::1',
      'fc00::1',
      'fd12::1',
      '64:ff9b::127.0.0.1',
    ]) {
      assert.equal(isBlockedIpAddress(ip), true, `Expected ${ip} to be blocked`);
    }
    assert.equal(isBlockedIpAddress('8.8.8.8'), false);
    assert.equal(isNonStandardNumericHost('2130706433'), true);
    assert.equal(isNonStandardNumericHost('0x7f000001'), true);
    assert.equal(isNonStandardNumericHost('127.1'), true);
    assert.equal(isNonStandardNumericHost('0177.0.0.1'), true);

    const dnsRebindBlocked = await validateOutboundWebhookTarget(
      'https://evil.example.com/hook',
      true,
      async () => [{ address: '169.254.169.254', family: 4 }]
    );
    assert.equal(dnsRebindBlocked.ok, false);

    const httpProdBlocked = await validateOutboundWebhookTarget(
      'http://hooks.example.com/hook',
      true,
      async () => [{ address: '93.184.216.34', family: 4 }]
    );
    assert.equal(httpProdBlocked.ok, false);

    const credUrlBlocked = await validateOutboundWebhookTarget(
      'https://user:pass@hooks.example.com/hook',
      true,
      async () => [{ address: '93.184.216.34', family: 4 }]
    );
    assert.equal(credUrlBlocked.ok, false);

    const validHttps = await validateOutboundWebhookTarget(
      'https://hooks.example.com/hook',
      true,
      async () => [{ address: '93.184.216.34', family: 4 }]
    );
    assert.equal(validHttps.ok, true);
  });

  it('escapes XML and sanitizes HTML email bodies, filenames, and SVGs', () => {
    assert.equal(
      escapeXml('a<b>&"\''),
      'a&lt;b&gt;&amp;&quot;&apos;'
    );
    const cleanedEmail = sanitizeEmailHtml(
      '<p>Hello</p><script>alert(1)</script><img src="javascript:alert(2)" onerror="alert(3)" /><a href="https://example.com">Link</a>'
    );
    assert.ok(!cleanedEmail.includes('<script'));
    assert.ok(!cleanedEmail.includes('onerror'));
    assert.ok(!cleanedEmail.includes('javascript:'));
    assert.ok(cleanedEmail.includes('rel="noopener noreferrer"'));

    assert.equal(sanitizeAttachmentFilename('../../evil\r\nname.pdf'), 'evil__name.pdf');

    const safeSvg = sanitizeSvgStrictServer('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path d="M0 0L10 10"/></svg>');
    assert.equal(safeSvg.ok, true);
    const badSvg = sanitizeSvgStrictServer('<svg onload="alert(1)"><script>x()</script><path d="M0 0"/></svg>');
    if (badSvg.ok) {
      assert.ok(!badSvg.svg.includes('<script'));
      assert.ok(!badSvg.svg.includes('onload'));
    }

    assert.equal(
      sanitizeSvgMarkup('<svg><style>@import url(https://evil.test/x.css)</style></svg>').ok,
      false
    );
    assert.equal(
      sanitizeSvgMarkup('<svg><use href="javascript:alert(1)"/></svg>').ok,
      false
    );
    assert.equal(
      sanitizeSvgMarkup('<svg><a href="&#x6a;avascript:alert(1)"></a></svg>').ok,
      false
    );
  });

  it('enforces replay guard on webhooks and lockout on card unlock', () => {
    const now = Date.now();
    const first = checkAndRecordWebhookReplay({
      timestampRaw: String(Math.floor(now / 1000)),
      nonceRaw: 'evt_1',
      payloadHash: 'hash_a',
      nowMs: now,
    });
    assert.equal(first.ok, true);
    const dup = checkAndRecordWebhookReplay({
      timestampRaw: String(Math.floor(now / 1000)),
      nonceRaw: 'evt_1',
      payloadHash: 'hash_a',
      nowMs: now + 1000,
    });
    assert.equal(dup.ok, false);
    const stale = checkAndRecordWebhookReplay({
      timestampRaw: String(Math.floor((now - 10 * 60_000) / 1000)),
      nonceRaw: 'evt_2',
      payloadHash: 'hash_b',
      nowMs: now,
    });
    assert.equal(stale.ok, false);

    const cardKey = 'card_lock_test_1';
    clearCardUnlockFailures(cardKey);
    for (let i = 0; i < 4; i++) {
      const f = recordCardUnlockFailure(cardKey, now);
      assert.equal(f.locked, false);
    }
    const fifth = recordCardUnlockFailure(cardKey, now);
    assert.equal(fifth.locked, true);
    assert.equal(checkCardUnlockLockout(cardKey, now + 1000).locked, true);
    clearCardUnlockFailures(cardKey);
    assert.equal(checkCardUnlockLockout(cardKey, now + 1000).locked, false);
  });

  it('enforces strict mass-assignment schemas and preserves server-owned site fields', () => {
    assert.equal(
      cardPatchSchema.safeParse({ brandHex: '#123456', tenantId: 'evil-tenant' }).success,
      false
    );
    assert.equal(
      cardPatchSchema.safeParse({ logoUrl: 'javascript:alert(1)' }).success,
      false
    );
    assert.equal(
      cardPatchSchema.safeParse({ brandHex: '#123456', displayName: 'VIP Member' }).success,
      true
    );
    assert.equal(
      securityPolicyUpdateSchema.safeParse({ businessId: 'b1', owner2faEnabled: false }).success,
      false
    );
    assert.equal(
      autoIdSignSchema.safeParse({ entityId: 'e1', ttlSeconds: 999999999 }).success,
      false
    );

    const sanitizedSite = sanitizeSiteSnapshotFields(
      {
        id: 'site_1',
        slug: 'my-shop',
        status: 'published',
        planFlags: { pro: true },
        suspensionReason: null,
      },
      {
        id: 'site_1',
        status: 'suspended',
        planFlags: { pro: false },
        suspensionReason: 'policy_violation',
        slugHistory: ['old-shop'],
      },
      'real-business-id'
    );
    assert.equal(sanitizedSite.businessId, 'real-business-id');
    assert.equal(sanitizedSite.status, 'suspended');
    assert.deepEqual(sanitizedSite.planFlags, { pro: false });
    assert.equal(sanitizedSite.suspensionReason, 'policy_violation');
    assert.deepEqual(sanitizedSite.slugHistory, ['old-shop']);

    const cleanMeta = sanitizeFunnelMetadata({ ok: 'value', bad: { nested: true } });
    assert.equal(cleanMeta.ok, 'value');
    assert.equal('bad' in cleanMeta, false);
  });

  it('supports acting-staff jti revocation and scrypt per-code recovery hashes', () => {
    const issued = issueActingStaffToken({
      businessId: 'biz_sec_1',
      staffId: 'stf_sec_1',
      staffName: 'Test Cashier',
      role: 'cashier',
      roleRank: 2,
      branchId: 'br_1',
      ttlSeconds: 300,
    });
    const verified = verifyActingStaffToken(issued.token);
    assert.equal(verified.valid, true);
    assert.ok(verified.claims?.jti);
    assert.ok(verified.claims?.absExp);

    revokeActingStaffJti(verified.claims!.jti, verified.claims!.exp);
    const afterRevoke = verifyActingStaffToken(issued.token);
    assert.equal(afterRevoke.valid, false);
    assert.equal(afterRevoke.claims, null);

    const h1 = hashRecoveryCode('ABCD-2345', 'biz_1');
    const h2 = hashRecoveryCode('ABCD-2345', 'biz_1');
    assert.ok(h1.startsWith('sc1$'));
    assert.notEqual(h1, h2);
  });

  it('blocks SVG in public site-assets, hardens legal uploads/signatures, and uses random portal tokens', () => {
    assert.equal(
      validateFileForBucket('site-assets', { name: 'hero.svg', type: 'image/svg+xml', size: 512 }).valid,
      false
    );
    assert.equal(
      validateFileForBucket('site-assets', { name: 'hero.png', type: 'image/png', size: 512 }).valid,
      true
    );

    assert.equal(
      validateVaultUploadFile({ name: 'shell.html', type: 'text/html', size: 100 }).ok,
      false
    );
    assert.equal(
      validateVaultUploadFile({ name: 'doc.pdf', type: '', size: 100 }).ok,
      false
    );
    assert.equal(
      validateVaultUploadFile({ name: 'doc.pdf', type: 'application/pdf', size: 100 }).ok,
      true
    );

    assert.equal(
      validateSignatureSvg('<svg><path d="M0 0"/><script>alert(1)</script></svg>').valid,
      false
    );
    assert.equal(
      validateSignatureSvg('<svg><path d="M0 0" onload="alert(1)"/></svg>').valid,
      false
    );
    assert.equal(
      validateSignatureSvg('<svg><path d="M0 0 L10 10"/></svg>').valid,
      true
    );

    const t1 = buildLegalPortalTokenAndUrl('mat_1', 'DOS-1');
    const t2 = buildLegalPortalTokenAndUrl('mat_1', 'DOS-1');
    assert.ok(t1.token.startsWith('lpr_'));
    assert.notEqual(t1.token, t2.token);
  });

  it('requires phone last 4 digits on public order tracking and caps beacon UTM cardinality', () => {
    const slug = `sec-track-${Date.now()}`;
    syncPublicSiteSnapshotToServer({
      id: `site_${Date.now()}`,
      accountId: 'acc_track_1',
      businessId: 'biz_track_1',
      slug,
      status: 'published',
      draftContent: { title: 'Test Shop' },
      settings: {},
      catalogItems: [],
      versions: [],
      analytics: { views: 0, shares: 0, whatsappClicks: 0, callClicks: 0, submissions: 0, utmSources: {} },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    } as any);

    setParcelTrackingProjection('TRK-9001', {
      businessId: 'biz_track_1',
      status: 'in_transit',
      updatedAt: new Date().toISOString(),
      wilayaName: 'Algiers',
      phoneLast4: '4321',
    });

    assert.equal(lookupCustomerTrackingStatus(slug, 'TRK-9001').found, false);
    assert.equal(lookupCustomerTrackingStatus(slug, 'TRK-9001', '9999').found, false);
    assert.equal(lookupCustomerTrackingStatus(slug, 'TRK-9001', '4321').found, true);

    for (let i = 0; i < 65; i++) {
      recordSiteBeaconEvent(slug, 'view', `src_${i}`);
    }
    recordSiteBeaconEvent(slug, 'view', 'src_final');
    const site = resolveSiteBySlugOrHost(slug);
    assert.ok(Object.keys(site?.analytics.utmSources || {}).length <= 50);
  });
});
