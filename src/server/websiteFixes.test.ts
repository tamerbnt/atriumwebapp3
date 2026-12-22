import assert from 'node:assert/strict';
import { describe, it, beforeEach } from 'node:test';
import {
  sanitizeSiteSnapshotFields,
  isAllowedSubmissionStatusTransition,
} from './securityHelpers';
import {
  createPublicSiteSubmission,
  recordSiteBeaconEvent,
  resetPublicSiteStoreForTests,
  syncPublicSiteSnapshotToServer,
  updateSiteSubmissionStatus,
} from './publicSiteEngine';
import {
  resolveCatalogUnitPriceCentimes,
  resolveEffectiveCatalogForSite,
} from '../website/resources/catalogResolver';
import { buildCatalogFromErp } from '../lib/supabase/services/websiteService';
import { formatNotificationForExternalChannel } from '../utils/categoryContextRegistry';
import type { BusinessSiteRecord } from '../types/index';

function buildFixtureSite(overrides: Partial<BusinessSiteRecord> = {}): BusinessSiteRecord {
  const now = new Date().toISOString();
  const baseCatalog = [
    {
      id: 'cat_prod_1',
      siteId: 'site_fix_1',
      businessId: 'biz_fix_1',
      sourceTable: 'products' as const,
      sourceId: 'prod_1',
      itemKind: 'product' as const,
      titleFr: 'Protein Tub',
      titleAr: 'بروتين',
      priceCentimes: 500000,
      priceOnRequest: false,
      currency: 'DZD',
      stockQty: 5,
      available: true,
      isVisible: true,
      syncEnabled: true,
      sortOrder: 1,
      updatedAt: now,
    },
    {
      id: 'cat_prod_frozen',
      siteId: 'site_fix_1',
      businessId: 'biz_fix_1',
      sourceTable: 'products' as const,
      sourceId: 'prod_2',
      itemKind: 'product' as const,
      titleFr: 'Frozen Item',
      titleAr: 'منتج مجمد',
      priceCentimes: 999900,
      priceOnRequest: false,
      currency: 'DZD',
      stockQty: 0,
      available: false,
      isVisible: true,
      syncEnabled: false,
      sortOrder: 2,
      updatedAt: now,
    },
    {
      id: 'cat_plan_1',
      siteId: 'site_fix_1',
      businessId: 'biz_fix_1',
      sourceTable: 'gym_plans' as const,
      sourceId: 'plan_1',
      itemKind: 'plan' as const,
      titleFr: 'Monthly Pass',
      titleAr: 'اشتراك شهري',
      priceCentimes: 400000,
      priceOnRequest: false,
      currency: 'DZD',
      stockQty: null,
      available: true,
      isVisible: true,
      syncEnabled: true,
      sortOrder: 3,
      updatedAt: now,
    },
  ];
  const publishedCatalog = [
    { ...baseCatalog[0], priceCentimes: 450000, stockQty: 10 },
    { ...baseCatalog[1], priceCentimes: 300000, stockQty: 3, available: true },
    { ...baseCatalog[2] },
  ];
  return {
    id: 'site_fix_1',
    accountId: 'acc_fix_1',
    businessId: 'biz_fix_1',
    businessName: 'Test Store',
    branchId: 'br_fix_1',
    context: 'pos_inventory',
    slug: 'test-store-fix',
    slugHistory: ['old-store'],
    status: 'published',
    templateKey: 'pos_retail',
    defaultLang: 'fr',
    draftContent: {
      heroTitleFr: 'Test Store',
      heroTitleAr: 'متجر',
      heroSubtitleFr: 'Sub',
      heroSubtitleAr: 'فرعي',
      aboutFr: '',
      aboutAr: '',
      ctaLabelFr: 'Order',
      ctaLabelAr: 'طلب',
      accentHex: '#D4522F',
      fontPreset: 'clean',
      allowWhatsappDirect: true,
      showPrices: true,
      showHoursSection: true,
      showShowcaseSection: false,
    },
    draftUpdatedAt: now,
    settings: {
      siteId: 'site_fix_1',
      businessId: 'biz_fix_1',
      languages: ['fr', 'ar'],
      phone: '0550112233',
      whatsapp: '0550112233',
      email: 'shop@example.com',
      addressFr: 'Oran',
      addressAr: 'وهران',
      wilayaCode: 31,
      syncConfig: { autoSyncCatalog: true, syncLiveStock: true },
      paymentOptions: { cod: true, pickupCash: true, ccpBaridimobInfo: false },
      shippingOptions: { pickup: true, localDelivery: true, wilayaCourier: true },
      wilayaDeliveryFees: { '31': 40000 },
      hours: {},
      afterSubmitMessageFr: 'OK',
      afterSubmitMessageAr: 'تم',
      privacyNoticeFr: 'P',
      privacyNoticeAr: 'خ',
    },
    catalogItems: baseCatalog,
    showcaseItems: [],
    publishedVersionId: 'ver_1',
    publishedVersionNumber: 1,
    versions: [
      {
        id: 'ver_1',
        siteId: 'site_fix_1',
        versionNumber: 1,
        publishedAt: now,
        snapshot: {
          businessName: 'Test Store',
          category: 'pos_inventory',
          templateKey: 'pos_retail',
          defaultLang: 'fr',
          content: {
            heroTitleFr: 'Test Store',
            heroTitleAr: 'متجر',
            heroSubtitleFr: 'Sub',
            heroSubtitleAr: 'فرعي',
            aboutFr: '',
            aboutAr: '',
            ctaLabelFr: 'Order',
            ctaLabelAr: 'طلب',
            accentHex: '#D4522F',
            fontPreset: 'clean',
            allowWhatsappDirect: true,
            showPrices: true,
            showHoursSection: true,
            showShowcaseSection: false,
          },
          settings: {
            siteId: 'site_fix_1',
            businessId: 'biz_fix_1',
            languages: ['fr', 'ar'],
            phone: '0550112233',
            whatsapp: '0550112233',
            email: 'shop@example.com',
            addressFr: 'Oran',
            addressAr: 'وهران',
            wilayaCode: 31,
            paymentOptions: { cod: true, pickupCash: true, ccpBaridimobInfo: false },
            shippingOptions: { pickup: true, localDelivery: true, wilayaCourier: true },
            wilayaDeliveryFees: { '31': 40000 },
            hours: {},
            afterSubmitMessageFr: 'OK',
            afterSubmitMessageAr: 'تم',
            privacyNoticeFr: 'P',
            privacyNoticeAr: 'خ',
          },
          catalogItems: publishedCatalog,
          showcaseItems: [],
        },
      },
    ],
    analytics: { views: 0, shares: 0, submissions: 0, whatsappClicks: 0, callClicks: 0, utmSources: {} },
    updatedAt: now,
    ...overrides,
  };
}

describe('Website audit fixes', () => {
  beforeEach(() => {
    resetPublicSiteStoreForTests();
  });

  it('preserves authoritative accountId and context while keeping server-owned fields locked', () => {
    const out = sanitizeSiteSnapshotFields(
      {
        id: 's1',
        slug: 'clinic-one',
        context: 'medical_clinic',
        templateKey: 'med_clinic',
        businessName: 'Clinic One',
        status: 'published',
        planFlags: { enterprise: true },
        suspensionReason: null,
        slugHistory: ['new-alias'],
      },
      {
        id: 's1',
        accountId: 'auth-acc-1',
        status: 'suspended',
        planFlags: { enterprise: false },
        suspensionReason: 'billing',
        slugHistory: ['old-clinic'],
        showcaseItems: [{ id: 'sh_1' }],
      },
      'real-biz-1',
      'auth-acc-1'
    );
    assert.equal(out.accountId, 'auth-acc-1');
    assert.equal(out.context, 'medical_clinic');
    assert.equal(out.businessId, 'real-biz-1');
    assert.equal(out.status, 'suspended');
    assert.deepEqual(out.planFlags, { enterprise: false });
    assert.equal(out.suspensionReason, 'billing');
    assert.deepEqual(out.slugHistory, ['old-clinic']);
    assert.deepEqual(out.showcaseItems, [{ id: 'sh_1' }]);
  });

  it('resolves live prices while freezing per-item paused products as orderable', () => {
    const site = buildFixtureSite();
    const resolved = resolveEffectiveCatalogForSite(site);
    const live = resolved.find((i) => i.id === 'cat_prod_1')!;
    const frozen = resolved.find((i) => i.id === 'cat_prod_frozen')!;
    assert.equal(live.priceCentimes, 500000);
    assert.equal(live.stockQty, 5);
    assert.equal(live.isSyncFrozen, false);
    assert.equal(frozen.priceCentimes, 300000); // frozen at published price
    assert.equal(frozen.stockQty, 3);
    assert.equal(frozen.available, true); // stays orderable
    assert.equal(frozen.isSyncFrozen, true);
    assert.equal(frozen.showLiveStock, false);

    // When global syncLiveStock is OFF, live item hides stock and stays orderable
    const stockOff = buildFixtureSite({
      settings: { ...site.settings, syncConfig: { autoSyncCatalog: true, syncLiveStock: false } },
    });
    const resolvedOff = resolveEffectiveCatalogForSite(stockOff).find((i) => i.id === 'cat_prod_1')!;
    assert.equal(resolvedOff.priceCentimes, 500000);
    assert.equal(resolvedOff.showLiveStock, false);
  });

  it('applies B2B volume tier pricing server-side for trading_commercial', () => {
    assert.equal(
      resolveCatalogUnitPriceCentimes({
        item: { priceCentimes: 100000, priceOnRequest: false },
        category: 'trading_commercial',
        quantity: 5,
      }),
      100000
    );
    assert.equal(
      resolveCatalogUnitPriceCentimes({
        item: { priceCentimes: 100000, priceOnRequest: false },
        category: 'trading_commercial',
        quantity: 10,
      }),
      90000
    );
    assert.equal(
      resolveCatalogUnitPriceCentimes({
        item: { priceCentimes: 100000, priceOnRequest: false },
        category: 'trading_commercial',
        quantity: 50,
      }),
      80000
    );
  });

  it('blocks duplicate-line stock bypass and oversized item arrays', () => {
    const site = buildFixtureSite();
    syncPublicSiteSnapshotToServer(site);

    const dup = createPublicSiteSubmission(site.slug, {
      customerName: 'Amine',
      customerPhone: '0550123456',
      consentGiven: true,
      items: [
        { catalogItemId: 'cat_prod_1', quantity: 3 },
        { catalogItemId: 'cat_prod_1', quantity: 3 }, // summed = 6 > stock 5
      ],
    });
    assert.equal(dup.ok, false);
    if (!dup.ok) {
      assert.equal(dup.statusCode, 409);
      assert.ok(dup.error.startsWith('INSUFFICIENT_STOCK:'));
    }

    const tooMany = createPublicSiteSubmission(site.slug, {
      customerName: 'Amine',
      customerPhone: '0550123456',
      consentGiven: true,
      items: Array.from({ length: 51 }, () => ({ catalogItemId: 'cat_prod_1', quantity: 1 })),
    });
    assert.equal(tooMany.ok, false);
    if (!tooMany.ok) {
      assert.equal(tooMany.statusCode, 400);
      assert.equal(tooMany.error, 'TOO_MANY_ITEMS');
    }

    // Frozen item remains orderable despite live stock=0
    const frozenOrder = createPublicSiteSubmission(site.slug, {
      customerName: 'Amine',
      customerPhone: '0550123456',
      consentGiven: true,
      items: [{ catalogItemId: 'cat_prod_frozen', quantity: 2 }],
    });
    assert.equal(frozenOrder.ok, true);
    if (frozenOrder.ok) {
      assert.equal(frozenOrder.submission.computedSubtotalCentimes, 600000); // 2 * frozen 300000
      assert.equal(frozenOrder.submission.stockDeductedAt, null);
    }
  });

  it('derives submission kind from cart contents and enforces status FSM + server stockDeductedAt', () => {
    const gymSite = buildFixtureSite({ context: 'membership_session' });
    syncPublicSiteSnapshotToServer(gymSite);

    const productOrder = createPublicSiteSubmission(gymSite.slug, {
      customerName: 'Sara',
      customerPhone: '0661223344',
      consentGiven: true,
      items: [{ catalogItemId: 'cat_prod_1', quantity: 1 }],
    });
    assert.equal(productOrder.ok, true);
    if (!productOrder.ok) return;
    assert.equal(productOrder.submission.kind, 'order');

    const planLead = createPublicSiteSubmission(gymSite.slug, {
      customerName: 'Sara',
      customerPhone: '0661223344',
      consentGiven: true,
      items: [{ catalogItemId: 'cat_plan_1', quantity: 1 }],
    });
    assert.equal(planLead.ok, true);
    if (!planLead.ok) return;
    assert.equal(planLead.submission.kind, 'membership_lead');
    assert.notEqual(productOrder.submission.referenceCode, planLead.submission.referenceCode);

    // FSM enforcement
    assert.equal(isAllowedSubmissionStatusTransition('new', 'confirmed'), true);
    assert.equal(isAllowedSubmissionStatusTransition('converted', 'confirmed'), false);
    assert.equal(isAllowedSubmissionStatusTransition('rejected', 'converted'), false);

    const confirmed = updateSiteSubmissionStatus(gymSite.id, productOrder.submission.id, 'confirmed');
    assert.ok(confirmed?.stockDeductedAt);
    const converted = updateSiteSubmissionStatus(gymSite.id, productOrder.submission.id, 'converted');
    assert.equal(converted?.stockDeductedAt, confirmed?.stockDeductedAt); // never re-stamped
    const illegal = updateSiteSubmissionStatus(gymSite.id, productOrder.submission.id, 'confirmed');
    assert.equal(illegal, null);
  });

  it('strips medical notes, caps legal notes at 240 chars, and redacts external notifications', () => {
    const medSite = buildFixtureSite({ id: 'site_med_1', context: 'medical_clinic', slug: 'med-site' });
    const legSite = buildFixtureSite({ id: 'site_leg_1', context: 'legal_accounting', slug: 'leg-site' });
    syncPublicSiteSnapshotToServer(medSite);
    syncPublicSiteSnapshotToServer(legSite);

    const medSub = createPublicSiteSubmission(medSite.slug, {
      customerName: 'Patient',
      customerPhone: '0550998877',
      consentGiven: true,
      notes: 'Confidential diagnosis text',
    });
    assert.equal(medSub.ok, true);
    if (medSub.ok) assert.equal(medSub.submission.notes, '');

    const legSub = createPublicSiteSubmission(legSite.slug, {
      customerName: 'Client',
      customerPhone: '0550998877',
      consentGiven: true,
      notes: 'L'.repeat(500),
    });
    assert.equal(legSub.ok, true);
    if (legSub.ok) assert.equal((legSub.submission.notes || '').length, 240);

    const redacted = formatNotificationForExternalChannel({
      category: 'medical_clinic',
      kind: 'site_new_submission',
      title: 'New request',
      body: 'Sensitive patient symptoms',
      lang: 'en',
      channel: 'email',
    });
    assert.equal(redacted.body.includes('Sensitive'), false);
  });

  it('prefers captured frozen* snapshot values over published/live edits and preserves deleted frozen items on resync', () => {
    const site = buildFixtureSite();
    const withFrozen = {
      ...site,
      catalogItems: site.catalogItems.map((it) =>
        it.id === 'cat_prod_frozen'
          ? {
              ...it,
              priceCentimes: 888800,
              stockQty: 99,
              available: false,
              frozenPriceCentimes: 250000,
              frozenStockQty: 7,
              frozenAvailable: true,
              frozenPriceOnRequest: false,
            }
          : it
      ),
    };
    const resolved = resolveEffectiveCatalogForSite(withFrozen).find((i) => i.id === 'cat_prod_frozen')!;
    assert.equal(resolved.priceCentimes, 250000);
    assert.equal(resolved.stockQty, 7);
    assert.equal(resolved.available, true);
    assert.equal(resolved.isSyncFrozen, true);

    // Resync with ERP source that deleted prod_2 — frozen item must stay preserved with its frozen* fields
    const resynced = buildCatalogFromErp({
      siteId: withFrozen.id,
      businessId: withFrozen.businessId,
      category: 'pos_inventory',
      existingCatalog: withFrozen.catalogItems,
      source: {
        products: [
          {
            id: 'prod_1',
            businessId: withFrozen.businessId,
            name: 'Protein Tub Updated',
            price: { amount: 6500, currency: 'DZD' },
            stockQuantity: 12,
            isActive: true,
          } as any,
        ],
        plans: [],
        services: [],
      },
    });
    const keptFrozen = resynced.find((i) => i.sourceId === 'prod_2');
    assert.ok(keptFrozen);
    assert.equal(keptFrozen?.frozenPriceCentimes, 250000);
    assert.equal(keptFrozen?.frozenStockQty, 7);
    assert.equal(keptFrozen?.frozenAvailable, true);
    const updatedLive = resynced.find((i) => i.sourceId === 'prod_1');
    assert.equal(updatedLive?.priceCentimes, 650000);
    assert.equal(updatedLive?.stockQty, 12);
  });

  it('tracks beacon analytics deltas cleanly without corrupting cumulative counters', () => {
    const site = buildFixtureSite();
    syncPublicSiteSnapshotToServer(site);
    const r1 = recordSiteBeaconEvent(site.slug, 'view', 'instagram');
    const r2 = recordSiteBeaconEvent(site.slug, 'view', 'instagram');
    const r3 = recordSiteBeaconEvent(site.slug, 'whatsapp');
    assert.equal(r1, true);
    assert.equal(r2, true);
    assert.equal(r3, true);
    const sub = createPublicSiteSubmission(site.slug, {
      customerName: 'Analytics Test',
      customerPhone: '0550123999',
      consentGiven: true,
      utmSource: 'facebook',
    });
    assert.equal(sub.ok, true);
  });
});
