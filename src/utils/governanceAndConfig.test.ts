import test, { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ALL_BUSINESS_CATEGORIES, getCategoryFiscalDefaults, getDefaultFiscalLicenseLabel, deriveCategoryConfigDefaultsFromOnboarding, createDefaultBusinessConfig, getFormuleKindForCategory, createStarterFormulesForCategory, validateFiscalProfile, validateCategoryFormule, isExecutiveRole, computeHomeSetupProgress } from './businessConfig';
import type { SetupEvaluationContext } from './businessConfig';
import type { Business, BusinessCategory, BusinessCategoryConfig, PlatformApprovalRequest, PlatformAttachmentRecord, FiscalProfile, PlatformPrintTemplate, BiSavedReport, Branch, Sale, StaffPayrollRunRecord, UnifiedDocument, UnifiedPayment, WmsStockLot } from '../types/index';
import { buildOtpAuthUri, consumeRecoveryCode, createDefaultSecurityPolicy, evaluatePinAttemptLockout, evaluateSessionIdleTimeout, generateRecoveryCodes, generateTotpSecretBase32, generateTotpToken, hashSecurityCode, maskTotpSecret, recordFailedPinAttempt, verifyTotpToken } from './securityPolicy';
import { assertCanMutate, canAccessRoute, getScreenAccessMode, isOtherRoleConfigured } from './routePermissions';
import { buildDefaultApprovalRules, buildTenantStoragePath, buildWebhookSignatureHeader, canPurgeAttachment, computeWebhookRetryState, evaluateApprovalRequirement, generateSignedAttachmentAccess, hmacSha256Hex, issuePlatformApiKeyPair, issueWebhookEndpointSecret, isValidWebhookEndpointUrl, sha256Hex, validateApprovalDecision, validateAttachmentUpload, verifyApiKeyAccess, verifyWebhookSignature } from './platformGovernanceEngine';
import { CATEGORY_GOVERNANCE_BLUEPRINTS, CORE_DOCUMENT_TEMPLATE_CATALOG, CORE_NUMBERING_SERIES_BLUEPRINTS, allocateSeriesNumber, buildDefaultNumberingSeriesForBusiness, buildPlatformDefaultTemplates, computeFiscalYearForDate, computeSeriesPeriodKey, createDefaultFiscalCalendar, evaluateFiscalDatePolicy, formatDocumentNumberPattern, formatLegalIdsSummaryLines, getCategoryGovernanceBlueprint, isTaxRegimeExonere, isTaxRegimeIfu, resolveEffectivePrintTemplate, resolveEffectiveTaxRate, resolveNextSeriesPreview } from './organizationGovernanceEngine';
import { buildBiReportCsv, buildBiReportPrintHtml, buildCanonicalBiKpiDefinitions, canDispatchScheduledReportNow, computeReceivablesAgingBuckets, evaluateBiKpiRegistry, resolveBiPeriodBounds, validateBiScheduleRecipients } from './biKpiRegistry';
import { createCollectionContract, mergeCollectionById } from '../lib/dataAccessContract';
import { CURRENT_STORAGE_CACHE_VERSION, STORAGE_CACHE_VERSION_KEY, getRegisteredVerticalCacheKeysByFamily, runStorageCacheMigrations } from './storageCacheMigration';
import type { StorageLike } from './storageCacheMigration';
import { REGISTERED_LOCAL_STORAGE_KEYS } from '../config/localStorageRegistry';
import { DOCUMENTED_RESERVED_TABLES, LEGACY_QUEUE_TABLE_ALIASES } from '../lib/supabase/schemaRegistry';
import { buildClientQrPassPayload, buildVerificationUrl, computeEan13CheckDigit, encodeAutoBarcode, encodeCode128, encodeEan13, extractAutoIdTokenFromInput, generateAlgerianEan13, generateIsoQrMatrix, isValidEan13, parseAtriumToken, parseScaleBarcode } from './autoIdEngine';

// --- Source: businessConfig.test.ts ---
describe("businessConfig.test.ts", () => {
function makeMinimalSetupContext(
  category: BusinessCategory,
  overrides: Partial<SetupEvaluationContext> = {}
): SetupEvaluationContext {
  const business: Business = {
    id: `biz_test_${category}`,
    accountId: 'acc_test',
    name: 'Test Atelier DZ',
    displayName: 'Test Atelier DZ',
    category,
    address: 'Alger Centre',
    phone: '0550 11 22 33',
    isActive: true,
    createdAt: '2026-01-01T00:00:00Z',
  };
  const config: BusinessCategoryConfig = createDefaultBusinessConfig(business, {
    wilayaCode: '16',
    teamScale: 'small',
    settlementStyle: 'b2b_tva',
  });
  return {
    business,
    config,
    staff: [],
    plans: [],
    schedule: [],
    servicesCatalog: [],
    salonWorkstations: [],
    products: [],
    receiptConfig: {
      headerTitle: 'Test Store',
      address: 'Alger',
      phone: '0550112233',
      footerMessage: 'Merci',
      showTaxBreakdown: true,
      showCashier: true,
      showBarcode: false,
    },
    categoryFormules: [],
    pmCollateralCatalog: [],
    rentableUnits: [],
    eduCourses: [],
    eduClassrooms: [],
    freelanceServices: [],
    freelanceClients: [],
    warehouses: [],
    medicalConsultations: [],
    garageOrders: [],
    reProperties: [],
    mfgWorkstations: [],
    mfgBomRecipes: [],
    legalMatters: [],
    logisticsTariffs: [],
    btpProjects: [],
    agriParcels: [],
    language: 'fr',
    ...overrides,
  };
}

test('all 16 categories have valid fiscal defaults, formule descriptors, and 5 setup steps', () => {
  assert.equal(ALL_BUSINESS_CATEGORIES.length, 16);

  for (const cat of ALL_BUSINESS_CATEGORIES) {
    const fiscal = getCategoryFiscalDefaults(cat);
    assert.ok(fiscal.currency, `${cat} should define a currency`);
    assert.ok(fiscal.defaultTvaRate >= 0 && fiscal.defaultTvaRate <= 19);
    assert.ok(Object.keys(fiscal.categorySettings).length > 0);

    const desc = getFormuleKindForCategory(cat);
    assert.ok(desc.titleEn && desc.titleFr && desc.titleAr);
    assert.ok(desc.formuleType);

    for (const lang of ['en', 'fr', 'ar'] as const) {
      const label = getDefaultFiscalLicenseLabel(cat, lang);
      assert.ok(label.length > 3, `missing license label for ${cat}/${lang}`);
    }

    const setupCtx = makeMinimalSetupContext(cat);
    const progress = computeHomeSetupProgress(setupCtx);
    assert.equal(progress.totalCount, 5, `${cat} should evaluate exactly 5 setup steps`);
    assert.equal(progress.steps.length, 5);
    assert.ok(progress.percent >= 0 && progress.percent <= 100);
    for (const step of progress.steps) {
      assert.ok(step.id && step.title && step.actionLabel);
      assert.ok(
        step.targetTab === 'business_fiscal' ||
          step.targetTab === 'formules' ||
          step.targetTab === 'branches_devices' ||
          step.targetTab === 'roles_access'
      );
    }
  }
});

test('onboarding context maps solo scale, wilaya, and B2B TVA settlement accurately', () => {
  const soloDerived = deriveCategoryConfigDefaultsFromOnboarding('freelance_solo', {
    wilayaCode: '31',
    teamScale: 'solo',
    settlementStyle: 'ccp_postal',
  });
  assert.equal(soloDerived.fiscalProfile.wilayaCode, '31');
  assert.equal(soloDerived.fiscalProfile.legalForm, 'AutoEntrepreneur');
  assert.equal(soloDerived.defaultTvaRate, 0);

  const b2bDerived = deriveCategoryConfigDefaultsFromOnboarding('trading_commercial', {
    wilayaCode: '16',
    teamScale: 'large',
    settlementStyle: 'b2b_tva',
  });
  assert.equal(b2bDerived.defaultTvaRate, 19);
  assert.equal(b2bDerived.applyTimbreFiscal, true);
  assert.equal(b2bDerived.categorySettings.requireLegalIdsOnFacture, true);
});

test('starter formules generate clean defaults for category_formules categories', () => {
  const biz = {
    id: 'biz_med_1',
    accountId: 'acc_1',
    name: 'Clinique El Shifa',
    category: 'medical_clinic' as const,
  };
  const cfg = createDefaultBusinessConfig(biz);
  const starters = createStarterFormulesForCategory(
    biz.category,
    biz.id,
    biz.accountId,
    undefined,
    cfg.currency,
    cfg.defaultTvaRate
  );
  assert.ok(starters.length >= 2);
  for (const frm of starters) {
    assert.equal(frm.businessId, 'biz_med_1');
    assert.equal(frm.formuleType, 'medical_act');
    assert.ok(frm.priceAmount >= 0);
    assert.equal(Number.isNaN(frm.priceAmount), false);
  }
});

test('validateFiscalProfile and validateCategoryFormule reject invalid fiscal & pricing inputs', () => {
  const fiscalErrors = validateFiscalProfile({ nif: '123' }, 120, 'fr');
  assert.ok(fiscalErrors.defaultTvaRate);
  assert.ok(fiscalErrors.nif);

  const validFiscalErrors = validateFiscalProfile({ nif: '001616091234567' }, 19, 'fr');
  assert.deepEqual(validFiscalErrors, {});

  const frmErrors = validateCategoryFormule(
    { name: 'A', priceAmount: -50, ratePercent: 140, durationValue: -1, taxRate: -5 },
    'en'
  );
  assert.ok(frmErrors.name);
  assert.ok(frmErrors.priceAmount);
  assert.ok(frmErrors.ratePercent);
  assert.ok(frmErrors.durationValue);
  assert.ok(frmErrors.taxRate);
});

test('isExecutiveRole enforces executive vs operational boundaries accurately', () => {
  for (const exec of [
    'owner',
    'gerant',
    'direction',
    'avocat_associe',
    'notaire_titulaire',
    'expert_comptable',
  ]) {
    assert.equal(isExecutiveRole(exec), true, `${exec} must be executive`);
  }
  assert.equal(isExecutiveRole('staff', 8), false);
  assert.equal(isExecutiveRole('', 8), true);

  for (const nonExec of [
    'staff',
    'manager',
    'chef_projet',
    'operateur',
    'mecanicien',
    'negociateur',
    'secretaire_caisse',
    'dispatcher',
    'chef_chantier',
    'chef_culture',
  ]) {
    assert.equal(isExecutiveRole(nonExec), false, `${nonExec} must not be executive`);
  }
});

test('computeHomeSetupProgress transitions cleanly from <5/5 to 5/5 and tracks dismissal', () => {
  const incompleteCtx = makeMinimalSetupContext('pos_inventory');
  const incomplete = computeHomeSetupProgress(incompleteCtx);
  assert.equal(incomplete.isComplete, false);
  assert.ok(incomplete.completedCount < 5);
  assert.equal(incomplete.isDismissed, false);

  const completeCtx = makeMinimalSetupContext('pos_inventory', {
    config: {
      ...createDefaultBusinessConfig(
        { id: 'biz_test_pos_inventory', accountId: 'acc_test', category: 'pos_inventory' },
        { wilayaCode: '16' }
      ),
      fiscalProfile: { nif: '001616091234567', rc: '16/00-1234567B20' },
      categorySettings: {
        openingCashFloatDzd: 20000,
        lowStockThreshold: 8,
        allowNegativeStock: false,
      },
      setupState: { dismissed: true, completedStepIds: [] },
    },
    categoryFormules: createStarterFormulesForCategory(
      'pos_inventory',
      'biz_test_pos_inventory',
      'acc_test'
    ),
    products: [{ id: 'p1', isActive: true } as any],
    staff: [{ id: 's1' } as any],
  });
  const complete = computeHomeSetupProgress(completeCtx);
  assert.equal(complete.completedCount, 5);
  assert.equal(complete.percent, 100);
  assert.equal(complete.isComplete, true);
  assert.equal(complete.isDismissed, true);
});
});
// --- Source: securityPolicyAndScreenAccess.test.ts ---
describe("securityPolicyAndScreenAccess.test.ts", () => {
describe('Phase 2 Section 6.8 — Unified Screen Access, 2FA TOTP & PIN Lockout', () => {
  it('enforces fail-closed default authorization, 3-state view_only lock, and owner settings protection', () => {
    assert.equal(getScreenAccessMode('pos_inventory', { currentUser: null }, 'dashboard'), 'none');
    assert.equal(getScreenAccessMode('pos_inventory', { currentUser: { id: 's1', role: 'Cashier', roleRank: 2 } }, 'settings'), 'none');
    assert.equal(getScreenAccessMode('pos_inventory', { currentUser: { id: 's1', role: 'Owner', roleRank: 8 } }, 'settings'), 'full');
    assert.equal(canAccessRoute('pos_inventory', { currentUser: { id: 's1', role: 'Cashier', roleRank: 2 } }, 'settings'), false);

    // Explicit __screenAccessByRole override cannot lock out an owner on settings or roles_access
    const maliciousConfig = {
      categorySettings: {
        __screenAccessByRole: {
          owner: {
            settings: 'none' as const,
            dashboard: 'none' as const,
          },
        },
      },
    };
    assert.equal(
      getScreenAccessMode(
        'pos_inventory',
        {
          currentUser: { id: 'o1', role: 'Owner', roleRank: 8 },
          businessConfig: maliciousConfig,
        },
        'settings'
      ),
      'full'
    );
  });

  it('applies owner-configured __screenAccessByRole overrides including view_only mutation locks and unconfigured other', () => {
    const baseState = {
      currentUser: { id: 'stf_2', role: 'Reception', roleRank: 2 },
      activeMembershipRole: 'reception',
    };
    assert.equal(getScreenAccessMode('membership_session', baseState, 'finance'), 'none');

    const grantedViewOnly = {
      categorySettings: {
        __screenAccessByRole: {
          reception: {
            finance: 'view_only' as const,
          },
        },
      },
    };

    assert.equal(
      getScreenAccessMode(
        'membership_session',
        { ...baseState, businessConfig: grantedViewOnly },
        'finance'
      ),
      'view_only'
    );
    assert.equal(
      assertCanMutate(
        'membership_session',
        { ...baseState, activeScreen: 'finance', businessConfig: grantedViewOnly },
        { screen: 'finance' }
      ).allowed,
      false
    );

    // Unconfigured Other has full access everywhere including settings until configured
    assert.equal(isOtherRoleConfigured(null), false);
    assert.equal(
      getScreenAccessMode(
        'membership_session',
        { currentUser: { id: 'oth_1', role: 'other', roleRank: 1 } },
        'settings'
      ),
      'full'
    );
  });

  it('generates and verifies RFC-6238 TOTP tokens and hashed recovery codes cleanly', () => {
    // Standard RFC 6238 test secret ("12345678901234567890" -> GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ)
    const secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
    assert.equal(generateTotpToken(secret, 59_000, 30), '287082');
    assert.equal(verifyTotpToken(secret, '287082', 59_000, 0), true);
    assert.equal(verifyTotpToken(secret, '000000', 59_000, 0), false);

    const randomSecret = generateTotpSecretBase32();
    assert.ok(randomSecret.length >= 26);
    const masked = maskTotpSecret(randomSecret);
    assert.ok(masked.includes('••••••••'));
    assert.notEqual(masked, randomSecret);

    const uri = buildOtpAuthUri({ accountEmail: 'owner@clinic.dz', secret: randomSecret });
    assert.ok(uri.startsWith('otpauth://totp/'));

    const codes = generateRecoveryCodes(6);
    assert.equal(codes.length, 6);
    const hashes = codes.map((c) => hashSecurityCode(c));
    const used = consumeRecoveryCode(codes[2], hashes);
    assert.equal(used.matched, true);
    assert.equal(used.remainingHashes.length, 5);
    const reused = consumeRecoveryCode(codes[2], used.remainingHashes);
    assert.equal(reused.matched, false);
  });

  it('enforces PIN brute-force lockout and session idle timeouts', () => {
    const policy = createDefaultSecurityPolicy({ accountId: 'acc_t1', businessId: 'biz_1' });
    assert.equal(policy.pinLockMaxAttempts, 5);
    assert.equal(policy.sessionTimeoutMinutes, 15);

    let tracker: any = undefined;
    const t0 = 1_700_000_000_000;
    for (let i = 0; i < 4; i++) {
      tracker = recordFailedPinAttempt(tracker, 5, 300, t0 + i * 1000);
      assert.equal(evaluatePinAttemptLockout(tracker, 5, 300, t0 + i * 1000).isLocked, false);
    }
    tracker = recordFailedPinAttempt(tracker, 5, 300, t0 + 4000);
    const locked = evaluatePinAttemptLockout(tracker, 5, 300, t0 + 5000);
    assert.equal(locked.isLocked, true);
    assert.ok(locked.remainingSeconds >= 295);

    const expired = evaluatePinAttemptLockout(tracker, 5, 300, t0 + 310_000);
    assert.equal(expired.isLocked, false);

    assert.equal(evaluateSessionIdleTimeout(t0, 15, t0 + 10 * 60_000, true).shouldLock, false);
    assert.equal(evaluateSessionIdleTimeout(t0, 15, t0 + 16 * 60_000, true).shouldLock, true);
    assert.equal(evaluateSessionIdleTimeout(t0, 15, t0 + 20 * 60_000, false).shouldLock, false);
  });
});
});
// --- Source: platformGovernanceEngine.test.ts ---
describe("platformGovernanceEngine.test.ts", () => {
test('sha256Hex and hmacSha256Hex produce RFC-compliant digests', () => {
  assert.equal(
    sha256Hex('abc'),
    'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
  );
  assert.equal(
    hmacSha256Hex('key', 'The quick brown fox jumps over the lazy dog'),
    'f7bc83f430538424b13298e6aa6fb143ef4d59a14946175997479dbc2d1a3cd8'
  );
});

test('approval rules threshold matching & maker-checker non-self-approval', () => {
  const rules = buildDefaultApprovalRules({ accountId: 'acc_1', businessId: 'biz_1' });
  const below = evaluateApprovalRequirement({
    rules,
    actionScope: 'discount',
    amountCentimes: 200_000,
    percentDelta: 5,
  });
  assert.equal(below.required, false);

  const above = evaluateApprovalRequirement({
    rules,
    actionScope: 'discount',
    amountCentimes: 1_500_000,
    percentDelta: 20,
  });
  assert.equal(above.required, true);
  assert.equal(above.matchedRule?.actionScope, 'discount');

  const req: PlatformApprovalRequest = {
    id: 'apr_req_1',
    accountId: 'acc_1',
    businessId: 'biz_1',
    actionScope: 'discount',
    entityType: 'invoice',
    entityId: 'inv_1',
    entityLabel: 'FAC-2026-001',
    amountCentimes: 1_500_000,
    percentDelta: 20,
    reason: 'VIP client',
    status: 'pending',
    requestedByStaffId: 'stf_maker',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const selfApprove = validateApprovalDecision({
    request: req,
    rule: above.matchedRule,
    deciderStaffId: 'stf_maker',
    deciderRole: 'owner',
    decision: 'approved',
  });
  assert.equal(selfApprove.ok, false);
  if (!selfApprove.ok) assert.equal(selfApprove.reasonCode, 'APPROVAL_SELF_DECISION_FORBIDDEN');

  const checkerApprove = validateApprovalDecision({
    request: req,
    rule: above.matchedRule,
    deciderStaffId: 'stf_checker',
    deciderRole: 'owner',
    decision: 'approved',
  });
  assert.equal(checkerApprove.ok, true);
});

test('attachment upload validation, signed URL & legal hold purge protection', () => {
  const exeBlocked = validateAttachmentUpload({
    fileName: 'payload.exe',
    mimeType: 'application/pdf',
    sizeBytes: 1024,
  });
  assert.equal(exeBlocked.ok, false);

  const quarantined = validateAttachmentUpload({
    fileName: 'scan.pdf',
    mimeType: 'application/pdf',
    sizeBytes: 2048,
    virusScanStatus: 'quarantined',
  });
  assert.equal(quarantined.ok, false);

  const valid = validateAttachmentUpload({
    fileName: 'contract.pdf',
    mimeType: 'application/pdf',
    sizeBytes: 4096,
    virusScanStatus: 'clean',
  });
  assert.equal(valid.ok, true);

  const storagePath = buildTenantStoragePath({
    accountId: 'acc_1',
    businessId: 'biz_1',
    entityType: 'invoice',
    entityId: 'FAC-1',
    fileName: '../secret/doc.pdf',
  });
  assert.ok(storagePath.startsWith('acc_1/biz_1/invoice/FAC-1/'));

  const oldDate = new Date(Date.now() - 400 * 86_400_000).toISOString();
  const att: PlatformAttachmentRecord = {
    id: 'att_1',
    accountId: 'acc_1',
    businessId: 'biz_1',
    entityType: 'invoice',
    entityId: 'FAC-1',
    entityLabel: 'FAC-1',
    bucket: 'platform-attachments',
    storagePath,
    fileName: 'doc.pdf',
    mimeType: 'application/pdf',
    sizeBytes: 4096,
    sha256: sha256Hex('doc'),
    virusScanStatus: 'clean',
    retentionDays: 30,
    legalHold: true,
    createdAt: oldDate,
    updatedAt: oldDate,
  };

  assert.deepEqual(canPurgeAttachment(att), { allowed: false, reasonCode: 'LEGAL_HOLD_ACTIVE' });
  assert.deepEqual(canPurgeAttachment({ ...att, legalHold: false }), { allowed: true });

  const signed = generateSignedAttachmentAccess({ attachment: att, ttlSeconds: 300 });
  assert.ok(signed.signedUrl.includes(`token=${signed.token}`));
});

test('scoped SHA-256 API keys & HMAC-SHA256 webhook signature + retry/dead-letter', () => {
  const { plaintextToken, record } = issuePlatformApiKeyPair({
    accountId: 'acc_1',
    businessId: 'biz_1',
    label: 'ERP BI Sync',
    scopes: ['bi:read', 'invoices:read'],
    rateLimitPerMinute: 60,
  });

  assert.ok(plaintextToken.startsWith('atr_live_'));
  assert.notEqual(record.keyHash, plaintextToken);

  const okRead = verifyApiKeyAccess({
    presentedToken: plaintextToken,
    keys: [record],
    requiredScope: 'bi:read',
    requestsInCurrentMinute: 5,
  });
  assert.equal(okRead.ok, true);

  const forbiddenWrite = verifyApiKeyAccess({
    presentedToken: plaintextToken,
    keys: [record],
    requiredScope: 'invoices:write',
    requestsInCurrentMinute: 5,
  });
  assert.equal(forbiddenWrite.ok, false);
  if (!forbiddenWrite.ok) assert.equal(forbiddenWrite.statusCode, 403);

  const rateLimited = verifyApiKeyAccess({
    presentedToken: plaintextToken,
    keys: [record],
    requiredScope: 'bi:read',
    requestsInCurrentMinute: 60,
  });
  assert.equal(rateLimited.ok, false);
  if (!rateLimited.ok) assert.equal(rateLimited.statusCode, 429);

  assert.equal(isValidWebhookEndpointUrl('https://erp.example.dz/hook'), true);
  assert.equal(isValidWebhookEndpointUrl('http://169.254.169.254/latest/meta-data'), false);

  const whSec = issueWebhookEndpointSecret();
  const payload = { event: 'invoice.issued', invoice: 'FAC-2026-010' };
  const ts = 1764192000;
  const sigHeader = buildWebhookSignatureHeader({
    secret: whSec.plaintextSecret,
    payloadJson: payload,
    timestampSeconds: ts,
  });
  assert.equal(
    verifyWebhookSignature({
      secret: whSec.plaintextSecret,
      payloadJson: payload,
      signatureHeader: sigHeader,
      nowSeconds: ts + 10,
    }),
    true
  );
  assert.equal(
    verifyWebhookSignature({
      secret: whSec.plaintextSecret,
      payloadJson: { event: 'tampered' },
      signatureHeader: sigHeader,
      nowSeconds: ts + 10,
    }),
    false
  );

  const retry1 = computeWebhookRetryState({ attemptCount: 1, maxRetries: 3, httpStatus: 502 });
  assert.equal(retry1.status, 'retrying');
  const dlq = computeWebhookRetryState({ attemptCount: 3, maxRetries: 3, httpStatus: 502 });
  assert.equal(dlq.status, 'dead_letter');
});
});
// --- Source: organizationGovernanceEngine.test.ts ---
describe("organizationGovernanceEngine.test.ts", () => {
const ALL_16_CATEGORIES: BusinessCategory[] = [
  'membership_session',
  'appointment_service',
  'pos_inventory',
  'project_milestone',
  'rental_booking',
  'education_cohort',
  'freelance_solo',
  'trading_commercial',
  'medical_clinic',
  'auto_garage',
  'real_estate',
  'manufacturing_production',
  'legal_accounting',
  'logistics_delivery',
  'construction_contractor',
  'agriculture_farming',
];

test('covers all 16 business categories with blueprints, 28 core series, and vertical seeds', () => {
  assert.equal(CORE_NUMBERING_SERIES_BLUEPRINTS.length, 28);
  assert.equal(CORE_DOCUMENT_TEMPLATE_CATALOG.length, 14);

  for (const cat of ALL_16_CATEGORIES) {
    const bp = getCategoryGovernanceBlueprint(cat);
    assert.equal(bp.category, cat);
    assert.ok(bp.recommendedLegalIds.length >= 3, `missing legal IDs for ${cat}`);
    assert.ok(bp.verticalSeries.length >= 2, `missing vertical series for ${cat}`);
    assert.ok(bp.verticalTemplates.length >= 1, `missing vertical templates for ${cat}`);
    assert.ok(bp.attachmentEntities.length >= 1, `missing attachment entities for ${cat}`);

    const series = buildDefaultNumberingSeriesForBusiness({
      businessId: `biz_${cat}`,
      category: cat,
    });
    assert.equal(
      series.length,
      28 + bp.verticalSeries.length,
      `expected 28 core + ${bp.verticalSeries.length} vertical series for ${cat}`
    );

    const templates = buildPlatformDefaultTemplates({
      accountId: 'acc_1',
      businessId: `biz_${cat}`,
      category: cat,
    });
    assert.equal(templates.length, 14 + bp.verticalTemplates.length);
  }
});

test('formats pattern tokens and enforces reset cadences (annual, fiscal_year, monthly, never)', () => {
  const fiscalCal = {
    ...createDefaultFiscalCalendar(),
    fiscalStartMonth: 4,
    fiscalStartDay: 1,
    fiscalYearNaming: 'opening_year' as const,
  };

  assert.equal(computeFiscalYearForDate('2026-03-31', fiscalCal), 2025);
  assert.equal(computeFiscalYearForDate('2026-04-01', fiscalCal), 2026);
  assert.equal(computeSeriesPeriodKey('fiscal_year', '2026-03-31', fiscalCal), 'FY-2025');
  assert.equal(computeSeriesPeriodKey('monthly', '2026-11-18', fiscalCal), '2026-11');
  assert.equal(computeSeriesPeriodKey('never', '2026-11-18', fiscalCal), 'ALL');

  const rendered = formatDocumentNumberPattern({
    pattern: '{prefix}-{branch}-{yy}{month}-{number:4}',
    prefix: 'fac',
    digits: 5,
    seqNumber: 42,
    docDate: '2026-11-05',
    branchCode: 'ALG-01',
  });
  assert.equal(rendered, 'FAC-ALG-01-2611-0042');

  const baseSeries = buildDefaultNumberingSeriesForBusiness({
    businessId: 'biz_num',
    category: 'trading_commercial',
  });
  const first = allocateSeriesNumber(baseSeries, 'facture', {
    businessId: 'biz_num',
    docDate: '2026-12-20',
  });
  assert.equal(first.seqNumber, 1);
  assert.equal(first.formattedNumber, 'F-2026-00001');

  const second = allocateSeriesNumber(first.updatedSeriesList, 'facture', {
    businessId: 'biz_num',
    docDate: '2026-12-28',
  });
  assert.equal(second.seqNumber, 2);
  assert.equal(second.formattedNumber, 'F-2026-00002');

  // Next year resets annual cadence back to 1
  const preview2027 = resolveNextSeriesPreview(
    second.updatedSeriesList.find((s) => s.docTypeKey === 'facture')!,
    '2027-01-03'
  );
  assert.equal(preview2027, 'F-2027-00001');

  const nextYear = allocateSeriesNumber(second.updatedSeriesList, 'facture', {
    businessId: 'biz_num',
    docDate: '2027-01-03',
  });
  assert.equal(nextYear.seqNumber, 1);
  assert.equal(nextYear.formattedNumber, 'F-2027-00001');
});

test('IFU and Exonere tax regimes force 0% TVA and filter TVA column on defaults', () => {
  const ifuProfile: FiscalProfile = { taxRegime: 'ifu', ifu: '198816001122334' };
  const reelProfile: FiscalProfile = { taxRegime: 'reel', rc: '16/00-123456B20', nif: '002016001234567' };
  const exoProfile: FiscalProfile = { taxRegime: 'exonere', licenseNumber: 'CNOM-16-4410' };

  assert.equal(isTaxRegimeIfu(ifuProfile), true);
  assert.equal(isTaxRegimeExonere(exoProfile), true);
  assert.equal(resolveEffectiveTaxRate(19, ifuProfile), 0);
  assert.equal(resolveEffectiveTaxRate(9, exoProfile), 0);
  assert.equal(resolveEffectiveTaxRate(19, reelProfile), 19);

  const ifuTemplates = buildPlatformDefaultTemplates({
    accountId: 'acc_1',
    businessId: 'biz_ifu',
    category: 'freelance_solo',
    fiscalProfile: ifuProfile,
    language: 'fr',
  });
  const invoiceTpl = ifuTemplates.find((t) => t.docTypeKey === 'facture')!;
  assert.ok(!invoiceTpl.visibleColumns?.includes('tva'));
  assert.equal(invoiceTpl.showTimbreFiscal, true);
  assert.match(invoiceTpl.footerNote || '', /IFU/);
});

test('evaluateFiscalDatePolicy enforces hard_closed blocking, warn mode for soft_closed/future_limit, and strict mode escalation', () => {
  const config = {
    fiscalCalendar: {
      fiscalStartMonth: 1,
      fiscalStartDay: 1,
      fiscalYearNaming: 'opening_year' as const,
      softClosedUntil: '2026-06-30',
      hardClosedUntil: '2025-12-31',
      maxFutureDays: 30,
      closureMode: 'warn' as const,
    },
    accountingPeriodClosedMonths: ['2026-07'],
  };

  const hard = evaluateFiscalDatePolicy('2025-11-15', config, 'en', '2026-10-01');
  assert.equal(hard.severity, 'hard_closed');
  assert.equal(hard.code, 'STRICT_CLOSURE_BLOCKED');
  assert.equal(hard.blocked, true);
  assert.ok(hard.message.length > 0);

  const soft = evaluateFiscalDatePolicy('2026-05-10', config, 'fr', '2026-10-01');
  assert.equal(soft.severity, 'soft_closed');
  assert.equal(soft.code, 'SOFT_CLOSED_WARNING');
  assert.equal(soft.blocked, false);

  const closedMonth = evaluateFiscalDatePolicy('2026-07-12', config, 'fr', '2026-10-01');
  assert.equal(closedMonth.severity, 'soft_closed');
  assert.equal(closedMonth.blocked, false);

  const future = evaluateFiscalDatePolicy('2026-12-15', config, 'en', '2026-10-01');
  assert.equal(future.severity, 'future_limit');
  assert.equal(future.code, 'FUTURE_DATE_WARNING');
  assert.equal(future.blocked, false);

  const strictConfig = {
    ...config,
    fiscalCalendar: { ...config.fiscalCalendar, closureMode: 'strict' as const },
  };
  const softStrict = evaluateFiscalDatePolicy('2026-05-10', strictConfig, 'fr', '2026-10-01');
  assert.equal(softStrict.severity, 'soft_closed');
  assert.equal(softStrict.code, 'STRICT_CLOSURE_BLOCKED');
  assert.equal(softStrict.blocked, true);

  const futureStrict = evaluateFiscalDatePolicy('2026-12-15', strictConfig, 'en', '2026-10-01');
  assert.equal(futureStrict.severity, 'future_limit');
  assert.equal(futureStrict.code, 'STRICT_CLOSURE_BLOCKED');
  assert.equal(futureStrict.blocked, true);

  const ok = evaluateFiscalDatePolicy('2026-10-05', strictConfig, 'fr', '2026-10-01');
  assert.equal(ok.severity, 'ok');
  assert.equal(ok.code, 'OK');
  assert.equal(ok.blocked, false);
});

test('resolves custom default templates and formats legal IDs cleanly by category', () => {
  const customTpl: PlatformPrintTemplate = {
    id: 'tpl_custom_btp_dgp',
    accountId: 'acc_1',
    businessId: 'biz_btp',
    docType: 'vertical_doc',
    docTypeKey: 'btp_dgp',
    name: 'Décompte Marché Public',
    categoryScope: 'construction_contractor',
    paperFormat: 'a4',
    isPlatformDefault: false,
    isDefault: true,
    headerNote: 'Travaux BTP',
    footerNote: 'Décret 15-247',
    accentColor: '#BF431F',
    showQr: true,
    showStamp: true,
    showSignature: true,
    rtlMirrorLayout: true,
    showRetenueGarantie: true,
    showAmountInWords: true,
    visibleLegalIds: ['rc', 'nif', 'license'],
    version: 1,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  };

  const resolved = resolveEffectivePrintTemplate({
    docTypeKey: 'btp_dgp',
    docType: 'vertical_doc',
    templates: [customTpl],
    defaultTemplateIds: { btp_dgp: 'tpl_custom_btp_dgp' },
    accountId: 'acc_1',
    businessId: 'biz_btp',
    category: 'construction_contractor',
  });
  assert.equal(resolved.id, 'tpl_custom_btp_dgp');
  assert.equal(resolved.showRetenueGarantie, true);

  const legalLines = formatLegalIdsSummaryLines(
    {
      rc: '16/00-991122B22',
      nif: '002216009911223',
      licenseNumber: 'CAC-16-8801',
    },
    resolved.visibleLegalIds,
    'construction_contractor',
    'fr'
  );
  assert.deepEqual(
    legalLines.map((l) => `${l.label}:${l.value}`),
    ['RC:16/00-991122B22', 'NIF:002216009911223', 'CACOBATPH:CAC-16-8801']
  );

  // Blueprint record sanity check
  assert.ok(CATEGORY_GOVERNANCE_BLUEPRINTS.medical_clinic.recommendedLegalIds.includes('license'));
});
});
// --- Source: biKpiRegistry.test.ts ---
describe("biKpiRegistry.test.ts", () => {
const anchor = new Date('2026-11-27T12:00:00.000Z');

test('evaluateBiKpiRegistry prevents double-counting bridged sales and computes period deltas', () => {
  const branches: Branch[] = [
    {
      id: 'br_1',
      accountId: 'acc_a',
      businessId: 'biz_1',
      name: 'Alger Centre',
      code: 'ALG',
      isMainBranch: true,
      isActive: true,
      createdAt: '2026-01-01T00:00:00Z',
    },
    {
      id: 'br_2',
      accountId: 'acc_a',
      businessId: 'biz_1',
      name: 'Oran Est',
      code: 'ORN',
      isMainBranch: false,
      isActive: true,
      createdAt: '2026-01-01T00:00:00Z',
    },
  ];

  const unifiedDocuments: UnifiedDocument[] = [
    {
      id: 'ud_1',
      accountId: 'acc_a',
      businessId: 'biz_1',
      branchId: 'br_1',
      sourceVertical: 'trading_commercial',
      docType: 'facture',
      draftNumber: 'DRF-1',
      docNumber: 'FAC-2026-001',
      fiscalYear: 2026,
      status: 'PartiallyPaid',
      partyName: 'Client Alpha',
      docDate: '2026-11-20',
      dueDate: '2026-11-05',
      paymentMethod: 'bank_transfer',
      paymentTerms: '15d',
      currency: 'DZD',
      fxRate: 1,
      fxRateDate: '2026-11-20',
      timbreBasis: 'exempt',
      items: [],
      tvaBreakdown: [],
      totalHtRawCentimes: 1_000_000,
      generalDiscountPercent: 0,
      totalHtFinalCentimes: 1_000_000,
      totalTvaCentimes: 0,
      timbreFiscalCentimes: 0,
      totalTtcCentimes: 1_000_000, // 10,000 DZD
      guaranteeRetentionPercent: 0,
      guaranteeRetentionCentimes: 0,
      netToPayCentimes: 1_000_000,
      paidCentimes: 400_000,
      balanceDueCentimes: 600_000, // 6,000 DZD overdue (1-30d)
      fiscalHeaderSnapshot: { companyName: 'Biz' },
      totalsInWordsFr: '',
      totalsInWordsAr: '',
      includeStampSignature: false,
      sourceEntityType: 'sale',
      sourceEntityId: 'sale_bridged',
      printedCount: 1,
      createdAt: '2026-11-20T10:00:00Z',
      updatedAt: '2026-11-20T10:00:00Z',
    },
    {
      id: 'ud_cn_1',
      accountId: 'acc_a',
      businessId: 'biz_1',
      branchId: 'br_1',
      sourceVertical: 'trading_commercial',
      docType: 'avoir',
      draftNumber: 'AV-1',
      docNumber: 'AV-2026-001',
      fiscalYear: 2026,
      status: 'Issued',
      partyName: 'Client Alpha',
      docDate: '2026-11-22',
      paymentMethod: 'bank_transfer',
      paymentTerms: 'immediate',
      currency: 'DZD',
      fxRate: 1,
      fxRateDate: '2026-11-22',
      timbreBasis: 'exempt',
      items: [],
      tvaBreakdown: [],
      totalHtRawCentimes: 200_000,
      generalDiscountPercent: 0,
      totalHtFinalCentimes: 200_000,
      totalTvaCentimes: 0,
      timbreFiscalCentimes: 0,
      totalTtcCentimes: 200_000, // -2,000 DZD
      guaranteeRetentionPercent: 0,
      guaranteeRetentionCentimes: 0,
      netToPayCentimes: 200_000,
      paidCentimes: 0,
      balanceDueCentimes: 0,
      fiscalHeaderSnapshot: { companyName: 'Biz' },
      totalsInWordsFr: '',
      totalsInWordsAr: '',
      includeStampSignature: false,
      printedCount: 1,
      createdAt: '2026-11-22T10:00:00Z',
      updatedAt: '2026-11-22T10:00:00Z',
    },
  ];

  // Bridged sale MUST NOT be double-counted alongside ud_1; unbridged Oran sale IS counted
  const sales: Sale[] = [
    {
      id: 'sale_bridged',
      businessId: 'biz_1',
      branchId: 'br_1',
      tenantId: 'biz_1',
      facilityId: 'br_1',
      totalAmount: 10_000,
      paymentMethod: 'BankTransfer',
      items: [],
      createdAt: '2026-11-20T10:00:00Z',
      status: 'Completed',
    },
    {
      id: 'sale_oran',
      businessId: 'biz_1',
      branchId: 'br_2',
      tenantId: 'biz_1',
      facilityId: 'br_2',
      totalAmount: 5_000,
      paymentMethod: 'Cash',
      items: [],
      createdAt: '2026-11-21T10:00:00Z',
      status: 'Completed',
    },
  ];

  const unifiedPayments: UnifiedPayment[] = [
    {
      id: 'upay_1',
      accountId: 'acc_a',
      businessId: 'biz_1',
      branchId: 'br_1',
      sourceVertical: 'trading_commercial',
      partyName: 'Client Alpha',
      paymentNumber: 'PAY-1',
      method: 'bank_transfer',
      direction: 'inflow',
      amountCentimes: 400_000,
      unallocatedCreditCentimes: 0,
      currency: 'DZD',
      fxRate: 1,
      paymentDate: '2026-11-21',
      status: 'posted',
      allocations: [],
      createdAt: '2026-11-21T10:00:00Z',
      updatedAt: '2026-11-21T10:00:00Z',
    },
  ];

  const lots: WmsStockLot[] = [
    {
      id: 'lot_exp',
      accountId: 'acc_a',
      businessId: 'biz_1',
      branchId: 'br_1',
      productId: 'prod_1',
      productName: 'Oil',
      lotNumber: 'L1',
      expiryDate: '2026-12-05',
      qtyOnHand: 10,
      qtyReserved: 0,
      unitCostCentimes: 50_000,
      recallStatus: 'active',
      createdAt: '2026-11-01T00:00:00Z',
      updatedAt: '2026-11-01T00:00:00Z',
    },
  ];

  const payrollRuns: StaffPayrollRunRecord[] = [
    {
      id: 'pr_1',
      accountId: 'acc_a',
      businessId: 'biz_1',
      branchId: 'br_1',
      periodMonth: 11,
      periodYear: 2026,
      title: 'Nov Payroll',
      status: 'approved',
      totalGrossCotisable: 4_000,
      totalCnasSalarial: 360,
      totalCnasPatronal: 1_040,
      totalIrg: 0,
      totalNet: 3_640,
      slipsCount: 1,
      createdAt: '2026-11-25T00:00:00Z',
      approvedAt: '2026-11-25T10:00:00Z',
    },
  ];

  const res = evaluateBiKpiRegistry({
    accountId: 'acc_a',
    businessId: 'biz_1',
    branches,
    definitions: buildCanonicalBiKpiDefinitions({ accountId: 'acc_a', businessId: 'biz_1' }),
    unifiedDocuments,
    unifiedPayments,
    sales,
    products: [],
    wmsStockLots: lots,
    payrollRuns,
    purchaseDocs: [],
    pmExpenses: [],
    freelanceExpenses: [],
    scfJournalEntries: [],
    preset: '30d',
    anchorDate: anchor,
  });

  // 10,000 - 2,000 (credit note) + 5,000 (Oran unbridged sale) = 13,000 DZD = 1,300,000 centimes
  assert.equal(res.metricsByCode.gross_invoiced_revenue, 1_300_000);
  // 4,000 (unifiedPayment) + 5,000 (Oran cash sale) = 9,000 DZD = 900,000 centimes
  assert.equal(res.metricsByCode.cash_collections, 900_000);
  assert.equal(res.metricsByCode.receivables_outstanding, 600_000);
  assert.equal(res.metricsByCode.inventory_valuation_cmup, 500_000);
  assert.equal(res.metricsByCode.expiring_stock_risk, 500_000);
  assert.equal(res.metricsByCode.workforce_payroll_cost, 504_000);

  // Aging bucket 1_30 should hold 600,000 centimes (due 2026-11-05 -> 22 days past due)
  const bucket130 = res.agingBuckets.find((b) => b.bucket === '1_30');
  assert.equal(bucket130?.amountCentimes, 600_000);
  assert.equal(bucket130?.docCount, 1);

  // Branch comparison breakdown
  assert.equal(res.branchComparison.length, 2);
  const alger = res.branchComparison.find((b) => b.branchId === 'br_1');
  const oran = res.branchComparison.find((b) => b.branchId === 'br_2');
  assert.equal(alger?.revenueCentimes, 800_000);
  assert.equal(oran?.revenueCentimes, 500_000);
});

test('CSV formula injection neutralization, print HTML escaping, recipient validation & schedule cooldown', () => {
  const bounds = resolveBiPeriodBounds({ preset: '30d', anchorDate: anchor });
  const csv = buildBiReportCsv({
    title: '=CMD|calc',
    bounds,
    evaluations: [
      {
        kpiCode: 'gross_invoiced_revenue',
        category: 'revenue',
        labelEn: 'Gross Revenue',
        labelFr: 'CA Brut',
        labelAr: 'الإيرادات',
        formulaSpec: 'SUM(invoices)',
        unitType: 'centimes',
        sourceTables: ['unified_documents'],
        currentValue: 100_000,
        previousValue: 50_000,
        deltaValue: 50_000,
        deltaPercent: 100,
        trend: 'up',
      },
    ],
    agingBuckets: computeReceivablesAgingBuckets({
      businessId: 'biz_1',
      unifiedDocuments: [],
      asOfMs: bounds.endMs,
    }),
    branchComparison: [],
  });
  assert.ok(csv.includes('"\'=CMD|calc"'));

  const html = buildBiReportPrintHtml({
    businessName: 'Atrium <Test>',
    reportTitle: 'Executive BI',
    bounds,
    evaluations: [],
    agingBuckets: [],
    branchComparison: [],
    printTemplate: { accentColor: '#C9461F', footerNote: 'NIF Test', showStamp: true },
  });
  assert.ok(html.includes('Atrium &lt;Test&gt;'));
  assert.ok(html.includes('#C9461F'));

  const emails = validateBiScheduleRecipients('ceo@atrium.dz, bad-email, cfo@atrium.dz');
  assert.deepEqual(emails.validEmails, ['ceo@atrium.dz', 'cfo@atrium.dz']);
  assert.deepEqual(emails.invalidEmails, ['bad-email']);

  const rep: BiSavedReport = {
    id: 'rep_1',
    accountId: 'acc_a',
    businessId: 'biz_1',
    title: 'Weekly',
    reportType: 'executive_overview',
    kpiCodes: ['gross_invoiced_revenue'],
    dateRangePreset: '7d',
    comparePreviousPeriod: true,
    scheduleRecipients: ['ceo@atrium.dz'],
    lastDispatchedAt: '2026-11-27T11:00:00.000Z',
    createdAt: '2026-11-01T00:00:00Z',
    updatedAt: '2026-11-27T11:00:00Z',
  };
  assert.equal(canDispatchScheduledReportNow(rep, anchor.getTime()), false);
  assert.equal(canDispatchScheduledReportNow(rep, anchor.getTime() + 13 * 3600 * 1000), true);
});
});
// --- Source: architectureConsolidation.test.ts ---
describe("architectureConsolidation.test.ts", () => {
function createMemoryStorage(initial: Record<string, string> = {}): StorageLike & { store: Map<string, string> } {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    store,
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => {
      store.set(k, v);
    },
    removeItem: (k) => {
      store.delete(k);
    },
  };
}

test('DataAccessContract supports list, get, create with client UUID, update, delete, hydrate, and subscribe', async () => {
  interface Incident {
    id: string;
    title: string;
    status: 'Open' | 'Resolved';
  }

  let items: Incident[] = [];
  const notifications: Incident[][] = [];

  const contract = createCollectionContract<Incident>({
    table: 'btp_safety_incidents',
    vertical: 'construction_contractor',
    getItems: () => items,
    setItems: (updater) => {
      items = updater(items);
    },
    remote: {
      upsert: async () => {},
      softDelete: async () => {},
      restore: async () => {},
    },
  });

  const unsub = contract.subscribe((snapshot) => {
    notifications.push(snapshot);
  });

  const created = await contract.create(
    { title: 'Port casque manquant', status: 'Open' },
    { skipUndo: true }
  );
  assert.ok(created.id.length > 8, 'create should auto-assign deterministic/UUID ID');
  assert.equal(contract.list().length, 1);
  assert.equal(contract.get(created.id)?.title, 'Port casque manquant');

  const updated = await contract.update(created.id, { status: 'Resolved' }, { skipUndo: true });
  assert.equal(updated?.status, 'Resolved');
  assert.equal(contract.get(created.id)?.status, 'Resolved');

  const hydrated = contract.hydrate([
    { id: created.id, title: 'Port casque corrigé', status: 'Resolved' },
    { id: 'inc_remote_2', title: 'Échafaudage vérifié', status: 'Open' },
  ]);
  assert.equal(hydrated.length, 2);
  assert.equal(contract.get('inc_remote_2')?.title, 'Échafaudage vérifié');

  const deleted = await contract.delete(created.id, { skipUndo: true });
  assert.equal(deleted, true);
  assert.equal(contract.list().length, 1);
  assert.ok(notifications.length >= 4);

  unsub();
});

test('mergeCollectionById preserves local optimistic items while updating matching remote rows', () => {
  const merged = mergeCollectionById(
    [
      { id: 'a', label: 'old-a' },
      { id: 'local-only', label: 'pending-sync' },
    ],
    [{ id: 'a', label: 'remote-a' }, { id: 'b', label: 'remote-b' }]
  );
  assert.equal(merged.length, 3);
  assert.equal(merged.find((x) => x.id === 'a')?.label, 'remote-a');
  assert.equal(merged.find((x) => x.id === 'local-only')?.label, 'pending-sync');
});

test('runStorageCacheMigrations safely migrates legacy aliases, unwraps v1 envelopes, and stays idempotent', () => {
  assert.ok(REGISTERED_LOCAL_STORAGE_KEYS.has(STORAGE_CACHE_VERSION_KEY));

  const mem = createMemoryStorage({
    atrium_app_state_v1: JSON.stringify({ businesses: [{ id: 'b1' }] }),
    atrium_contractor_incidents_v2: JSON.stringify({
      items: [{ id: 'inc_1', title: 'Test' }, null, 'corrupt'],
    }),
    atrium_legal_fee_invoices_v2: JSON.stringify([
      { id: 'inv_1', invoiceNumber: 'HNR-01' },
      null,
    ]),
  });

  const firstRun = runStorageCacheMigrations(mem);
  assert.equal(firstRun.version, CURRENT_STORAGE_CACHE_VERSION);
  assert.ok(firstRun.legacyKeysCleaned.includes('atrium_app_state_v1'));
  assert.ok(mem.getItem('atrium_erp_desktop_v2')?.includes('b1'));
  assert.equal(mem.getItem('atrium_app_state_v1'), null);

  const normalizedIncidents = JSON.parse(mem.getItem('atrium_contractor_incidents_v2') || '[]');
  assert.equal(Array.isArray(normalizedIncidents), true);
  assert.equal(normalizedIncidents.length, 1);
  assert.equal(normalizedIncidents[0].id, 'inc_1');

  const secondRun = runStorageCacheMigrations(mem);
  assert.equal(secondRun.version, CURRENT_STORAGE_CACHE_VERSION);
  assert.equal(secondRun.migratedAt, firstRun.migratedAt);
});

test('schema registry covers vertical storage families and legacy queue table aliases', () => {
  const expectedFamilies = [
    'medical',
    'garage',
    'realestate',
    'manufacturing',
    'legal',
    'logistics',
    'contractor',
    'agriculture',
  ] as const;
  for (const family of expectedFamilies) {
    assert.ok(
      getRegisteredVerticalCacheKeysByFamily(family).length >= 5,
      `Expected registered cache keys for family: ${family}`
    );
  }
  assert.ok(DOCUMENTED_RESERVED_TABLES.length >= 20);
  assert.equal(LEGACY_QUEUE_TABLE_ALIASES.members, 'gym_members');
});

test('DataAccessContract preserves deterministic scoping and merge idempotency across updates and deletes', async () => {
  interface Vehicle {
    id: string;
    plateNumber: string;
    branchId?: string;
  }
  let state: Vehicle[] = [];
  const remoteUpserts: string[] = [];
  const remoteDeletes: string[] = [];

  const contract = createCollectionContract<Vehicle>({
    table: 'garage_vehicles',
    vertical: 'auto_garage',
    getItems: () => state,
    setItems: (updater) => {
      state = updater(state);
    },
    scope: {
      getBusinessId: () => 'biz_garage',
      getBranchId: () => 'branch_garage_main',
      scopeItem: (v) => ({ ...v, branchId: v.branchId || 'branch_garage_main' }),
    },
    remote: {
      upsert: async (v) => {
        remoteUpserts.push(v.id);
      },
      softDelete: async (id) => {
        remoteDeletes.push(id);
      },
    },
  });

  const v1 = await contract.create({ plateNumber: '01234-121-16' }, { skipUndo: true });
  assert.equal(v1.branchId, 'branch_garage_main');
  assert.equal(remoteUpserts.length, 1);

  const missingUpdate = await contract.update('non_existent', { plateNumber: '00000' }, { skipUndo: true });
  assert.equal(missingUpdate, null);

  const missingDelete = await contract.delete('non_existent', { skipUndo: true });
  assert.equal(missingDelete, false);

  const updated = await contract.update(v1.id, (prev) => ({ ...prev, plateNumber: '09999-121-16' }), {
    skipUndo: true,
  });
  assert.equal(updated?.plateNumber, '09999-121-16');
  assert.equal(remoteUpserts.length, 2);

  assert.equal(await contract.delete(v1.id, { skipUndo: true }), true);
  assert.deepEqual(remoteDeletes, [v1.id]);
});
});
// --- Source: autoIdEngine.test.ts ---
describe("autoIdEngine.test.ts", () => {
test('ISO QR matrix produces valid square finder-patterned matrix >= 21x21', () => {
  const mat = generateIsoQrMatrix('ATRIUM:CLI:pos_inventory:cust_123:biz_001');
  assert.ok(mat.length >= 21);
  assert.equal(mat.length, mat[0].length);
  // Top-left 7x7 finder outer border must be dark modules
  for (let i = 0; i < 7; i++) {
    assert.equal(mat[0][i], true);
    assert.equal(mat[6][i], true);
    assert.equal(mat[i][0], true);
    assert.equal(mat[i][6], true);
  }
});

test('EAN-13 Mod-10 check digit and 613 GS1 Algerian barcode generator are spec compliant', () => {
  const ean = generateAlgerianEan13('42');
  assert.equal(ean.length, 13);
  assert.ok(ean.startsWith('613'));
  assert.equal(isValidEan13(ean), true);

  const encoded = encodeEan13(ean);
  assert.ok(encoded);
  assert.equal(encoded?.format, 'ean13');
  assert.equal(encoded?.isValidCheckDigit, true);
  assert.ok((encoded?.bars.length || 0) >= 20);
});

test('GS1 scale 20-29 variable-weight and variable-price barcode parsing', () => {
  const weightBody12 = '210014501250'; // prefix 21, PLU 00145, 1.250 kg
  const weightFull = `${weightBody12}${computeEan13CheckDigit(weightBody12)}`;
  const parsedWeight = parseScaleBarcode(weightFull);
  assert.ok(parsedWeight);
  assert.equal(parsedWeight?.pluCode, '00145');
  assert.equal(parsedWeight?.mode, 'weight_kg');
  assert.equal(parsedWeight?.weightKg, 1.25);

  const priceBody12 = '270089000450'; // prefix 27, PLU 00890, 450 DZD
  const priceFull = `${priceBody12}${computeEan13CheckDigit(priceBody12)}`;
  const parsedPrice = parseScaleBarcode(priceFull);
  assert.ok(parsedPrice);
  assert.equal(parsedPrice?.pluCode, '00890');
  assert.equal(parsedPrice?.mode, 'price_centimes');
  assert.equal(parsedPrice?.priceCentimes, 45000);
});

test('Code-128 Auto switches to dense Code C for numeric runs and preserves Code B alphanumeric', () => {
  const encodedAlpha = encodeCode128('PKG-DZ-2026-0091');
  assert.equal(encodedAlpha.format, 'code128');
  assert.equal(encodedAlpha.normalizedValue, 'PKG-DZ-2026-0091');
  assert.ok(encodedAlpha.bars.length > 15);

  const autoFromEan = encodeAutoBarcode(generateAlgerianEan13('9988'));
  assert.equal(autoFromEan.format, 'ean13');

  const autoFromSku = encodeAutoBarcode('SKU-PARC-900');
  assert.equal(autoFromSku.format, 'code128');
});

test('Token parser identifies ATRIUM:CLI, NFC hex UIDs, and scale EAN-13', () => {
  const cliTok = buildClientQrPassPayload({
    vertical: 'auto_garage',
    clientId: 'cli_01',
    businessId: 'biz_12345678',
  });
  const parsedCli = parseAtriumToken(cliTok);
  assert.equal(parsedCli.format, 'atrium_client');
  assert.equal(parsedCli.vertical, 'auto_garage');
  assert.equal(parsedCli.entityId, 'cli_01');

  const parsedNfc = parseAtriumToken('04:A1:B2:C3:D4');
  assert.equal(parsedNfc.format, 'nfc_hex');
  assert.equal(parsedNfc.entityId, '04A1B2C3D4');
});

test('extractAutoIdTokenFromInput & buildVerificationUrl unwrap full verification URLs and preserve signed tokens', () => {
  const sampleSigned = 'ATR:V1:eyJ2IjoxLCJ0IjoiY2xpZW50IiwiYiI6ImJpel8xIiwiZSI6ImNsaV8xIiwiaWF0IjoxNzAwMDAwMDAwfQ:abcdef1234567890';
  const url = buildVerificationUrl(sampleSigned, 'https://erp.atrium.dz');
  assert.equal(url, `https://erp.atrium.dz/?verify=${encodeURIComponent(sampleSigned)}`);
  assert.equal(extractAutoIdTokenFromInput(url), sampleSigned);
  assert.equal(extractAutoIdTokenFromInput(`/?verify=${encodeURIComponent(sampleSigned)}`), sampleSigned);

  const parsedSignedUrl = parseAtriumToken(url);
  assert.equal(parsedSignedUrl.format, 'atrium_v1_signed');
  assert.equal(parsedSignedUrl.tokenType, 'client');
  assert.equal(parsedSignedUrl.entityId, 'cli_1');
  assert.equal(parsedSignedUrl.businessId, 'biz_1');
  assert.equal(parsedSignedUrl.sourceUrl, url);
});

test('Structured ATRIUM:* prefixes map accurately to tokenType and entityId', () => {
  const rx = parseAtriumToken('https://erp.atrium.dz/?verify=ATRIUM%3ARX%3Aord_55%3Apat_12');
  assert.equal(rx.tokenType, 'rx');
  assert.equal(rx.entityId, 'ord_55');

  const cert = parseAtriumToken('ATRIUM:CERT:PES:PES-2026-077:04521-120-09');
  assert.equal(cert.tokenType, 'cert');
  assert.equal(cert.entityId, 'PES-2026-077');

  const stf = parseAtriumToken('ATRIUM:STF:emp_09:MAT-009');
  assert.equal(stf.tokenType, 'staff');
  assert.equal(stf.entityId, 'emp_09');

  const pkt = parseAtriumToken('ATRIUM:PKT:TRK-9988');
  assert.equal(pkt.tokenType, 'parcel');
  assert.equal(pkt.entityId, 'TRK-9988');

  const ani = parseAtriumToken('ATRIUM:ANI:DZ-16-0041');
  assert.equal(ani.tokenType, 'asset');
  assert.equal(ani.entityId, 'DZ-16-0041');
});

test('exportQrSvgMarkup and exportCompositeCardSvgMarkup generate clean ISO XML SVG with high-contrast #111111 on #FFFFFF', async () => {
  const { exportQrSvgMarkup, exportCompositeCardSvgMarkup } = await import('./autoIdEngine');
  const qrSvg = exportQrSvgMarkup('https://erp.atrium.dz/?verify=ATRIUM%3AINV%3AFAC-1', 'M', 320);
  assert.ok(qrSvg.startsWith('<?xml version="1.0"'));
  assert.ok(qrSvg.includes('<svg xmlns="http://www.w3.org/2000/svg"'));
  assert.ok(qrSvg.includes('fill="#FFFFFF"'));
  assert.ok(qrSvg.includes('fill="#111111"'));

  const cardSvg = exportCompositeCardSvgMarkup({
    title: 'Pass Adhérent',
    subtitle: 'Atrium Club',
    badgeText: 'ACTIF',
    metaLines: ['ID: MEM-001'],
    qrValue: 'https://erp.atrium.dz/?verify=ATRIUM%3ACLI%3Amembership%3Amem_1',
    barcodeValue: 'MEM-001',
    barcodeFormat: 'code128',
    footerText: 'ATRIUM AUTO-ID',
  });
  assert.ok(cardSvg.includes('Pass Adhérent'));
  assert.ok(cardSvg.includes('fill="#111111"'));
  assert.ok(cardSvg.includes('MEM-001'));
});
});
