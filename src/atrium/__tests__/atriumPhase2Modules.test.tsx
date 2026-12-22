import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { setPhase2_5EnabledForTests } from '../../config/featureFlags';
import { clearOfflineQueue, clearQuarantinedMutations } from '../../lib/supabase/offlineQueue';
import { atriumActions, getGlobalState, loginWithPinAction, setLanguageAction, useAtriumActions, selectCurrentBiKpiDefinitionsFromState, selectCurrentBiReportSnapshotsFromState, selectCurrentBiSavedReportsFromState, selectCurrentBusinessConfigFromState, selectCurrentProductsFromState, selectCurrentPlatformApiKeysFromState, selectCurrentPlatformApprovalRequestsFromState, selectCurrentPlatformApprovalRulesFromState, selectCurrentPlatformAttachmentsFromState, selectCurrentPlatformCustomFieldsFromState, selectCurrentPlatformPrintTemplatesFromState, selectCurrentPlatformWebhookDeliveriesFromState, selectCurrentPlatformWebhooksFromState, selectCurrentMembersFromState, selectCurrentSecurityPolicyFromState, useAtriumStore } from '../../services/store';
import { evaluateBiKpiRegistry } from '../../utils/biKpiRegistry';
import { canAccessRoute } from '../../utils/routePermissions';
import { dzdToCentimes } from '../../utils/money';
import { BiAnalyticsWorkspace } from '../../components/common/bi/BiAnalyticsWorkspace';
import type { UnifiedDocument, Product, PurchaseDocument, ScfJournalEntry } from '../../types/index';
import { canPurgeAttachment, verifyApiKeyAccess, verifyWebhookSignature } from '../../utils/platformGovernanceEngine';
import { PlatformGovernanceWorkspace } from '../../components/common/platform/PlatformGovernanceWorkspace';
import { generateTotpToken } from '../../utils/securityPolicy';
import { SecurityRbacWorkspace } from '../../components/common/security/SecurityRbacWorkspace';
import { getEligibleReminderEventsForCategory } from '../../utils/reminderEngine';
import { resolveCategoryCapabilities } from '../../utils/categoryCapabilities';
import { ReminderEngineWorkspace } from '../../components/common/reminders/ReminderEngineWorkspace';
import { computeBankCashReconciliation, computeGeneralLedger, computeTrialBalance, computeTvaG50AidReport, getG50PreparationDisclaimer } from '../../utils/scfAccountingEngine';
import { ScfAccountingWorkspace } from '../../components/common/accounting/ScfAccountingWorkspace';
import { ScfPrintReportModal } from '../../components/common/accounting/ScfPrintReportModal';
import { Customer360Panel } from '../../components/common/crm/Customer360Panel';
import { CrmPartyMergeModal } from '../../components/common/crm/CrmPartyMergeModal';

vi.mock('react-dom', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-dom')>();
  return {
    ...actual,
    createPortal: (node: React.ReactNode) => node,
  };
});

// --- Source: phase2BiRegistry.test.tsx ---
describe("phase2BiRegistry.test.tsx", () => {
function HookBridge({ onActions }: { onActions: (a: ReturnType<typeof useAtriumActions>) => void }) {
  const actions = useAtriumActions();
  onActions(actions);
  return null;
}

describe('Phase 2 Step 9 (6.10) — Unified BI KPI Registry, Cross-Vertical Reports & RBAC', () => {
  beforeEach(() => {
    setPhase2_5EnabledForTests(true);
    clearOfflineQueue();
    clearQuarantinedMutations();
    if (typeof localStorage !== 'undefined') {
      localStorage.clear();
    }
    atriumActions.resetAllData();
    setLanguageAction('en');
    const pinResult = loginWithPinAction('1234');
    expect(pinResult.success).toBe(true);
  });

  afterEach(() => {
    setPhase2_5EnabledForTests(null);
  });

  it('reconciles canonical KPIs without double-counting bridged sales, computes aging buckets & branch comparison', () => {
    const state = getGlobalState();
    const accountId = state.account.id;
    const businessId = state.currentBusinessId;
    const branchId = state.currentBranchId;
    const now = new Date('2026-11-27T12:00:00.000Z');

    const docs: UnifiedDocument[] = [
      {
        id: 'doc_inv_bridged',
        accountId,
        businessId,
        branchId,
        sourceVertical: 'trading_commercial',
        docType: 'facture',
        draftNumber: 'DRF-100',
        docNumber: 'FAC-2026-0100',
        fiscalYear: 2026,
        status: 'PartiallyPaid',
        partyName: 'Client One',
        docDate: '2026-11-20',
        dueDate: '2026-10-01', // 57 days overdue -> 31_60 bucket
        paymentMethod: 'cash',
        paymentTerms: '30d',
        currency: 'DZD',
        fxRate: 1,
        fxRateDate: '2026-11-20',
        timbreBasis: 'exempt',
        items: [],
        tvaBreakdown: [],
        totalHtRawCentimes: dzdToCentimes(50000),
        generalDiscountPercent: 0,
        totalHtFinalCentimes: dzdToCentimes(50000),
        totalTvaCentimes: 0,
        timbreFiscalCentimes: 0,
        totalTtcCentimes: dzdToCentimes(50000),
        guaranteeRetentionPercent: 0,
        guaranteeRetentionCentimes: 0,
        netToPayCentimes: dzdToCentimes(50000),
        paidCentimes: dzdToCentimes(20000),
        balanceDueCentimes: dzdToCentimes(30000),
        fiscalHeaderSnapshot: { companyName: 'Atrium' },
        totalsInWordsFr: '',
        totalsInWordsAr: '',
        includeStampSignature: false,
        sourceEntityType: 'sale',
        sourceEntityId: 'sale_already_bridged',
        printedCount: 0,
        version: 1,
        createdAt: '2026-11-20T10:00:00.000Z',
        updatedAt: '2026-11-20T10:00:00.000Z',
      },
      {
        id: 'doc_inv_old',
        accountId,
        businessId,
        branchId,
        sourceVertical: 'trading_commercial',
        docType: 'facture',
        draftNumber: 'DRF-009',
        docNumber: 'FAC-2026-0009',
        fiscalYear: 2026,
        status: 'Issued',
        partyName: 'Client Two',
        docDate: '2026-11-18',
        dueDate: '2026-08-10', // >90 days overdue -> 90_plus bucket
        paymentMethod: 'bank_transfer',
        paymentTerms: '30d',
        currency: 'DZD',
        fxRate: 1,
        fxRateDate: '2026-11-18',
        timbreBasis: 'exempt',
        items: [],
        tvaBreakdown: [],
        totalHtRawCentimes: dzdToCentimes(10000),
        generalDiscountPercent: 0,
        totalHtFinalCentimes: dzdToCentimes(10000),
        totalTvaCentimes: 0,
        timbreFiscalCentimes: 0,
        totalTtcCentimes: dzdToCentimes(10000),
        guaranteeRetentionPercent: 0,
        guaranteeRetentionCentimes: 0,
        netToPayCentimes: dzdToCentimes(10000),
        paidCentimes: 0,
        balanceDueCentimes: dzdToCentimes(10000),
        fiscalHeaderSnapshot: { companyName: 'Atrium' },
        totalsInWordsFr: '',
        totalsInWordsAr: '',
        includeStampSignature: false,
        printedCount: 0,
        version: 1,
        createdAt: '2026-11-18T10:00:00.000Z',
        updatedAt: '2026-11-18T10:00:00.000Z',
      },
    ];

    const res = evaluateBiKpiRegistry({
      accountId,
      businessId,
      branches: state.branches,
      unifiedDocuments: docs,
      unifiedPayments: [],
      sales: [
        {
          id: 'sale_already_bridged',
          businessId,
          branchId,
          facilityId: branchId,
          totalAmount: 50000,
          paymentMethod: 'Cash',
          status: 'Completed',
          items: [],
          createdAt: '2026-11-20T10:00:00.000Z',
          updatedAt: '2026-11-20T10:00:00.000Z',
        } as any,
        {
          id: 'sale_unbridged',
          businessId,
          branchId,
          facilityId: branchId,
          totalAmount: 5000,
          paymentMethod: 'Cash',
          status: 'Completed',
          items: [],
          createdAt: '2026-11-21T10:00:00.000Z',
          updatedAt: '2026-11-21T10:00:00.000Z',
        } as any,
      ],
      products: [],
      wmsStockLots: [],
      payrollRuns: [],
      purchaseDocs: [],
      pmExpenses: [],
      freelanceExpenses: [],
      scfJournalEntries: [],
      preset: '30d',
      anchorDate: now,
    });

    // 50,000 + 10,000 from docs + 5,000 unbridged = 65,000 DZD (6,500,000 centimes)
    expect(res.metricsByCode.gross_invoiced_revenue).toBe(dzdToCentimes(65000));
    expect(res.metricsByCode.receivables_outstanding).toBe(dzdToCentimes(40000));

    const b31_60 = res.agingBuckets.find((b) => b.bucket === '31_60');
    const b90Plus = res.agingBuckets.find((b) => b.bucket === '90_plus');
    expect(b31_60?.amountCentimes).toBe(dzdToCentimes(30000));
    expect(b90Plus?.amountCentimes).toBe(dzdToCentimes(10000));
    expect(res.branchComparison.length).toBeGreaterThanOrEqual(1);
  });

  it('validates scheduled report emails, updates KPI targets, generates snapshots, and soft-deletes saved reports', () => {
    let actions!: ReturnType<typeof useAtriumActions>;
    renderToStaticMarkup(<HookBridge onActions={(a) => (actions = a)} />);

    const updatedDef = actions.upsertBiKpiDefinition({
      kpiCode: 'collection_efficiency_pct',
      targetValue: 92,
    });
    expect(updatedDef.targetValue).toBe(92);
    expect(
      selectCurrentBiKpiDefinitionsFromState(getGlobalState()).find(
        (d) => d.kpiCode === 'collection_efficiency_pct'
      )?.targetValue
    ).toBe(92);

    const invalidEmailRes = actions.saveBiReportConfig({
      title: 'Weekly Executive Pack',
      reportType: 'executive_overview',
      kpiCodes: ['gross_invoiced_revenue'],
      dateRangePreset: '30d',
      scheduleCron: '0 8 * * 1',
      scheduleRecipientsRaw: 'bad-email, cfo@atrium.dz',
    });
    expect(invalidEmailRes.ok).toBe(false);
    if (!invalidEmailRes.ok) {
      expect(invalidEmailRes.errorCode).toBe('INVALID_RECIPIENT_EMAIL');
    }

    const savedRes = actions.saveBiReportConfig({
      title: 'Weekly Executive Pack',
      reportType: 'executive_overview',
      kpiCodes: ['gross_invoiced_revenue', 'receivables_outstanding'],
      dateRangePreset: '30d',
      scheduleCron: '0 8 * * 1',
      scheduleRecipientsRaw: 'ceo@atrium.dz, finance@atrium.dz',
    });
    expect(savedRes.ok).toBe(true);
    if (!savedRes.ok) return;

    const snap = actions.generateBiReportSnapshot({
      reportId: savedRes.report.id,
      preset: '30d',
    });
    expect(snap.reportId).toBe(savedRes.report.id);
    expect(
      selectCurrentBiReportSnapshotsFromState(getGlobalState()).some((s) => s.id === snap.id)
    ).toBe(true);

    const refreshedReport = selectCurrentBiSavedReportsFromState(getGlobalState()).find(
      (r) => r.id === savedRes.report.id
    );
    expect(Boolean(refreshedReport?.lastDispatchedAt)).toBe(true);

    expect(actions.deleteBiSavedReport(savedRes.report.id)).toBe(true);
    expect(
      selectCurrentBiSavedReportsFromState(getGlobalState()).some(
        (r) => r.id === savedRes.report.id
      )
    ).toBe(false);
  });

  it('enforces executive and RBAC-granted access to bi_reports across verticals', () => {
    const ownerUser = { id: 'usr_owner', role: 'owner' as const, roleRank: 10 };
    const staffUser = { id: 'usr_staff', role: 'staff' as const, roleRank: 1 };

    // Owners / executives allowed across all verticals
    for (const cat of [
      'membership_session',
      'pos_inventory',
      'trading_commercial',
      'project_milestone',
      'medical_clinic',
      'legal_accounting',
    ]) {
      expect(
        canAccessRoute(
          cat,
          { currentUser: ownerUser as any, activePmRole: 'direction' },
          'bi_reports'
        )
      ).toBe(true);
    }

    // Non-executive staff blocked by default
    expect(
      canAccessRoute(
        'pos_inventory',
        { currentUser: staffUser as any, activePosRole: 'staff' },
        'bi_reports'
      )
    ).toBe(false);

    // Explicit bi_reports grant unlocks bi_reports for that operational role (including legacy 'staff' alias -> 'cashier')
    expect(
      canAccessRoute(
        'pos_inventory',
        {
          currentUser: staffUser as any,
          businessId: 'biz_test',
          activePosRole: 'staff',
          businessConfig: {
            categorySettings: {
              __screenAccessByRole: {
                cashier: {
                  bi_reports: 'full',
                },
              },
            },
          },
        },
        'bi_reports'
      )
    ).toBe(true);
  });

  it('renders BiAnalyticsWorkspace across EN, FR, and AR locales cleanly', () => {
    setLanguageAction('en');
    const htmlEn = renderToStaticMarkup(<BiAnalyticsWorkspace />);
    expect(htmlEn).toContain('Workspace');
    expect(htmlEn).toContain('Performance Overview');
    expect(htmlEn).not.toContain('phase2_bi_');

    setLanguageAction('fr');
    const htmlFr = renderToStaticMarkup(<BiAnalyticsWorkspace />);
    expect(htmlFr).toContain('Espace Groupe');
    expect(htmlFr).toContain('Synthèse Performance');
    expect(htmlFr).not.toContain('phase2_bi_');

    setLanguageAction('ar');
    const htmlAr = renderToStaticMarkup(<BiAnalyticsWorkspace />);
    expect(htmlAr).toContain('مساحة العمل');
    expect(htmlAr).toContain('ملخص');
    expect(htmlAr).not.toContain('phase2_bi_');
  });
});
});
// --- Source: phase2PlatformGovernance.test.tsx ---
describe("phase2PlatformGovernance.test.tsx", () => {
function HookBridge({ onActions }: { onActions: (a: ReturnType<typeof useAtriumActions>) => void }) {
  const actions = useAtriumActions();
  onActions(actions);
  return null;
}

describe('Phase 2 Step 8 (6.9) — Maker-Checker, Attachments, Custom Schema, API Keys & Webhooks', () => {
  beforeEach(() => {
    clearOfflineQueue();
    clearQuarantinedMutations();
    if (typeof localStorage !== 'undefined') {
      localStorage.clear();
    }
    atriumActions.resetAllData();
    setLanguageAction('en');
    const pinResult = loginWithPinAction('1234');
    expect(pinResult.success).toBe(true);
  });

  it('enforces maker-checker rules, blocks self-approval by default, and supports distinct-checker & sole-owner fallback', () => {
    let actions!: ReturnType<typeof useAtriumActions>;
    renderToStaticMarkup(<HookBridge onActions={(a) => (actions = a)} />);

    const savedRule = actions.savePlatformApprovalRule({
      actionScope: 'discount',
      ruleName: 'Discount >= 5000 DZD',
      thresholdCentimes: dzdToCentimes(5000),
      requireDualControl: true,
      isActive: true,
    });
    expect(savedRule.actionScope).toBe('discount');
    expect(
      selectCurrentPlatformApprovalRulesFromState(getGlobalState()).some(
        (r) => r.id === savedRule.id && r.thresholdCentimes === dzdToCentimes(5000)
      )
    ).toBe(true);

    const submitted = actions.submitPlatformApprovalRequest({
      actionScope: 'discount',
      entityType: 'invoice',
      entityId: 'FAC-2026-088',
      entityLabel: 'FAC-2026-088 VIP',
      amountCentimes: dzdToCentimes(12000),
      percentDelta: 20,
      reason: 'Annual fleet agreement',
    });
    expect(submitted.ruleMatched).toBe(true);
    expect(submitted.request.status).toBe('pending');
    expect(
      selectCurrentPlatformApprovalRequestsFromState(getGlobalState()).some(
        (r) => r.id === submitted.request.id
      )
    ).toBe(true);

    // Same operator cannot self-approve without sole-owner override
    const selfBlocked = actions.decidePlatformApprovalRequest({
      requestId: submitted.request.id,
      decision: 'approved',
      allowSoleOwnerFallback: false,
    });
    expect(selfBlocked.ok).toBe(false);
    if (!selfBlocked.ok) {
      expect(selfBlocked.reasonCode).toBe('APPROVAL_SELF_DECISION_FORBIDDEN');
    }

    // Sole-owner fallback explicitly allowed succeeds for the audit record
    const soleApproved = actions.decidePlatformApprovalRequest({
      requestId: submitted.request.id,
      decision: 'approved',
      decisionNote: 'Sole owner emergency approval',
      allowSoleOwnerFallback: true,
    });
    expect(soleApproved.ok).toBe(true);
    if (soleApproved.ok) {
      expect(soleApproved.request.status).toBe('approved');
      expect(soleApproved.request.decisionNote).toBe('Sole owner emergency approval');
    }
  });

  it('validates attachments, blocks purge under legal hold, issues signed URLs, and saves custom fields & print templates', () => {
    let actions!: ReturnType<typeof useAtriumActions>;
    renderToStaticMarkup(<HookBridge onActions={(a) => (actions = a)} />);

    // Reject dangerous executable extension / MIME
    const rejectedExec = actions.registerPlatformAttachment({
      entityType: 'invoice',
      entityId: 'FAC-1',
      entityLabel: 'FAC-1',
      fileName: 'payload.exe',
      mimeType: 'application/x-msdownload',
      sizeBytes: 2048,
      virusScanStatus: 'clean',
      retentionDays: 365,
      legalHold: false,
    });
    expect(rejectedExec.ok).toBe(false);

    // Reject oversized (>25MB)
    const rejectedHuge = actions.registerPlatformAttachment({
      entityType: 'invoice',
      entityId: 'FAC-1',
      entityLabel: 'FAC-1',
      fileName: 'scan.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 30 * 1024 * 1024,
      virusScanStatus: 'clean',
      retentionDays: 365,
      legalHold: false,
    });
    expect(rejectedHuge.ok).toBe(false);

    // Register valid PDF with legal hold
    const validAtt = actions.registerPlatformAttachment({
      entityType: 'contract',
      entityId: 'CTR-2026-09',
      entityLabel: 'CTR-2026-09',
      fileName: 'Signed Annex.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 120_000,
      virusScanStatus: 'clean',
      retentionDays: 1825,
      legalHold: true,
    });
    expect(validAtt.ok).toBe(true);
    if (!validAtt.ok) return;

    const attId = validAtt.attachment.id;
    expect(
      selectCurrentPlatformAttachmentsFromState(getGlobalState()).some((a) => a.id === attId)
    ).toBe(true);

    const signed = actions.issueAttachmentSignedUrl({ attachmentId: attId, ttlSeconds: 600 });
    expect(signed.ok).toBe(true);
    if (signed.ok) {
      expect(signed.signedUrl).toContain('/storage/v1/object/sign/');
      expect(signed.signedUrl).toContain('token=');
    }

    // Purge blocked while legal hold active
    const purgeBlocked = actions.purgePlatformAttachment(attId);
    expect(purgeBlocked.ok).toBe(false);
    if (!purgeBlocked.ok) {
      expect(purgeBlocked.reasonCode).toBe('LEGAL_HOLD_ACTIVE');
    }

    // Release legal hold: retention window still protects recently registered file
    const released = actions.toggleAttachmentLegalHold(attId);
    expect(released?.legalHold).toBe(false);
    const retentionBlocked = actions.purgePlatformAttachment(attId);
    expect(retentionBlocked.ok).toBe(false);
    if (!retentionBlocked.ok) {
      expect(retentionBlocked.reasonCode).toBe('RETENTION_ACTIVE');
    }
    expect(
      released ? canPurgeAttachment(released, Date.now() + 2000 * 86_400_000).allowed : false
    ).toBe(true);

    // Custom fields & print templates
    const cf = actions.upsertPlatformCustomField({
      entityType: 'invoice',
      fieldKey: 'po_reference',
      labelEn: 'PO Reference',
      labelFr: 'Réf Bon de Commande',
      labelAr: 'مرجع طلب الشراء',
      fieldType: 'text',
      isRequired: true,
    });
    expect(cf.fieldKey).toBe('po_reference');
    expect(
      selectCurrentPlatformCustomFieldsFromState(getGlobalState()).some((f) => f.id === cf.id)
    ).toBe(true);

    const tpl = actions.upsertPlatformPrintTemplate({
      docType: 'invoice',
      footerNote: 'Payment due within 30 days',
      accentColor: '#C9461F',
      showQr: true,
      showStamp: false,
    });
    expect(tpl.footerNote).toBe('Payment due within 30 days');
    expect(
      selectCurrentPlatformPrintTemplatesFromState(getGlobalState()).some(
        (p) => p.docType === 'invoice' && p.showStamp === false
      )
    ).toBe(true);
  });

  it('issues scoped API keys, blocks SSRF webhook URLs, verifies HMAC signatures, retries failures, and scrubs secrets from backups', () => {
    let actions!: ReturnType<typeof useAtriumActions>;
    renderToStaticMarkup(<HookBridge onActions={(a) => (actions = a)} />);

    const issued = actions.createPlatformApiKey({
      label: 'Accounting ERP Bridge',
      scopes: ['invoices:read', 'bi:read'],
      rateLimitPerMinute: 120,
      expiresInDays: 365,
    });
    expect(issued.plaintextToken.startsWith('atr_live_')).toBe(true);
    expect(issued.record.keyHash).not.toBe(issued.plaintextToken);

    // Verify API key check with scoped authorization
    const verified = verifyApiKeyAccess({
      presentedToken: issued.plaintextToken,
      keys: selectCurrentPlatformApiKeysFromState(getGlobalState()),
      requiredScope: 'bi:read',
    });
    expect(verified.ok).toBe(true);

    const forbiddenScope = verifyApiKeyAccess({
      presentedToken: issued.plaintextToken,
      keys: selectCurrentPlatformApiKeysFromState(getGlobalState()),
      requiredScope: 'crm:write',
    });
    expect(forbiddenScope.ok).toBe(false);

    // SSRF local webhook blocked
    const ssrfBlocked = actions.createPlatformWebhook({
      label: 'Localhost SSRF',
      endpointUrl: 'http://127.0.0.1:8080/hook',
      subscribedEvents: ['invoice.issued'],
    });
    expect(ssrfBlocked.ok).toBe(false);

    // Valid HTTPS webhook
    const whRes = actions.createPlatformWebhook({
      label: 'Partner Ledger Hook',
      endpointUrl: 'https://hooks.partner-erp.dz/ingest',
      subscribedEvents: ['invoice.issued', 'payment.recorded'],
      maxRetries: 2,
    });
    expect(whRes.ok).toBe(true);
    if (!whRes.ok) return;

    // Backup export must scrub plaintext API token & webhook signing secret
    const exportedJson = actions.exportDatabase();
    expect(exportedJson.includes(issued.plaintextToken)).toBe(false);
    expect(exportedJson.includes(whRes.plaintextSecret)).toBe(false);

    // Trigger signed delivery & verify HMAC signature
    const delivered = actions.triggerWebhookDelivery({
      webhookId: whRes.webhook.id,
      eventType: 'invoice.issued',
      payloadJson: { invoiceId: 'FAC-2026-099', totalCentimes: 450000 },
      simulateHttpStatus: 200,
    });
    expect(delivered?.status).toBe('delivered');
    if (delivered) {
      expect(
        verifyWebhookSignature({
          secret: whRes.plaintextSecret,
          signatureHeader: delivered.signatureHeader,
          payloadJson: delivered.payloadJson,
        })
      ).toBe(true);
    }

    // Simulate 502 failure -> retrying -> dead_letter -> manual retry delivered
    const failed1 = actions.triggerWebhookDelivery({
      webhookId: whRes.webhook.id,
      eventType: 'payment.recorded',
      simulateHttpStatus: 502,
    });
    expect(failed1?.status).toBe('retrying');
    if (failed1) {
      const deadLetter = actions.retryWebhookDelivery({
        deliveryId: failed1.id,
        simulateHttpStatus: 502,
      });
      expect(deadLetter?.status).toBe('dead_letter');

      const recovered = actions.retryWebhookDelivery({
        deliveryId: failed1.id,
        simulateHttpStatus: 200,
      });
      expect(recovered?.status).toBe('delivered');
    }

    expect(selectCurrentPlatformWebhooksFromState(getGlobalState()).length).toBeGreaterThanOrEqual(1);
    expect(
      selectCurrentPlatformWebhookDeliveriesFromState(getGlobalState()).length
    ).toBeGreaterThanOrEqual(2);

    // Revoke API key and verify revocation blocks further auth
    actions.revokePlatformApiKey(issued.record.id);
    const afterRevoke = verifyApiKeyAccess({
      presentedToken: issued.plaintextToken,
      keys: selectCurrentPlatformApiKeysFromState(getGlobalState()),
      requiredScope: 'bi:read',
    });
    expect(afterRevoke.ok).toBe(false);
  });

  it('renders PlatformGovernanceWorkspace live Maker-Checker & Legal Hold governance across EN, FR, and AR locales cleanly', () => {
    setLanguageAction('en');
    const htmlEn = renderToStaticMarkup(<PlatformGovernanceWorkspace />);
    expect(htmlEn).toContain('Platform Governance &amp; Integrations');
    expect(htmlEn).toContain('Active Policies');
    expect(htmlEn).toContain('Approval Workflows &amp; Maker-Checker');
    expect(htmlEn).not.toContain('phase2_plat_');

    setLanguageAction('fr');
    const htmlFr = renderToStaticMarkup(<PlatformGovernanceWorkspace />);
    expect(htmlFr).toContain('Gouvernance Plateforme &amp; Intégrations');
    expect(htmlFr).toContain('Politiques actives');
    expect(htmlFr).toContain('Circuits de validation &amp; Maker-Checker');
    expect(htmlFr).not.toContain('phase2_plat_');

    setLanguageAction('ar');
    const htmlAr = renderToStaticMarkup(<PlatformGovernanceWorkspace />);
    expect(htmlAr).toContain('حوكمة المنصة والتكاملات');
    expect(htmlAr).toContain('سياسات نشطة');
    expect(htmlAr).toContain('مسارات الموافقة والتدقيق الثنائي');
    expect(htmlAr).not.toContain('phase2_plat_');
  });
});
});
// --- Source: phase2RbacSecurity.test.tsx ---
describe("phase2RbacSecurity.test.tsx", () => {
function HookBridge({ onActions }: { onActions: (a: ReturnType<typeof useAtriumActions>) => void }) {
  const actions = useAtriumActions();
  onActions(actions);
  return null;
}

describe('Phase 2 Step 7 (6.8) — RBAC, Owner 2FA & PIN Lockout Integration', () => {
  beforeEach(() => {
    setPhase2_5EnabledForTests(true);
    clearOfflineQueue();
    clearQuarantinedMutations();
    if (typeof localStorage !== 'undefined') {
      localStorage.clear();
    }
    atriumActions.resetAllData();
    setLanguageAction('en');
    const pinResult = loginWithPinAction('1234');
    expect(pinResult.success).toBe(true);
  });

  afterEach(() => {
    setPhase2_5EnabledForTests(null);
  });

  it('configures RBAC cells and presets while protecting Owner governance from lockout', () => {
    let actions!: ReturnType<typeof useAtriumActions>;
    renderToStaticMarkup(<HookBridge onActions={(a) => (actions = a)} />);

    // Cannot lock out owner on settings
    const blocked = actions.setRoleScreenAccess({
      roleKey: 'owner',
      screenId: 'settings',
      mode: 'none',
    });
    expect(blocked.ok).toBe(false);
    expect(
      canAccessRoute(
        'membership_session',
        { currentUser: { id: 'stf_owner', role: 'Owner', roleRank: 4 } },
        'settings'
      )
    ).toBe(true);

    // Grant staff access to finance view and verify live route check honors it
    const granted = actions.setRoleScreenAccess({
      roleKey: 'staff',
      screenId: 'finance',
      mode: 'full',
    });
    expect(granted.ok).toBe(true);

    const state = getGlobalState();
    const cfg = selectCurrentBusinessConfigFromState(state);
    expect(
      canAccessRoute(
        'membership_session',
        {
          currentUser: { id: 'stf_staff', role: 'Staff', roleRank: 1 },
          businessId: state.currentBusinessId,
          activeMembershipRole: 'staff',
          businessConfig: cfg,
        },
        'finance'
      )
    ).toBe(true);

    // Reset role overrides then reset all workspace overrides
    const presetRes = actions.resetRoleScreenAccess('staff');
    expect(presetRes.ok).toBe(true);

    const resetRes = actions.resetAllRoleScreenAccess();
    expect(resetRes.ok).toBe(true);
  });

  it('enforces Owner 2FA TOTP enrollment, recovery codes, PIN lockout, and backup secret scrubbing', () => {
    let actions!: ReturnType<typeof useAtriumActions>;
    renderToStaticMarkup(<HookBridge onActions={(a) => (actions = a)} />);

    const enroll = actions.beginOwner2faEnrollment();
    expect(enroll.recoveryCodes.length).toBe(6);
    expect(enroll.otpAuthUri.startsWith('otpauth://totp/')).toBe(true);

    const badEnable = actions.enableOwner2fa({
      secret: enroll.secret,
      totpCode: '000000',
      recoveryCodes: enroll.recoveryCodes,
    });
    expect(badEnable.ok).toBe(false);

    const validToken = generateTotpToken(enroll.secret);
    const okEnable = actions.enableOwner2fa({
      secret: enroll.secret,
      totpCode: validToken,
      recoveryCodes: enroll.recoveryCodes,
    });
    expect(okEnable.ok).toBe(true);

    const policy = selectCurrentSecurityPolicyFromState(getGlobalState());
    expect(policy.owner2faEnabled).toBe(true);
    expect(policy.owner2faSecretMasked).toBe(enroll.maskedSecret);

    // Backup export must strip plaintext owner2faVerifier
    const exportedJson = actions.exportDatabase();
    expect(exportedJson.includes(enroll.secret)).toBe(false);

    // Lock active session manually and require PIN + 2FA
    actions.lockActiveSession('manual_lock');
    expect(getGlobalState().sessionLockState?.isLocked).toBe(true);

    const step1 = actions.unlockActiveSessionWithPinAnd2fa({ pin: '1234' });
    expect(step1.success).toBe(false);
    expect(step1.requires2fa).toBe(true);

    // Unlock using single-use recovery code
    const step2 = actions.unlockActiveSessionWithPinAnd2fa({
      pin: '1234',
      totpOrRecoveryCode: enroll.recoveryCodes[0],
    });
    expect(step2.success).toBe(true);
    expect(getGlobalState().sessionLockState?.isLocked).toBe(false);
    expect(selectCurrentSecurityPolicyFromState(getGlobalState()).owner2faRecoveryHashes.length).toBe(5);

    // Lower max PIN attempts to 3 and trigger brute-force lockout
    actions.updateSecurityWorkspacePolicy({ pinLockMaxAttempts: 3, pinLockoutSeconds: 120 });
    expect(actions.unlockActiveSessionWithPinAnd2fa({ pin: '0001' }).locked).toBe(false);
    expect(actions.unlockActiveSessionWithPinAnd2fa({ pin: '0002' }).locked).toBe(false);
    const lockedAttempt = actions.unlockActiveSessionWithPinAnd2fa({ pin: '0003' });
    expect(lockedAttempt.locked).toBe(true);
    expect((lockedAttempt.remainingSeconds || 0) >= 100).toBe(true);
  });

  it('renders SecurityRbacWorkspace cleanly across EN, FR, and AR locales without legacy RBAC or Law 18-07 views', () => {
    setLanguageAction('en');
    const htmlEn = renderToStaticMarkup(<SecurityRbacWorkspace />);
    expect(htmlEn).toContain('2FA &amp; Session Policy');
    expect(htmlEn).toContain('TOTP · PIN');
    expect(htmlEn).not.toContain('RBAC Permission Matrix');
    expect(htmlEn).not.toContain('Law 18-07');

    setLanguageAction('fr');
    const htmlFr = renderToStaticMarkup(<SecurityRbacWorkspace />);
    expect(htmlFr).toContain('2FA &amp; Politique Session');
    expect(htmlFr).not.toContain('Matrice des Permissions RBAC');
    expect(htmlFr).not.toContain('Loi 18-07');

    setLanguageAction('ar');
    const htmlAr = renderToStaticMarkup(<SecurityRbacWorkspace />);
    expect(htmlAr).toContain('2FA وسياسة الجلسة');
    expect(htmlAr).not.toContain('مصفوفة صلاحيات الأدوار');
  });
});
});
// --- Source: phase2ReminderEngine.test.tsx ---
describe("phase2ReminderEngine.test.tsx", () => {
function readStoreSnapshot() {
  let snap: ReturnType<typeof useAtriumStore> | null = null;
  const Probe: React.FC = () => {
    snap = useAtriumStore();
    return null;
  };
  renderToStaticMarkup(<Probe />);
  return snap!;
}

describe('Phase 2 Step 4 (6.5): Reminder & Notification Engine', () => {
  beforeEach(() => {
    setPhase2_5EnabledForTests(true);
    clearOfflineQueue();
    clearQuarantinedMutations();
    atriumActions.resetAllData();
    setLanguageAction('fr');
    const pinResult = loginWithPinAction('1234');
    expect(pinResult.success).toBe(true);
  });

  afterEach(() => {
    setPhase2_5EnabledForTests(null);
  });

  it('seeds category-scoped event rules + Africa/Algiers quiet hours and triggers idempotent notifications without duplicates', () => {
    const initialSnap = readStoreSnapshot();
    const cfg = selectCurrentBusinessConfigFromState(getGlobalState());
    const caps = resolveCategoryCapabilities('membership_session', 'owner', cfg);
    const expectedEvents = getEligibleReminderEventsForCategory('membership_session', caps);
    expect(initialSnap.reminderRules).toHaveLength(expectedEvents.length);
    expect(initialSnap.reminderQuietHours.timezone).toBe('Africa/Algiers');

    const nowIso = '2026-11-26T10:00:00.000Z';
    const expiringDate = '2026-11-29';
    atriumActions.addMember({
      fullName: 'Samir Boudiaf',
      email: 'samir.boudiaf@example.com',
      phoneNumber: '0550778899',
      membershipPlanId: initialSnap.plans[0]?.id || 'plan_1',
      remainingSessions: 12,
      gender: 'Male',
      status: 'Active',
      startDate: '2026-10-29',
      expirationDate: expiringDate,
    });

    const firstScan = atriumActions.runReminderEngineScan({
      nowIso,
      showSummaryToast: false,
    });
    expect(firstScan.createdCount).toBeGreaterThanOrEqual(1);
    expect(firstScan.sentCount).toBeGreaterThanOrEqual(1);

    const snapAfterFirst = readStoreSnapshot();
    expect(
      snapAfterFirst.notifications.some((n) => n.title.includes('Samir Boudiaf'))
    ).toBe(true);

    // Second scan at same window must produce 0 duplicates
    const secondScan = atriumActions.runReminderEngineScan({
      nowIso,
      showSummaryToast: false,
    });
    expect(secondScan.createdCount).toBe(0);
    expect(secondScan.logs).toHaveLength(0);
  });

  it('defers external channels during quiet hours and flushes them outside quiet hours while honoring CRM opt-out', () => {
    atriumActions.saveReminderQuietHours({
      enabled: true,
      startTime: '21:00',
      endTime: '08:00',
      timezone: 'Africa/Algiers',
      allowInAppDuringQuiet: true,
    });

    const snap0 = readStoreSnapshot();
    atriumActions.addMember({
      fullName: 'Nadia Benali',
      email: 'nadia.benali@example.com',
      phoneNumber: '0661334455',
      membershipPlanId: snap0.plans[0]?.id || 'plan_1',
      remainingSessions: 12,
      gender: 'Female',
      status: 'Active',
      startDate: '2026-10-29',
      expirationDate: '2026-11-28',
    });

    const snapWithMember = readStoreSnapshot();
    const nadia = snapWithMember.members.find((m) => m.fullName === 'Nadia Benali')!;
    expect(nadia).toBeDefined();

    // Link CRM party for Nadia (with WhatsApp consent enabled initially)
    const { party } = atriumActions.ensurePartyForEntity({
      sourceVertical: 'membership_session',
      entityType: 'member',
      entityId: nadia.id,
      displayName: nadia.fullName,
      phone: nadia.phoneNumber,
    });
    expect(party.optOutAll).toBe(false);

    // 22:30 Algiers = 21:30 UTC (inside quiet hours)
    const quietTimeIso = '2026-11-26T21:30:00.000Z';
    const quietScan = atriumActions.runReminderEngineScan({
      nowIso: quietTimeIso,
      showSummaryToast: false,
    });

    const nadiaLogs = quietScan.logs.filter((l) => l.entityId === nadia.id);
    const inAppLog = nadiaLogs.find((l) => l.channel === 'in_app');
    const waLog = nadiaLogs.find((l) => l.channel === 'whatsapp');

    expect(inAppLog?.status).toBe('sent');
    expect(waLog?.status).toBe('deferred_quiet_hours');
    expect(waLog?.scheduledFor).toBe('2026-11-27T07:00:00.000Z');

    // Flushing while still in quiet hours leaves it deferred
    const prematureFlush = atriumActions.flushDeferredReminders({
      nowIso: '2026-11-26T22:00:00.000Z',
    });
    expect(prematureFlush.flushedCount).toBe(0);
    expect(prematureFlush.stillDeferred).toBeGreaterThanOrEqual(1);

    // Flushing at 09:00 Algiers = 08:00 UTC (outside quiet hours) sends deferred WhatsApp and links CRM log
    const morningFlush = atriumActions.flushDeferredReminders({
      nowIso: '2026-11-27T08:00:00.000Z',
    });
    expect(morningFlush.flushedCount).toBeGreaterThanOrEqual(1);

    const snapAfterFlush = readStoreSnapshot();
    const flushedWa = snapAfterFlush.reminderDeliveryLogs.find((l) => l.id === waLog?.id);
    expect(flushedWa?.status).toBe('scheduled');
    expect(flushedWa?.crmCommLogId).toBeDefined();
    const flushedComm = snapAfterFlush.crmCommunicationLogs.find(
      (c) => c.id === flushedWa?.crmCommLogId
    );
    expect(flushedComm).toBeDefined();
    expect(flushedComm?.status).toBe('queued');

    // Now test CRM opt-out enforcement on an opted-out member
    atriumActions.addMember({
      fullName: 'Karim OptOut',
      email: 'karim.optout@example.com',
      phoneNumber: '0770556677',
      membershipPlanId: snap0.plans[0]?.id || 'plan_1',
      remainingSessions: 12,
      gender: 'Male',
      status: 'Active',
      startDate: '2026-10-29',
      expirationDate: '2026-11-28',
    });
    const karim = readStoreSnapshot().members.find((m) => m.fullName === 'Karim OptOut')!;
    const karimParty = atriumActions.ensurePartyForEntity({
      sourceVertical: 'membership_session',
      entityType: 'member',
      entityId: karim.id,
      displayName: karim.fullName,
      phone: karim.phoneNumber,
    }).party;
    atriumActions.upsertCrmParty({
      id: karimParty.id,
      displayName: karimParty.displayName,
      optOutAll: true,
    });

    const dayScan = atriumActions.runReminderEngineScan({
      nowIso: '2026-11-27T10:00:00.000Z',
      showSummaryToast: false,
    });
    const karimWa = dayScan.logs.find(
      (l) => l.entityId === karim.id && l.channel === 'whatsapp'
    );
    const karimInApp = dayScan.logs.find(
      (l) => l.entityId === karim.id && l.channel === 'in_app'
    );
    expect(karimWa?.status).toBe('blocked_opt_out');
    expect(karimInApp?.status).toBe('sent');
  });

  it('renders ReminderEngineWorkspace with quiet hours controls, category-scoped event rules, and delivery log', () => {
    atriumActions.runReminderEngineScan({
      nowIso: '2026-11-26T10:00:00.000Z',
      showSummaryToast: false,
    });

    const cfg = selectCurrentBusinessConfigFromState(getGlobalState());
    const caps = resolveCategoryCapabilities('membership_session', 'owner', cfg);
    const expectedEvents = getEligibleReminderEventsForCategory('membership_session', caps);

    const html = renderToStaticMarkup(<ReminderEngineWorkspace />);
    expect(html).toContain('data-testid="reminder-engine-workspace"');
    expect(html).toContain('data-testid="reminder-quiet-hours-panel"');
    expect(html).toContain('data-testid="reminder-rules-list"');
    expect(html).toContain('data-testid="reminder-delivery-log-panel"');
    for (const eventType of expectedEvents) {
      expect(html).toContain(`reminder-rule-row-${eventType}`);
    }
  });
});
});
// --- Source: phase2ScfAccounting.test.tsx ---
describe("phase2ScfAccounting.test.tsx", () => {
function readStoreSnapshot() {
  let snap: ReturnType<typeof useAtriumStore> | null = null;
  const Probe: React.FC = () => {
    snap = useAtriumStore();
    return null;
  };
  renderToStaticMarkup(<Probe />);
  return snap!;
}

describe('Phase 2 Step 2 (6.3): Shared SCF Accounting Layer (Loi 07-11)', () => {
  beforeEach(() => {
    clearOfflineQueue();
    clearQuarantinedMutations();
    atriumActions.resetAllData();
    const initialSnap = readStoreSnapshot();
    const tradingBiz = initialSnap.businesses.find((b) => b.category === 'trading_commercial');
    if (tradingBiz) atriumActions.switchBusiness(tradingBiz.id);
    loginWithPinAction('1234');
    setLanguageAction('fr');
  });

  it('auto-posts balanced VE entry on UnifiedDocument issue and handles cheque receipt, clearance & bounce', () => {
    const doc = atriumActions.createUnifiedDocument({
      docType: 'facture',
      sourceVertical: 'trading_commercial',
      partyName: 'SARL Atlas Distribution',
      partyNif: '002016000088991',
      docDate: '2026-11-18',
      paymentMethod: 'bank_transfer',
      items: [
        {
          description: 'Lot Câbles Industriels',
          isService: false,
          quantity: 2,
          unit: 'u',
          unitPriceHt: 10000,
          tvaPercent: 19,
          discountPercent: 0,
        },
      ],
      issueImmediately: true,
    });

    expect(doc.status).toBe('Issued');
    let state = readStoreSnapshot();
    const saleEntry = state.journalEntries.find(
      (e) => e.sourceDocId === doc.id && e.sourceEventType === 'sale_invoice'
    );
    expect(saleEntry).toBeDefined();
    expect(saleEntry!.journalCode).toBe('VE');
    expect(saleEntry!.totalDebitCentimes).toBe(saleEntry!.totalCreditCentimes);
    expect(saleEntry!.totalDebitCentimes).toBe(2380000);
    expect(saleEntry!.lines.some((l) => l.accountCode === '411000' && l.debitCentimes === 2380000)).toBe(true);
    expect(saleEntry!.lines.some((l) => l.accountCode === '700000' && l.creditCentimes === 2000000)).toBe(true);
    expect(saleEntry!.lines.some((l) => l.accountCode === '445700' && l.creditCentimes === 380000)).toBe(true);

    // Cheque payment -> 511300 debit / 411000 credit
    const chequePayment = atriumActions.recordUnifiedPayment({
      sourceVertical: 'trading_commercial',
      partyName: 'SARL Atlas Distribution',
      method: 'cheque',
      direction: 'inflow',
      amountDzd: 23800,
      paymentDate: '2026-11-19',
      instrumentNumber: 'CHQ-778811',
      instrumentBank: 'BNA',
      allocations: [{ documentId: doc.id }],
    });
    expect(chequePayment).toBeTruthy();

    state = readStoreSnapshot();
    const receiptEntry = state.journalEntries.find(
      (e) => e.sourceDocId === chequePayment!.id && e.sourceEventType === 'payment'
    );
    expect(receiptEntry).toBeDefined();
    expect(receiptEntry!.lines.some((l) => l.accountCode === '511300' && l.debitCentimes === 2380000)).toBe(true);
    expect(receiptEntry!.lines.some((l) => l.accountCode === '411000' && l.creditCentimes === 2380000)).toBe(true);

    // Cheque cleared -> 512000 debit / 511300 credit
    expect(atriumActions.transitionChequeStatus(chequePayment!.id, 'cleared')).toBe(true);
    state = readStoreSnapshot();
    const clearedEntry = state.journalEntries.find(
      (e) => e.sourceDocId === chequePayment!.id && e.sourceEventType === 'instrument_clear'
    );
    expect(clearedEntry).toBeDefined();
    expect(clearedEntry!.journalCode).toBe('BQ');
    expect(clearedEntry!.lines.some((l) => l.accountCode === '512000' && l.debitCentimes === 2380000)).toBe(true);
    expect(clearedEntry!.lines.some((l) => l.accountCode === '511300' && l.creditCentimes === 2380000)).toBe(true);

    // Cheque bounced -> 411000 debit / 512000 credit
    expect(atriumActions.transitionChequeStatus(chequePayment!.id, 'bounced', 'Provision insuffisante')).toBe(true);
    state = readStoreSnapshot();
    const bouncedEntry = state.journalEntries.find(
      (e) => e.sourceDocId === chequePayment!.id && e.sourceEventType === 'instrument_bounce'
    );
    expect(bouncedEntry).toBeDefined();
    expect(bouncedEntry!.lines.some((l) => l.accountCode === '411000' && l.debitCentimes === 2380000)).toBe(true);
    expect(bouncedEntry!.lines.some((l) => l.accountCode === '512000' && l.creditCentimes === 2380000)).toBe(true);
  });

  it('auto-posts balanced SCF entries for payroll approval, purchase receipt, stock voucher, and POS sale', () => {
    let state = readStoreSnapshot();
    const gymBiz = state.businesses.find((b) => b.category === 'membership_session');
    if (gymBiz) atriumActions.switchBusiness(gymBiz.id);

    // 1. Payroll approval -> PA
    const run = atriumActions.generateStaffPayrollRun(2, 2026, 'membership_session');
    expect(run).toBeTruthy();
    atriumActions.approveStaffPayrollRun(run!.id, { markPaid: false });

    state = readStoreSnapshot();
    const paEntry = state.journalEntries.find(
      (e) => e.sourceEventType === 'payroll_run' && e.journalCode === 'PA'
    );
    expect(paEntry).toBeDefined();
    expect(paEntry!.totalDebitCentimes).toBe(paEntry!.totalCreditCentimes);
    expect(paEntry!.lines.some((l) => l.accountCode === '631000')).toBe(true);
    expect(paEntry!.lines.some((l) => l.accountCode === '421000')).toBe(true);
    expect(paEntry!.lines.some((l) => l.accountCode === '431000')).toBe(true);

    const tradingBiz = state.businesses.find((b) => b.category === 'trading_commercial');
    if (tradingBiz) atriumActions.switchBusiness(tradingBiz.id);
    state = readStoreSnapshot();

    // 2. Purchase Order receipt -> AC + ST
    let existingPo: PurchaseDocument | undefined = state.purchaseDocs.find((p) => p.type === 'po');
    if (!existingPo) {
      atriumActions.createPurchaseDoc({
        docNumber: 'BC-2026-9001',
        type: 'po',
        supplierId: state.b2bSuppliers[0]?.id || 'sup_scf_1',
        supplierName: state.b2bSuppliers[0]?.supplierName || 'SARL Fournisseur Test',
        depotId: state.warehouses[0]?.id || 'dep_01',
        depotName: state.warehouses[0]?.name || 'Dépôt Central',
        orderDate: '2026-11-21',
        items: [
          {
            id: 'po_line_1',
            productId: state.products[0]?.id || 'prod_po_1',
            description: state.products[0]?.name || 'Lot Marchandise Test',
            orderedQty: 10,
            receivedQty: 0,
            unitCostHt: 5000,
            tvaPercent: 19,
            unit: 'u',
            totalHt: 50000,
          },
        ],
        totalHt: 50000,
        totalTva: 9500,
        totalTtc: 59500,
        currency: 'DZD',
        status: 'Ordered',
        tenantId: state.account.id,
        facilityId: state.currentBranchId,
      });
      state = readStoreSnapshot();
      existingPo = state.purchaseDocs.find((p) => p.type === 'po');
    }
    expect(existingPo).toBeDefined();
    const br = atriumActions.receivePurchaseDoc(existingPo!.id);
    expect(br).toBeTruthy();

    state = readStoreSnapshot();
    const acEntry = state.journalEntries.find(
      (e) => e.sourceDocId === br!.id && e.sourceEventType === 'purchase_receipt'
    );
    expect(acEntry).toBeDefined();
    expect(acEntry!.journalCode).toBe('AC');
    expect(acEntry!.totalDebitCentimes).toBe(acEntry!.totalCreditCentimes);
    expect(acEntry!.lines.some((l) => l.accountCode === '600000')).toBe(true);
    expect(acEntry!.lines.some((l) => l.accountCode === '401000')).toBe(true);

    const brStockEntry = state.journalEntries.find(
      (e) => e.journalCode === 'ST' && e.sourceEventType === 'stock_movement'
    );
    expect(brStockEntry).toBeDefined();
    expect(brStockEntry!.totalDebitCentimes).toBe(brStockEntry!.totalCreditCentimes);

    // 3. Explicit stock sortie voucher -> ST
    const prod: Product | undefined = state.products[0];
    const prodId = prod?.id || 'prod_test_scf';
    const sv = atriumActions.createStockVoucher({
      voucherNumber: 'BS-2026-9001',
      type: 'sortie',
      date: '2026-11-22',
      depotSourceId: 'dep_01',
      depotSourceName: 'Dépôt Central',
      reason: 'consommation_interne',
      operatorName: 'Magasinier',
      items: [
        {
          productId: prodId,
          productName: prod?.name || 'Article Test',
          quantity: 2,
          unitCostDzd: 1500,
          unit: 'u',
        },
      ],
      totalValuationDzd: 3000,
      tenantId: 'acc_test',
      facilityId: 'br_test',
    });
    expect(sv).toBeTruthy();

    // 4. POS Sale -> CA/VE/BQ
    const saleProduct: Product = prod || {
      id: 'prod_pos_test',
      name: 'Boisson Énergisante',
      price: { amount: 250, currency: 'DZD' },
      stockQuantity: 20,
      category: 'Boissons',
      tenantId: 'acc_test',
      facilityId: 'br_test',
    };
    const posSale = atriumActions.processSale(
      [{ product: saleProduct, quantity: 3 }],
      'Cash'
    );
    expect(posSale).toBeTruthy();

    state = readStoreSnapshot();
    const posScfEntry = state.journalEntries.find(
      (e) => e.sourceDocId === posSale.id && e.sourceEventType === 'pos_sale'
    );
    expect(posScfEntry).toBeDefined();
    expect(posScfEntry!.totalDebitCentimes).toBe(posScfEntry!.totalCreditCentimes);
    expect(posScfEntry!.lines.some((l) => l.accountCode === '530000')).toBe(true);
    expect(posScfEntry!.lines.some((l) => l.accountCode.startsWith('70'))).toBe(true);
  });

  it('enforces executive/expert_comptable RBAC on period close, routes closed-period failures to retry queue, and supports reopening + retry', () => {
    // Non-executive Réceptionniste & Caisse cannot lock periods
    const cashierLogin = loginWithPinAction('4321');
    expect(cashierLogin.success).toBe(true);
    const denied = atriumActions.setAccountingPeriodStatus('2026-10', 'closed');
    expect(denied.ok).toBe(false);
    expect(denied.errorCode).toBe('SCF_PERIOD_PERMISSION_DENIED');

    // Executive Owner can lock periods
    loginWithPinAction('1234');
    const locked = atriumActions.setAccountingPeriodStatus('2026-10', 'closed', 'Clôture mensuelle Oct');
    expect(locked.ok).toBe(true);

    // Backdated entry into closed period is NEVER silently dropped -> goes to scfPostingFailures
    const blockedPost = atriumActions.postManualJournalEntry({
      journalCode: 'OD',
      entryDate: '2026-10-15',
      pieceRef: 'OD-RETRO-01',
      libelle: 'Régularisation Octobre',
      lines: [
        { accountCode: '613000', accountLabel: 'Locations', debitCentimes: 1200000, creditCentimes: 0 },
        { accountCode: '401000', accountLabel: 'Fournisseurs', debitCentimes: 0, creditCentimes: 1200000 },
      ],
    });
    expect(blockedPost.ok).toBe(false);
    expect(blockedPost.errorCode).toBe('SCF_PERIOD_CLOSED');

    let state = readStoreSnapshot();
    const pendingFailure = state.scfPostingFailures.find(
      (f) => f.status === 'pending' && f.errorCode === 'SCF_PERIOD_CLOSED'
    );
    expect(pendingFailure).toBeDefined();
    expect(pendingFailure!.sourceRef).toBe('OD-RETRO-01');

    // Reopen period -> Retry queued failure -> Entry posts cleanly and failure resolves
    const reopened = atriumActions.setAccountingPeriodStatus('2026-10', 'open', 'Correction validée');
    expect(reopened.ok).toBe(true);

    const retried = atriumActions.retryScfPostingFailure(pendingFailure!.id);
    expect(retried.ok).toBe(true);
    expect(retried.entry).toBeDefined();

    state = readStoreSnapshot();
    const resolvedFailure = state.scfPostingFailures.find((f) => f.id === pendingFailure!.id);
    expect(resolvedFailure?.status).toBe('resolved');
    expect(resolvedFailure?.resolvedEntryId).toBe(retried.entry!.id);
    expect(state.journalEntries.some((e) => e.id === retried.entry!.id)).toBe(true);
  });

  it('posts balanced reversal (contre-passation), blocks double reversal, and computes Trial Balance, General Ledger, Bank Reconciliation & G50 Aid', () => {
    const manualRes = atriumActions.postManualJournalEntry({
      journalCode: 'BQ',
      entryDate: '2026-11-24',
      pieceRef: 'VIR-BNA-09',
      libelle: 'Encaissement virement client',
      lines: [
        { accountCode: '512000', accountLabel: 'Banques', debitCentimes: 4500000, creditCentimes: 0 },
        { accountCode: '411000', accountLabel: 'Clients', debitCentimes: 0, creditCentimes: 4500000 },
      ],
    });
    expect(manualRes.ok).toBe(true);
    const entry = manualRes.entry!;

    // Reconcile 512000 line & verify bank reconciliation computation
    const bankLine = entry.lines.find((l) => l.accountCode === '512000')!;
    expect(atriumActions.toggleReconcileJournalLine(entry.id, bankLine.id, true, 'REL-2026-11', '2026-11-25')).toBe(true);

    let state = readStoreSnapshot();
    const recon = computeBankCashReconciliation(state.journalEntries, '512000');
    expect(recon.reconciledCount).toBe(1);
    expect(recon.reconciledBalanceCentimes).toBe(4500000);
    expect(recon.unreconciledDeltaCentimes).toBe(0);

    // Reverse entry -> balanced reversal + original marked 'reversed' + double reversal blocked
    const rev = atriumActions.reverseJournalEntry(entry.id, '2026-11-26', 'Erreur client');
    expect(rev.ok).toBe(true);
    expect(rev.reversalEntry!.totalDebitCentimes).toBe(4500000);
    expect(rev.reversalEntry!.lines.some((l) => l.accountCode === '512000' && l.creditCentimes === 4500000)).toBe(true);

    const doubleRev = atriumActions.reverseJournalEntry(entry.id, '2026-11-26', 'Second attempt');
    expect(doubleRev.ok).toBe(false);
    expect(doubleRev.errorCode).toBe('SCF_ENTRY_ALREADY_REVERSED');

    // Issue one invoice in 2026-11 to populate Trial Balance, GL, and G50 Aid
    atriumActions.createUnifiedDocument({
      docType: 'facture',
      sourceVertical: 'trading_commercial',
      partyName: 'EURL Horizon',
      docDate: '2026-11-25',
      items: [{ description: 'Service Audit', isService: true, quantity: 1, unit: 'forfait', unitPriceHt: 20000, tvaPercent: 19, discountPercent: 0 }],
      issueImmediately: true,
    });

    state = readStoreSnapshot();
    const tb = computeTrialBalance(state.journalEntries, state.scfAccounts, { periodKey: '2026-11' });
    expect(tb.isBalanced).toBe(true);
    expect(tb.totalMovementsDebitCentimes).toBe(tb.totalMovementsCreditCentimes);
    expect(tb.rows.some((r) => r.accountCode === '445700')).toBe(true);

    const gl = computeGeneralLedger(state.journalEntries, '512000', { periodKey: '2026-11' });
    expect(gl.rows.length).toBeGreaterThanOrEqual(2);
    expect(gl.endingBalanceCentimes).toBe(0);

    const g50 = computeTvaG50AidReport(state.journalEntries, '2026-11', 'en');
    expect(g50.taxableTurnoverHtCentimes).toBe(2000000);
    expect(g50.tvaCollectedCentimes).toBe(380000);
    expect(g50.disclaimer).toBe(getG50PreparationDisclaimer('en'));
    expect(g50.disclaimer).toContain('Preparation aid');
  });

  it('renders ScfAccountingWorkspace and ScfPrintReportModal with visible DGI G50 disclaimer notice', () => {
    setLanguageAction('en');
    const workspaceHtml = renderToStaticMarkup(
      <ScfAccountingWorkspace sourceVerticalFilter="trading_commercial" />
    );
    expect(workspaceHtml).toContain('scf-accounting-workspace');
    expect(workspaceHtml).toContain('scf-new-entry-btn');
    expect(workspaceHtml).toContain('scf-tab-g50_aid');
    expect(workspaceHtml).toContain('scf-tab-queue');

    const g50Report = computeTvaG50AidReport([] as ScfJournalEntry[], '2026-11', 'en');
    const printHtml = renderToStaticMarkup(
      <ScfPrintReportModal
        isOpen
        onClose={() => {}}
        kind="g50_aid"
        periodLabel="2026-11"
        g50Report={g50Report}
      />
    );
    expect(printHtml).toContain('Preparation aid');
    expect(printHtml).toContain('certified accountant before DGI filing');
  });
});
});
// --- Source: phase2UnifiedCrm.test.tsx ---
describe("phase2UnifiedCrm.test.tsx", () => {
function readStoreSnapshot() {
  let snap: ReturnType<typeof useAtriumStore> | null = null;
  const Probe: React.FC = () => {
    snap = useAtriumStore();
    return null;
  };
  renderToStaticMarkup(<Probe />);
  return snap!;
}

describe('Phase 2 Step 3 (6.4): Unified CRM & Communication', () => {
  beforeEach(() => {
    clearOfflineQueue();
    clearQuarantinedMutations();
    atriumActions.resetAllData();
    setLanguageAction('fr');
    const pinResult = loginWithPinAction('1234');
    expect(pinResult.success).toBe(true);
  });

  it('normalizes +213 phones, keeps shared family phones separate, and surfaces duplicate candidates', () => {
    const first = atriumActions.ensurePartyForEntity({
      sourceVertical: 'membership_session',
      entityType: 'member',
      entityId: 'mem_family_1',
      displayName: 'Amira Cherif',
      phone: '0661 22 33 44',
      email: 'amira.cherif@example.dz',
    });

    expect(first.party.phoneValid).toBe(true);
    expect(first.party.phoneE164).toBe('+213661223344');

    const second = atriumActions.ensurePartyForEntity({
      sourceVertical: 'education_cohort',
      entityType: 'student',
      entityId: 'stu_family_2',
      displayName: 'Yacine Cherif',
      phone: '00213661223344',
    });

    expect(second.party.id).not.toBe(first.party.id);
    expect(second.duplicates.length).toBeGreaterThanOrEqual(1);
    expect(second.duplicates[0].party.id).toBe(first.party.id);
    expect(second.duplicates[0].isSharedFamilyPhone).toBe(true);
    expect(second.duplicates[0].confidence).toBe('medium');
  });

  it('merges duplicate parties atomically across links, notes, tasks, comms, and preserves opt-out', () => {
    const src = atriumActions.ensurePartyForEntity({
      sourceVertical: 'trading_commercial',
      entityType: 'b2b_client',
      entityId: 'cli_dup_src',
      displayName: 'SARL Atlas Import',
      phone: '0550112233',
      nif: '199916010012345',
    }).party;

    const tgt = atriumActions.ensurePartyForEntity({
      sourceVertical: 'freelance_solo',
      entityType: 'freelance_client',
      entityId: 'fl_dup_tgt',
      displayName: 'Atlas Import & Distribution',
      phone: '+213550112233',
    }).party;

    atriumActions.upsertCrmParty({
      id: src.id,
      displayName: src.displayName,
      optOutAll: true,
      consentEmail: false,
    });
    atriumActions.addCrmPartyNote({
      partyId: src.id,
      noteType: 'call',
      body: 'Client confirmed NIF',
      sourceVertical: 'trading_commercial',
    });
    atriumActions.upsertCrmFollowUpTask({
      partyId: src.id,
      title: 'Verify tax card',
      channel: 'call',
      dueAt: '2026-12-05T10:00:00.000Z',
    });

    const mergeRes = atriumActions.mergeCrmParties(src.id, tgt.id, 'Duplicate company profile');
    expect(mergeRes.ok).toBe(true);

    const snap = readStoreSnapshot();
    const mergedTarget = snap.crmParties.find((p) => p.id === tgt.id)!;
    expect(mergedTarget.nif).toBe('199916010012345');
    expect(mergedTarget.optOutAll).toBe(true);
    expect(mergedTarget.consentEmail).toBe(false);
    expect(snap.crmParties.find((p) => p.id === src.id)).toBeUndefined();
    expect(snap.crmPartyLinks.filter((l) => l.partyId === tgt.id)).toHaveLength(2);
    expect(snap.crmPartyNotes.filter((n) => n.partyId === tgt.id)).toHaveLength(1);
    expect(snap.crmFollowUpTasks.filter((t) => t.partyId === tgt.id)).toHaveLength(1);
  });

  it('enforces FR/AR/EN missing-var warning, opt-out block, and failed provider retry lifecycle', () => {
    const { party } = atriumActions.ensurePartyForEntity({
      sourceVertical: 'membership_session',
      entityType: 'member',
      entityId: 'mem_comms_1',
      displayName: 'Kamel Benali',
      phone: '0770889900',
      email: 'kamel@example.dz',
    });

    const snapBefore = readStoreSnapshot();
    const payTpl = snapBefore.crmMessageTemplates.find((t) => t.code === 'PAYMENT_FOLLOWUP')!;
    expect(payTpl).toBeDefined();

    // Missing variables block send unless explicitly overridden
    const missingRes = atriumActions.sendCrmCommunication({
      partyId: party.id,
      templateId: payTpl.id,
      channel: 'whatsapp',
      language: 'ar',
      variables: { name: 'كمال', doc_number: 'FAC-1', amount: '', due_date: '2026-12-01', business_name: 'Atrium' },
      providerConfigured: true,
    });
    expect(missingRes.ok).toBe(false);
    expect(missingRes.errorCode).toBe('CRM_MISSING_TEMPLATE_VARS');
    expect(missingRes.missingVariables).toEqual(['amount']);

    // Unconfigured provider surfaces failure honestly, then retry succeeds once configured
    const failedRes = atriumActions.sendCrmCommunication({
      partyId: party.id,
      templateId: payTpl.id,
      channel: 'whatsapp',
      language: 'fr',
      variables: {
        name: 'Kamel Benali',
        doc_number: 'FAC-2026-00012',
        amount: '12 000 DZD',
        due_date: '2026-12-01',
        business_name: 'Atrium',
      },
      providerConfigured: false,
    });
    expect(failedRes.ok).toBe(false);
    expect(failedRes.log?.status).toBe('failed');
    expect(failedRes.log?.errorCode).toBe('PROVIDER_NOT_CONFIGURED');

    const retried = atriumActions.retryCrmCommunication(failedRes.log!.id, {
      providerConfigured: true,
    });
    expect(retried?.status).toBe('sent');
    expect(retried?.attempts).toBe(2);

    // Opt-out blocks subsequent sends
    atriumActions.upsertCrmParty({
      id: party.id,
      displayName: party.displayName,
      optOutAll: true,
    });
    const blockedRes = atriumActions.sendCrmCommunication({
      partyId: party.id,
      templateId: payTpl.id,
      channel: 'whatsapp',
      language: 'en',
      variables: {
        name: 'Kamel Benali',
        doc_number: 'FAC-2026-00012',
        amount: '12 000 DZD',
        due_date: '2026-12-01',
        business_name: 'Atrium',
      },
      providerConfigured: true,
    });
    expect(blockedRes.ok).toBe(false);
    expect(blockedRes.log?.status).toBe('blocked_opt_out');
    expect(blockedRes.errorCode).toBe('CRM_OPT_OUT_ALL');
  });

  it('renders Customer360Panel and CrmPartyMergeModal with normalized phone and Customer 360 KPIs', () => {
    const snap = readStoreSnapshot();
    const member = snap.members[0];
    expect(member).toBeDefined();

    const p1 = atriumActions.ensurePartyForEntity({
      sourceVertical: 'membership_session',
      entityType: 'member',
      entityId: member.id,
      displayName: member.fullName,
      phone: member.phoneNumber || '0661001122',
    }).party;

    const p2 = atriumActions.ensurePartyForEntity({
      sourceVertical: 'trading_commercial',
      entityType: 'b2b_client',
      entityId: 'cli_merge_preview',
      displayName: 'Duplicate Member Profile',
      phone: member.phoneNumber || '0661001122',
    }).party;

    const html = renderToStaticMarkup(
      <Customer360Panel
        sourceVertical="membership_session"
        entityType="member"
        entityId={member.id}
        displayName={member.fullName}
        phone={member.phoneNumber || '0661001122'}
      />
    );
    expect(html).toContain('customer-360-panel');
    expect(html).toContain('crm-duplicate-banner');

    const mergeHtml = renderToStaticMarkup(
      <CrmPartyMergeModal isOpen sourceParty={p2} targetParty={p1} onClose={() => {}} />
    );
    expect(mergeHtml).toContain('crm-merge-modal');
    expect(mergeHtml).toContain('Duplicate Member Profile');
  });
});
});
