import test, { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { allocatePaymentAcrossDocuments, applyChequeStatusTransition, buildCreditNoteDraftFromInvoice, buildUnifiedFiscalHeader, calculateUnifiedDocumentTotals, canEditUnifiedDocument, convertCommercialDocToUnified, formatDraftDocNumber, formatServerFiscalNumber, isDateInClosedPeriod } from './invoicingEngine';
import { sortQueueForReplay } from '../lib/supabase/offlineQueue';
import type { OfflineMutationItem } from '../lib/supabase/offlineQueue';
import type { CommercialDocument, UnifiedDocument, UnifiedPayment, PurchaseDocument, ScfAccountingPeriod, ScfJournalEntry, StaffPayrollRunRecord, StockMovementVoucher, CrmParty, ReminderDeliveryLog, ReminderRule, Product, WmsConsignmentEntry, WmsReorderRule, WmsSerialNumber, WmsStockLot, WmsUnitConversion } from '../types/index';
import { buildPostingForInstrumentTransition, buildPostingForPayrollRun, buildPostingForPurchaseReceipt, buildPostingForStockVoucher, buildPostingForUnifiedDocument, buildPostingForUnifiedPayment, buildReversalDraft, buildScfCsvContent, computeBankCashReconciliation, computeGeneralLedger, computeTrialBalance, computeTvaG50AidReport, getDefaultScfChartOfAccounts, isScfPeriodClosed, validateScfJournalLines } from './scfAccountingEngine';
import { buildParty360Summary, detectPartyDuplicates, evaluateCommunicationDispatch, getDefaultCrmMessageTemplates, normalizeAlgerianPhoneForCrm, planPartyMerge, renderCrmTemplate } from './crmPartyEngine';
import { REMINDER_EVENT_CATALOG, buildReminderIdempotencyKey, computeNextAllowedSendIso, getDefaultReminderQuietHours, getDefaultReminderRules, isWithinQuietHours, planReminderDispatches, scanStateForReminderCandidates } from './reminderEngine';
import { allocateLandedCosts, buildDeterministicBarcodeBars, computeCycleCountVarianceLine, computeReorderSuggestions, convertQuantityUnit, evaluateFefoConsumption, summarizeConsignmentBalances, validateSerialAssignment } from './wmsEngine';
import { zipSync, strToU8 } from 'fflate';

// --- Source: invoicingEngine.test.ts ---
describe("invoicingEngine.test.ts", () => {
describe('Phase 2 (6.1 + 6.2): Unified Invoicing & Payments Engine', () => {
  it('computes multi-rate TVA, general discount, cash timbre, retenue de garantie, and FX equivalent in integer centimes', () => {
    const calc = calculateUnifiedDocumentTotals({
      items: [
        { id: 'l1', description: 'Matériel informatique', quantity: 2, unitPriceHt: 10000, tvaPercent: 19, discountPercent: 0 },
        { id: 'l2', description: 'Formation logiciel', quantity: 1, unitPriceHt: 10000, tvaPercent: 9, discountPercent: 10 },
      ],
      generalDiscountPercent: 10,
      guaranteeRetentionPercent: 5,
      paymentMethod: 'cash',
      timbreBasis: 'commercial_cash',
      currency: 'EUR',
      fxRate: 145,
    });

    // l1 raw = 20000, l2 raw = 9000 -> totalHtRaw = 29000 DZD = 2900000 centimes
    assert.equal(calc.totalHtRawCentimes, 2900000);
    // 10% general discount -> 26100 DZD = 2610000 centimes
    assert.equal(calc.totalHtFinalCentimes, 2610000);
    assert.equal(calc.tvaBreakdown.length, 2);
    assert.equal(calc.timbreFiscalCentimes > 0, true);
    assert.equal(calc.guaranteeRetentionCentimes > 0, true);
    assert.equal(calc.netToPayCentimes < calc.totalTtcCentimes, true);
    assert.equal(calc.netToPayDzdEquivalentCentimes, calc.netToPayCentimes * 145);
    assert.ok(calc.totalsInWordsFr.length > 5);
    assert.ok(calc.totalsInWordsAr.length > 3);
  });

  it('builds fiscal header snapshot from live tenant/branch profile without demo NIF/RC/RIB placeholders', () => {
    const hdr = buildUnifiedFiscalHeader(
      { id: 'biz_1', name: 'SARL Atlas Services', phone: '+213 550 11 22 33' },
      { id: 'br_1', address: '12 Rue Didouche, Alger' } as any,
      null
    );
    assert.equal(hdr.companyName, 'SARL Atlas Services');
    assert.equal(hdr.nif, undefined);
    assert.equal(hdr.rc, undefined);
    assert.equal(hdr.ribCcp, undefined);
    assert.equal(hdr.address, '12 Rue Didouche, Alger');
  });

  it('enforces deferred numbering: drafts cannot bypass issued requirement for credit notes and edit lock blocks non-drafts', () => {
    const header = buildUnifiedFiscalHeader({ name: 'Atlas Corp' }, null, null);
    const calc = calculateUnifiedDocumentTotals({
      items: [{ id: 'l1', description: 'Lot A', quantity: 4, unitPriceHt: 2500, tvaPercent: 19 }],
      paymentMethod: 'bank_transfer',
    });

    const draft: UnifiedDocument = {
      id: 'udoc_1',
      accountId: 'acc_test',
      businessId: 'biz_1',
      branchId: 'br_1',
      sourceVertical: 'trading_commercial',
      docType: 'facture',
      draftNumber: formatDraftDocNumber('facture', 'udoc_1'),
      docNumber: null,
      fiscalYear: 2026,
      status: 'Draft',
      partyName: 'Client Alpha',
      docDate: '2026-11-26',
      paymentMethod: 'bank_transfer',
      paymentTerms: 'Comptant',
      currency: 'DZD',
      fxRate: 1,
      fxRateDate: '2026-11-26',
      timbreBasis: 'exempt',
      items: calc.items,
      tvaBreakdown: calc.tvaBreakdown,
      totalHtRawCentimes: calc.totalHtRawCentimes,
      generalDiscountPercent: 0,
      totalHtFinalCentimes: calc.totalHtFinalCentimes,
      totalTvaCentimes: calc.totalTvaCentimes,
      timbreFiscalCentimes: 0,
      totalTtcCentimes: calc.totalTtcCentimes,
      guaranteeRetentionPercent: 0,
      guaranteeRetentionCentimes: 0,
      netToPayCentimes: calc.netToPayCentimes,
      paidCentimes: 0,
      balanceDueCentimes: calc.netToPayCentimes,
      fiscalHeaderSnapshot: header,
      totalsInWordsFr: calc.totalsInWordsFr,
      totalsInWordsAr: calc.totalsInWordsAr,
      includeStampSignature: true,
      printedCount: 0,
      createdAt: '2026-11-26T10:00:00Z',
      updatedAt: '2026-11-26T10:00:00Z',
    };

    assert.equal(canEditUnifiedDocument(draft), true);
    assert.throws(() => buildCreditNoteDraftFromInvoice(draft, 'Return'), /CREDIT_NOTE_REQUIRES_ISSUED_DOCUMENT/);

    const issued: UnifiedDocument = {
      ...draft,
      status: 'Issued',
      docNumber: formatServerFiscalNumber('facture', 2026, 7),
    };
    assert.equal(issued.docNumber, 'FAC-2026-00007');
    assert.equal(canEditUnifiedDocument(issued), false);

    const creditDraft = buildCreditNoteDraftFromInvoice(issued, 'Retour partiel', [
      { lineId: calc.items[0].id, quantity: 2 },
    ]);
    assert.equal(creditDraft.docType, 'avoir');
    assert.equal(creditDraft.docNumber, null);
    assert.equal(creditDraft.status, 'Draft');
    assert.equal(creditDraft.linkedDocId, issued.id);
    assert.equal(creditDraft.totalHtFinalCentimes, 500000); // 2 * 2500 DZD = 5000 DZD
  });

  it('allocates partial payments across open invoices and handles cheque/traite clearance + bounce rollback', () => {
    const plan = allocatePaymentAcrossDocuments(1500000, [
      { documentId: 'doc_1', documentNumber: 'FAC-2026-00001', openBalanceCentimes: 1000000 },
      { documentId: 'doc_2', documentNumber: 'FAC-2026-00002', openBalanceCentimes: 800000 },
    ]);
    assert.equal(plan.totalAllocatedCentimes, 1500000);
    assert.equal(plan.unallocatedCreditCentimes, 0);
    assert.deepEqual(plan.allocations, [
      { documentId: 'doc_1', documentNumber: 'FAC-2026-00001', allocatedCentimes: 1000000 },
      { documentId: 'doc_2', documentNumber: 'FAC-2026-00002', allocatedCentimes: 500000 },
    ]);

    const doc1: UnifiedDocument = {
      id: 'doc_1',
      accountId: 'acc_test',
      businessId: 'b1',
      branchId: 'br1',
      sourceVertical: 'trading_commercial',
      docType: 'facture',
      draftNumber: 'DRAFT-FAC-1',
      docNumber: 'FAC-2026-00001',
      fiscalYear: 2026,
      status: 'Paid',
      partyName: 'Client A',
      docDate: '2026-11-26',
      paymentMethod: 'cheque',
      paymentTerms: 'Comptant',
      currency: 'DZD',
      fxRate: 1,
      fxRateDate: '2026-11-26',
      timbreBasis: 'exempt',
      items: [],
      tvaBreakdown: [],
      totalHtRawCentimes: 1000000,
      generalDiscountPercent: 0,
      totalHtFinalCentimes: 1000000,
      totalTvaCentimes: 0,
      timbreFiscalCentimes: 0,
      totalTtcCentimes: 1000000,
      guaranteeRetentionPercent: 0,
      guaranteeRetentionCentimes: 0,
      netToPayCentimes: 1000000,
      paidCentimes: 1000000,
      balanceDueCentimes: 0,
      fiscalHeaderSnapshot: { companyName: 'Atlas' },
      totalsInWordsFr: 'Dix mille dinars',
      totalsInWordsAr: 'عشرة آلاف دينار',
      includeStampSignature: true,
      printedCount: 0,
      createdAt: '2026-11-26T10:00:00Z',
      updatedAt: '2026-11-26T10:00:00Z',
    };

    const payment: UnifiedPayment = {
      id: 'pay_1',
      accountId: 'acc_test',
      businessId: 'b1',
      branchId: 'br1',
      sourceVertical: 'trading_commercial',
      paymentNumber: 'REG-2026-00001',
      partyName: 'Client A',
      method: 'cheque',
      direction: 'inflow',
      amountCentimes: 1000000,
      unallocatedCreditCentimes: 0,
      currency: 'DZD',
      fxRate: 1,
      paymentDate: '2026-11-26',
      status: 'pending_clearance',
      instrumentNumber: 'CHQ-998877',
      instrumentBank: 'BEA',
      instrumentStatus: 'received',
      allocations: [
        {
          id: 'alloc_1',
          paymentId: 'pay_1',
          documentId: 'doc_1',
          documentNumber: 'FAC-2026-00001',
          allocatedCentimes: 1000000,
          createdAt: '2026-11-26T10:00:00Z',
        },
      ],
      createdAt: '2026-11-26T10:00:00Z',
      updatedAt: '2026-11-26T10:00:00Z',
    };

    const deposited = applyChequeStatusTransition(payment, [doc1], 'deposited');
    assert.equal(deposited.updatedPayment.instrumentStatus, 'deposited');

    const bounced = applyChequeStatusTransition(deposited.updatedPayment, deposited.updatedDocuments, 'bounced', 'Provision insuffisante');
    assert.equal(bounced.updatedPayment.status, 'bounced');
    assert.equal(bounced.reopenedCount, 1);
    assert.equal(bounced.updatedDocuments[0].paidCentimes, 0);
    assert.equal(bounced.updatedDocuments[0].balanceDueCentimes, 1000000);
    assert.equal(bounced.updatedDocuments[0].status, 'Issued');
    assert.throws(() => applyChequeStatusTransition(bounced.updatedPayment, bounced.updatedDocuments, 'cleared'), /BOUNCED_INSTRUMENT_FINAL/);
  });

  it('orders Phase 2 offline queue items before dependent RPCs and detects closed accounting periods', () => {
    assert.equal(isDateInClosedPeriod('2026-10-15', ['2026-10']), true);
    assert.equal(isDateInClosedPeriod('2026-11-26', ['2026-10']), false);

    const legacyDoc: CommercialDocument = {
      id: 'cdoc_1',
      tenantId: 'acc_test',
      facilityId: 'br1',
      type: 'facture',
      docNumber: 'FAC-2026-00099',
      date: '2026-11-26',
      clientId: 'cl_1',
      clientName: 'BTP Nord',
      depotId: 'dep_1',
      items: [{ id: 'i1', description: 'Ciment', isService: false, quantity: 10, unit: 'sac', unitPriceHt: 700, tvaPercent: 19, totalHt: 7000, totalTtc: 8330 }],
      totalHtRaw: 7000,
      generalDiscountPercent: 0,
      totalHtFinal: 7000,
      totalTva: 1330,
      timbreFiscal: 0,
      totalTtc: 8330,
      guaranteeRetentionPercent: 0,
      guaranteeRetentionAmount: 0,
      netToPay: 8330,
      paymentMethod: 'Virement',
      paymentTerms: 'Comptant',
      currency: 'DZD',
      status: 'Validated',
      includeStampSignature: true,
      createdAt: '2026-11-26T09:00:00Z',
      updatedAt: '2026-11-26T09:00:00Z',
    };
    const converted = convertCommercialDocToUnified(legacyDoc, { companyName: 'Atlas' });
    assert.equal(converted.totalHtFinalCentimes, 700000);
    assert.equal(converted.status, 'Issued');

    const rpcIssue: OfflineMutationItem = {
      id: 'm_rpc',
      kind: 'rpc',
      table: 'unified_documents',
      fn: 'issue_unified_document',
      args: { p_doc_id: 'udoc_1' },
      enqueuedAt: '2026-11-26T08:00:00Z',
      attempts: 0,
    };
    const rpcPay: OfflineMutationItem = {
      id: 'm_pay_rpc',
      kind: 'rpc',
      table: 'unified_payments',
      fn: 'record_unified_payment_with_allocations',
      args: { p_payment: { id: 'pay_1' } },
      enqueuedAt: '2026-11-26T08:00:00Z',
      attempts: 0,
    };
    const payMutation: OfflineMutationItem = {
      id: 'm_pay',
      kind: 'upsert',
      table: 'unified_payments',
      payload: { id: 'pay_1' },
      enqueuedAt: '2026-11-26T08:00:01Z',
      attempts: 0,
    };
    const docMutation: OfflineMutationItem = {
      id: 'm_doc',
      kind: 'upsert',
      table: 'unified_documents',
      payload: { id: 'udoc_1' },
      enqueuedAt: '2026-11-26T08:00:02Z',
      attempts: 0,
    };
    const sorted = sortQueueForReplay([rpcPay, rpcIssue, payMutation, docMutation]);
    assert.deepEqual(
      sorted.map((x) => x.id),
      ['m_doc', 'm_rpc', 'm_pay', 'm_pay_rpc']
    );
  });
});
});
// --- Source: scfAccountingEngine.test.ts ---
describe("scfAccountingEngine.test.ts", () => {
test('SCF Engine: validates strict double-entry balance and rejects unbalanced or single-sided postings', () => {
  const emptyCheck = validateScfJournalLines([]);
  assert.equal(emptyCheck.isValid, false);
  assert.equal(emptyCheck.errorCode, 'SCF_ENTRY_EMPTY');

  const unbalanced = validateScfJournalLines([
    { accountCode: '411000', debitCentimes: 119000, creditCentimes: 0 },
    { accountCode: '700000', debitCentimes: 0, creditCentimes: 100000 },
  ]);
  assert.equal(unbalanced.isValid, false);
  assert.equal(unbalanced.errorCode, 'SCF_ENTRY_UNBALANCED');
  assert.equal(unbalanced.deltaCentimes, 19000);

  const balanced = validateScfJournalLines([
    { accountCode: '411000', debitCentimes: 119000, creditCentimes: 0 },
    { accountCode: '700000', debitCentimes: 0, creditCentimes: 100000 },
    { accountCode: '445700', debitCentimes: 0, creditCentimes: 19000 },
  ]);
  assert.equal(balanced.isValid, true);
  assert.equal(balanced.totalDebitCentimes, 119000);
});

test('SCF Engine: posts multi-currency EUR unified invoice with FX rounding difference balanced onto 656/756', () => {
  const eurDoc: UnifiedDocument = {
    id: 'doc_eur_1',
    accountId: 'acc_test',
    businessId: 'biz_test',
    branchId: 'br_test',
    sourceVertical: 'freelance_agency',
    docType: 'facture',
    draftNumber: 'BR-FAC-001',
    docNumber: 'FAC-2026-00012',
    fiscalYear: 2026,
    status: 'Issued',
    partyId: 'cli_1',
    partyName: 'Euro Client SAS',
    docDate: '2026-11-18',
    paymentMethod: 'bank_transfer',
    paymentTerms: '30j',
    currency: 'EUR',
    fxRate: 145.33,
    fxRateDate: '2026-11-18',
    timbreBasis: 'exempt',
    items: [
      {
        id: 'l1',
        description: 'Mission Design',
        isService: true,
        quantity: 1,
        unit: 'forfait',
        unitPriceHt: 100.01,
        tvaPercent: 19,
        totalHtCentimes: 10001,
        totalTvaCentimes: 1900,
        totalTtcCentimes: 11901,
      },
    ],
    tvaBreakdown: [{ ratePercent: 19, baseHtCentimes: 10001, tvaCentimes: 1900 }],
    totalHtRawCentimes: 10001,
    generalDiscountPercent: 0,
    totalHtFinalCentimes: 10001,
    totalTvaCentimes: 1900,
    timbreFiscalCentimes: 0,
    totalTtcCentimes: 11901,
    guaranteeRetentionPercent: 0,
    guaranteeRetentionCentimes: 0,
    netToPayCentimes: 11901,
    paidCentimes: 0,
    balanceDueCentimes: 11901,
    fiscalHeaderSnapshot: { companyName: 'Test Agency' },
    totalsInWordsFr: '',
    totalsInWordsAr: '',
    includeStampSignature: true,
    printedCount: 0,
    createdAt: '2026-11-18T10:00:00Z',
    updatedAt: '2026-11-18T10:00:00Z',
  };

  const draft = buildPostingForUnifiedDocument(eurDoc);
  assert.ok(draft);
  assert.equal(draft.journalCode, 'VE');
  assert.equal(draft.currency, 'EUR');
  const check = validateScfJournalLines(draft.lines);
  assert.equal(check.isValid, true);
  // Service revenue goes to 706000
  assert.ok(draft.lines.some((l) => l.accountCode === '706000'));
});

test('SCF Engine: handles payments, cheque clearance, bounce reversal, purchase receipt, payroll, and stock voucher rules', () => {
  const payment: UnifiedPayment = {
    id: 'pay_1',
    accountId: 'acc_test',
    businessId: 'biz_test',
    branchId: 'br_test',
    sourceVertical: 'trading_commercial',
    partyId: 'cli_1',
    partyName: 'SARL Atlas',
    paymentNumber: 'REG-2026-00001',
    method: 'cheque',
    direction: 'inflow',
    amountCentimes: 11900000,
    unallocatedCreditCentimes: 0,
    currency: 'DZD',
    fxRate: 1,
    paymentDate: '2026-11-20',
    status: 'pending_clearance',
    instrumentStatus: 'received',
    instrumentNumber: 'CHQ-900',
    allocations: [],
    createdAt: '2026-11-20T10:00:00Z',
    updatedAt: '2026-11-20T10:00:00Z',
  };

  const payDraft = buildPostingForUnifiedPayment(payment);
  assert.equal(validateScfJournalLines(payDraft.lines).isValid, true);
  assert.equal(payDraft.lines[0].accountCode, '511300');

  const clearDraft = buildPostingForInstrumentTransition(payment, 'cleared');
  assert.equal(validateScfJournalLines(clearDraft.lines).isValid, true);
  assert.equal(clearDraft.lines[0].accountCode, '512000');
  assert.equal(clearDraft.lines[1].accountCode, '511300');

  const bounceDraft = buildPostingForInstrumentTransition(payment, 'bounced', 'Impayé');
  assert.equal(validateScfJournalLines(bounceDraft.lines).isValid, true);
  assert.equal(bounceDraft.lines[0].accountCode, '411000');

  const payrollRun: StaffPayrollRunRecord = {
    id: 'prun_1',
    accountId: 'acc_test',
    businessId: 'biz_test',
    branchId: 'br_test',
    title: 'Paie Novembre 2026',
    periodYear: 2026,
    periodMonth: 11,
    runType: 'regular',
    adjustmentSeq: 0,
    slipsCount: 3,
    totalGrossCotisable: 300000,
    totalCnasSalarial: 27000,
    totalCnasPatronal: 78000,
    totalIrg: 30000,
    totalNet: 230000, // implies 13,000 DA salary advances deducted
    status: 'approved',
    createdAt: '2026-11-28T10:00:00Z',
  };
  const payrollDraft = buildPostingForPayrollRun(payrollRun);
  assert.equal(payrollDraft.journalCode, 'PA');
  assert.equal(validateScfJournalLines(payrollDraft.lines).isValid, true);
  assert.ok(payrollDraft.lines.some((l) => l.accountCode === '425000' && l.creditCentimes === 1300000));

  const payrollDraftWithAllowances = buildPostingForPayrollRun(
    {
      ...payrollRun,
      id: 'run_allowances',
      totalGrossCotisable: 100000,
      totalCnasSalarial: 9000,
      totalCnasPatronal: 26000,
      totalIrg: 12000,
      totalNet: 91200, // 100000 - 9000 - 12000 + 17200 (Panier+Transport) - 5000 (avance)
    },
    {
      slips: [
        {
          id: 'slip_1',
          payrollRunId: 'run_allowances',
          staffId: 'stf_1',
          matricule: 'MAT-001',
          staffFullName: 'Karim Test',
          role: 'coach',
          periodMonth: 11,
          periodYear: 2026,
          periodLabel: 'Novembre 2026',
          baseSalary: 100000,
          actualBaseSalary: 100000,
          workedDays: 22,
          standardDays: 22,
          coachingCommission: 0,
          primesCotisables: [],
          salaireBrutCotisable: 100000,
          cnasSalarial: 9000,
          cnasPatronal: 26000,
          salaireBrutImposable: 91000,
          irgTax: 12000,
          primesNonImposables: [
            { label: 'Indemnité de Panier', amount: 13200 },
            { label: 'Indemnité de Transport', amount: 4000 },
          ],
          acomptesDeduits: 5000,
          advanceCarryover: 0,
          autresRetenues: 0,
          netAPayer: 91200,
          paymentMethod: 'cash',
          isPaid: false,
          receiptNumber: 'FP-001',
        },
      ],
    }
  );
  assert.equal(validateScfJournalLines(payrollDraftWithAllowances.lines).isValid, true);
  assert.ok(
    payrollDraftWithAllowances.lines.some((l) => l.accountCode === '631000' && l.debitCentimes === 11720000)
  );
  assert.ok(
    payrollDraftWithAllowances.lines.some((l) => l.accountCode === '425000' && l.creditCentimes === 500000)
  );

  const purchase: PurchaseDocument = {
    id: 'po_1',
    tenantId: 'acc_test',
    facilityId: 'br_test',
    docNumber: 'BR-2026-0001',
    type: 'br',
    supplierId: 'sup_1',
    supplierName: 'Fournisseur Magreb',
    depotId: 'dep_1',
    orderDate: '2026-11-21',
    actualDeliveryDate: '2026-11-21',
    items: [],
    totalHt: 50000,
    totalTva: 9500,
    totalTtc: 59500,
    currency: 'DZD',
    status: 'Received',
    createdAt: '2026-11-21T10:00:00Z',
    updatedAt: '2026-11-21T10:00:00Z',
  };
  const poDraft = buildPostingForPurchaseReceipt(purchase);
  assert.equal(validateScfJournalLines(poDraft.lines).isValid, true);

  const voucher: StockMovementVoucher = {
    id: 'sv_1',
    tenantId: 'acc_test',
    facilityId: 'br_test',
    voucherNumber: 'BS-2026-0001',
    type: 'sortie',
    date: '2026-11-22',
    depotSourceId: 'dep_1',
    depotSourceName: 'Dépôt Principal',
    reason: 'sortie_client',
    operatorName: 'Magasinier',
    items: [],
    totalValuationDzd: 42000,
    createdAt: '2026-11-22T10:00:00Z',
  };
  const svDraft = buildPostingForStockVoucher(voucher);
  assert.ok(svDraft);
  assert.equal(validateScfJournalLines(svDraft.lines).isValid, true);
});

test('SCF Engine: reversal, closed period blocking, Trial Balance, General Ledger, Bank Reconciliation, and TVA/G50 Aid', () => {
  const accounts = getDefaultScfChartOfAccounts('acc_test', 'biz_test');
  const closedPeriods: ScfAccountingPeriod[] = [
    {
      id: 'per_oct',
      accountId: 'acc_test',
      businessId: 'biz_test',
      periodKey: '2026-10',
      fiscalYear: 2026,
      periodMonth: 10,
      status: 'closed',
    },
  ];
  assert.equal(isScfPeriodClosed('2026-10-15', closedPeriods), true);
  assert.equal(isScfPeriodClosed('2026-11-15', closedPeriods), false);

  const saleEntry: ScfJournalEntry = {
    id: 'je_1',
    accountId: 'acc_test',
    businessId: 'biz_test',
    branchId: 'br_test',
    entryNumber: 'EC-2026-00001',
    journalCode: 'VE',
    entryDate: '2026-11-10',
    periodKey: '2026-11',
    fiscalYear: 2026,
    pieceRef: 'FAC-2026-00001',
    libelle: 'Vente B2B',
    sourceVertical: 'trading_commercial',
    sourceEventType: 'sale_invoice',
    currency: 'DZD',
    fxRate: 1,
    totalDebitCentimes: 11900000,
    totalCreditCentimes: 11900000,
    lines: [
      { id: 'jl1', lineNo: 1, accountCode: '411000', accountLabel: 'Clients', debitCentimes: 11900000, creditCentimes: 0, originalCurrency: 'DZD', originalAmountCentimes: 11900000, fxRate: 1, reconciled: false },
      { id: 'jl2', lineNo: 2, accountCode: '700000', accountLabel: 'Ventes de marchandises', debitCentimes: 0, creditCentimes: 10000000, originalCurrency: 'DZD', originalAmountCentimes: 10000000, fxRate: 1, reconciled: false },
      { id: 'jl3', lineNo: 3, accountCode: '445700', accountLabel: 'TVA collectée', debitCentimes: 0, creditCentimes: 1900000, originalCurrency: 'DZD', originalAmountCentimes: 1900000, fxRate: 1, reconciled: false },
    ],
    status: 'posted',
    postedAt: '2026-11-10T10:00:00Z',
    createdAt: '2026-11-10T10:00:00Z',
    updatedAt: '2026-11-10T10:00:00Z',
  };

  const bankEntry: ScfJournalEntry = {
    id: 'je_2',
    accountId: 'acc_test',
    businessId: 'biz_test',
    branchId: 'br_test',
    entryNumber: 'EC-2026-00002',
    journalCode: 'BQ',
    entryDate: '2026-11-12',
    periodKey: '2026-11',
    fiscalYear: 2026,
    pieceRef: 'REG-2026-00001',
    libelle: 'Encaissement virement',
    sourceVertical: 'trading_commercial',
    sourceEventType: 'payment',
    currency: 'DZD',
    fxRate: 1,
    totalDebitCentimes: 11900000,
    totalCreditCentimes: 11900000,
    lines: [
      { id: 'jl4', lineNo: 1, accountCode: '512000', accountLabel: 'Banques', debitCentimes: 11900000, creditCentimes: 0, originalCurrency: 'DZD', originalAmountCentimes: 11900000, fxRate: 1, reconciled: true, reconciliationRef: 'REL-BNA-11' },
      { id: 'jl5', lineNo: 2, accountCode: '411000', accountLabel: 'Clients', debitCentimes: 0, creditCentimes: 11900000, originalCurrency: 'DZD', originalAmountCentimes: 11900000, fxRate: 1, reconciled: false },
    ],
    status: 'posted',
    postedAt: '2026-11-12T10:00:00Z',
    createdAt: '2026-11-12T10:00:00Z',
    updatedAt: '2026-11-12T10:00:00Z',
  };

  const purchaseEntry: ScfJournalEntry = {
    id: 'je_3',
    accountId: 'acc_test',
    businessId: 'biz_test',
    branchId: 'br_test',
    entryNumber: 'EC-2026-00003',
    journalCode: 'AC',
    entryDate: '2026-11-14',
    periodKey: '2026-11',
    fiscalYear: 2026,
    pieceRef: 'ACH-2026-001',
    libelle: 'Achat stock TVA déductible',
    sourceVertical: 'trading_commercial',
    sourceEventType: 'purchase_receipt',
    currency: 'DZD',
    fxRate: 1,
    totalDebitCentimes: 5950000,
    totalCreditCentimes: 5950000,
    lines: [
      { id: 'jl6', lineNo: 1, accountCode: '600000', accountLabel: 'Achats', debitCentimes: 5000000, creditCentimes: 0, originalCurrency: 'DZD', originalAmountCentimes: 5000000, fxRate: 1, reconciled: false },
      { id: 'jl7', lineNo: 2, accountCode: '445600', accountLabel: 'TVA déductible', debitCentimes: 950000, creditCentimes: 0, originalCurrency: 'DZD', originalAmountCentimes: 950000, fxRate: 1, reconciled: false },
      { id: 'jl8', lineNo: 3, accountCode: '401000', accountLabel: 'Fournisseurs', debitCentimes: 0, creditCentimes: 5950000, originalCurrency: 'DZD', originalAmountCentimes: 5950000, fxRate: 1, reconciled: false },
    ],
    status: 'posted',
    postedAt: '2026-11-14T10:00:00Z',
    createdAt: '2026-11-14T10:00:00Z',
    updatedAt: '2026-11-14T10:00:00Z',
  };

  const entries = [saleEntry, bankEntry, purchaseEntry];

  const tb = computeTrialBalance(entries, accounts, { periodKey: '2026-11' });
  assert.equal(tb.isBalanced, true);
  assert.equal(tb.totalMovementsDebitCentimes, 29750000);
  const clientRow = tb.rows.find((r) => r.accountCode === '411000');
  assert.equal(clientRow?.closingDebitBalanceCentimes, 0);

  const gl = computeGeneralLedger(entries, '411000', { periodKey: '2026-11' });
  assert.equal(gl.rows.length, 2);
  assert.equal(gl.endingBalanceCentimes, 0);

  const recon = computeBankCashReconciliation(entries, '512000', { periodKey: '2026-11' });
  assert.equal(recon.reconciledCount, 1);
  assert.equal(recon.unreconciledDeltaCentimes, 0);

  const g50 = computeTvaG50AidReport(entries, '2026-11', 'en');
  assert.match(g50.disclaimer, /Preparation aid/i);
  assert.equal(g50.tvaCollectedCentimes, 1900000);
  assert.equal(g50.tvaDeductibleCentimes, 950000);
  assert.equal(g50.netTvaPayableCentimes, 950000);

  const rev = buildReversalDraft(saleEntry, '2026-11-15', 'Erreur facturation');
  assert.equal(validateScfJournalLines(rev.lines).isValid, true);
  assert.equal(rev.lines[0].creditCentimes, 11900000);

  const csv = buildScfCsvContent(['Code', 'FormulaAttempt'], [['411000', '=1+1']], g50.disclaimer);
  assert.ok(csv.includes('Preparation aid'));
  assert.ok(csv.includes("'=1+1"));
});
});
// --- Source: crmPartyEngine.test.ts ---
describe("crmPartyEngine.test.ts", () => {
const baseParty = (overrides: Partial<CrmParty> = {}): CrmParty => ({
  id: 'party_1',
  accountId: 'acc_test',
  businessId: 'biz_test',
  branchId: 'br_test',
  partyKind: 'person',
  displayName: 'Amira Cherif',
  phoneRaw: '+213 661 22 33 44',
  phoneE164: '+213661223344',
  phoneLocal: '0661223344',
  phoneValid: true,
  email: 'amira@example.dz',
  preferredLanguage: 'fr',
  consentWhatsapp: true,
  consentEmail: true,
  optOutAll: false,
  createdAt: '2026-11-01T10:00:00Z',
  updatedAt: '2026-11-01T10:00:00Z',
  ...overrides,
});

test('CRM Engine: normalizes local, 00213, 213, and +213 Algerian phone numbers via validateAlgerianPhone', () => {
  const fromLocal = normalizeAlgerianPhoneForCrm('0661 22-33.44');
  assert.equal(fromLocal.valid, true);
  assert.equal(fromLocal.operator, 'Mobilis');
  assert.equal(fromLocal.e164, '+213661223344');
  assert.equal(fromLocal.local10, '0661223344');

  const from00213 = normalizeAlgerianPhoneForCrm('00213770112233');
  assert.equal(from00213.valid, true);
  assert.equal(from00213.operator, 'Djezzy');
  assert.equal(from00213.e164, '+213770112233');

  const invalid = normalizeAlgerianPhoneForCrm('12345');
  assert.equal(invalid.valid, false);
  assert.equal(invalid.e164, null);
});

test('CRM Engine: detects NIF/email/phone duplicates and flags shared family phones without false hard blocks', () => {
  const p1 = baseParty({ id: 'p1', displayName: 'Amira Cherif', phoneE164: '+213661223344', nif: '199916010012345' });
  const p2 = baseParty({
    id: 'p2',
    displayName: 'Yacine Cherif',
    phoneRaw: '0661223344',
    phoneE164: '+213661223344',
    email: 'yacine@example.dz',
    nif: undefined,
    sharedPhoneGroup: true,
  });

  // Different named person sharing phone -> medium confidence shared family phone
  const familyMatches = detectPartyDuplicates(
    { businessId: 'biz_test', displayName: 'Nadia Cherif', phone: '0661223344' },
    [p1, p2]
  );
  assert.equal(familyMatches.length, 2);
  assert.equal(familyMatches[0].isSharedFamilyPhone, true);
  assert.equal(familyMatches[0].confidence, 'medium');

  // Matching NIF -> high confidence duplicate
  const nifMatches = detectPartyDuplicates(
    { businessId: 'biz_test', displayName: 'SARL Cherif', nif: '199916010012345' },
    [p1, p2]
  );
  assert.equal(nifMatches.length, 1);
  assert.equal(nifMatches[0].confidence, 'high');
  assert.deepEqual(nifMatches[0].reasons, ['nif']);
});

test('CRM Engine: plans transactional party merge preserving opt-out and coalescing missing identifiers', () => {
  const source = baseParty({
    id: 'p_src',
    displayName: 'Amira Duplicate',
    nif: '199916010099999',
    optOutAll: true,
    consentEmail: false,
    notes: 'Second file note',
  });
  const target = baseParty({
    id: 'p_tgt',
    displayName: 'Amira Cherif',
    nif: undefined,
    optOutAll: false,
    consentEmail: true,
    notes: 'Primary file note',
  });

  const plan = planPartyMerge(
    source,
    target,
    {
      links: [
        {
          id: 'lnk_1',
          accountId: 'acc_test',
          businessId: 'biz_test',
          partyId: 'p_src',
          sourceVertical: 'membership_session',
          entityType: 'member',
          entityId: 'mem_1',
          createdAt: '2026-11-01T10:00:00Z',
          updatedAt: '2026-11-01T10:00:00Z',
        },
      ],
      notes: [],
      tasks: [],
      comms: [],
    },
    'stf_1'
  );

  assert.equal(plan.linksMovedCount, 1);
  assert.equal(plan.mergedTarget.nif, '199916010099999');
  assert.equal(plan.mergedTarget.optOutAll, true);
  assert.equal(plan.mergedTarget.consentEmail, false);
  assert.equal(plan.sourceParty.mergedIntoPartyId, 'p_tgt');
  assert.ok(plan.sourceParty.deletedAt);
});

test('CRM Engine: renders FR/AR/EN templates, catches missing variables, enforces opt-out & surfaces provider failure', () => {
  const templates = getDefaultCrmMessageTemplates('acc_test', 'biz_test');
  const paymentTpl = templates.find((t) => t.code === 'PAYMENT_FOLLOWUP')!;

  const missingRender = renderCrmTemplate(paymentTpl, 'ar', {
    name: 'أميرة',
    doc_number: 'FAC-2026-00010',
    amount: '',
    due_date: '2026-12-01',
    business_name: 'أتريوم',
  });
  assert.deepEqual(missingRender.missingVariables, ['amount']);
  assert.ok(missingRender.body.includes('[amount]'));

  const okRender = renderCrmTemplate(paymentTpl, 'fr', {
    name: 'Amira',
    doc_number: 'FAC-2026-00010',
    amount: '15 000 DZD',
    due_date: '2026-12-01',
    business_name: 'Atrium',
  });
  assert.equal(okRender.missingVariables.length, 0);

  // Opt-out blocks dispatch
  const optOutRes = evaluateCommunicationDispatch({
    party: baseParty({ optOutAll: true }),
    channel: 'whatsapp',
    renderedBody: okRender.body,
    missingVariables: [],
    providerConfigured: true,
  });
  assert.equal(optOutRes.allowed, false);
  assert.equal(optOutRes.status, 'blocked_opt_out');

  // Unconfigured provider surfaces failure honestly for retry
  const unconfiguredRes = evaluateCommunicationDispatch({
    party: baseParty(),
    channel: 'email',
    renderedBody: okRender.body,
    missingVariables: [],
    providerConfigured: false,
  });
  assert.equal(unconfiguredRes.allowed, false);
  assert.equal(unconfiguredRes.status, 'failed');
  assert.equal(unconfiguredRes.errorCode, 'PROVIDER_NOT_CONFIGURED');

  // Configured provider succeeds
  const sentRes = evaluateCommunicationDispatch({
    party: baseParty(),
    channel: 'whatsapp',
    renderedBody: okRender.body,
    missingVariables: [],
    providerConfigured: true,
  });
  assert.equal(sentRes.allowed, true);
  assert.equal(sentRes.status, 'sent');
});

test('CRM Engine: builds Customer 360 summary across documents, payments, appointments, notes, tasks, and comms', () => {
  const party = baseParty({ id: 'party_360', displayName: 'Amira Cherif' });
  const summary = buildParty360Summary({
    party,
    links: [
      {
        id: 'l1',
        accountId: 'acc_test',
        businessId: 'biz_test',
        partyId: 'party_360',
        sourceVertical: 'membership_session',
        entityType: 'member',
        entityId: 'mem_1',
        createdAt: '2026-11-01T10:00:00Z',
        updatedAt: '2026-11-01T10:00:00Z',
      },
      {
        id: 'l2',
        accountId: 'acc_test',
        businessId: 'biz_test',
        partyId: 'party_360',
        sourceVertical: 'appointment_service',
        entityType: 'appointment_client',
        entityId: 'cli_1',
        createdAt: '2026-11-01T10:00:00Z',
        updatedAt: '2026-11-01T10:00:00Z',
      },
    ],
    unifiedDocuments: [
      {
        id: 'doc_1',
        accountId: 'acc_test',
        businessId: 'biz_test',
        branchId: 'br_test',
        sourceVertical: 'membership_session',
        docType: 'facture',
        draftNumber: 'BR-FAC-1',
        docNumber: 'FAC-2026-00001',
        fiscalYear: 2026,
        status: 'Issued',
        partyId: 'party_360',
        partyName: 'Amira Cherif',
        docDate: '2026-11-20',
        paymentMethod: 'cash',
        paymentTerms: 'comptant',
        currency: 'DZD',
        fxRate: 1,
        fxRateDate: '2026-11-20',
        timbreBasis: 'exempt',
        items: [],
        tvaBreakdown: [],
        totalHtRawCentimes: 1000000,
        generalDiscountPercent: 0,
        totalHtFinalCentimes: 1000000,
        totalTvaCentimes: 0,
        timbreFiscalCentimes: 0,
        totalTtcCentimes: 1000000,
        guaranteeRetentionPercent: 0,
        guaranteeRetentionCentimes: 0,
        netToPayCentimes: 1000000,
        paidCentimes: 400000,
        balanceDueCentimes: 600000,
        fiscalHeaderSnapshot: { companyName: 'Atrium' },
        totalsInWordsFr: '',
        totalsInWordsAr: '',
        includeStampSignature: true,
        printedCount: 0,
        createdAt: '2026-11-20T10:00:00Z',
        updatedAt: '2026-11-20T10:00:00Z',
      },
    ],
    unifiedPayments: [
      {
        id: 'pay_1',
        accountId: 'acc_test',
        businessId: 'biz_test',
        branchId: 'br_test',
        sourceVertical: 'membership_session',
        paymentNumber: 'REG-2026-00001',
        partyId: 'party_360',
        partyName: 'Amira Cherif',
        method: 'cash',
        direction: 'inflow',
        amountCentimes: 400000,
        currency: 'DZD',
        fxRate: 1,
        paymentDate: '2026-11-21',
        status: 'posted',
        allocations: [],
        unallocatedCreditCentimes: 0,
        createdAt: '2026-11-21T10:00:00Z',
        updatedAt: '2026-11-21T10:00:00Z',
      },
    ],
    tasks: [
      {
        id: 't1',
        accountId: 'acc_test',
        businessId: 'biz_test',
        partyId: 'party_360',
        title: 'Call for renewal',
        channel: 'call',
        dueAt: '2026-11-28T09:00:00Z',
        status: 'open',
        createdAt: '2026-11-25T10:00:00Z',
        updatedAt: '2026-11-25T10:00:00Z',
      },
    ],
    communications: [
      {
        id: 'c1',
        accountId: 'acc_test',
        businessId: 'biz_test',
        partyId: 'party_360',
        channel: 'email',
        recipientAddress: 'amira@example.dz',
        language: 'fr',
        renderedBody: 'Test',
        missingVariables: [],
        status: 'failed',
        attempts: 1,
        lastAttemptAt: '2026-11-25T11:00:00Z',
        createdAt: '2026-11-25T11:00:00Z',
        updatedAt: '2026-11-25T11:00:00Z',
      },
    ],
  });

  assert.deepEqual(summary.linkedVerticals, ['membership_session', 'appointment_service']);
  assert.equal(summary.totalBilledDzd, 10000);
  assert.equal(summary.totalPaidDzd, 4000);
  assert.equal(summary.openBalanceDzd, 6000);
  assert.equal(summary.openTasksCount, 1);
  assert.equal(summary.failedCommsCount, 1);
  assert.equal(summary.timeline.length, 4);
});
});
// --- Source: reminderEngine.test.ts ---
describe("reminderEngine.test.ts", () => {
const ACC = 'acc_rem_test';
const BIZ = 'biz_rem_test';

test('REMINDER_EVENT_CATALOG covers all 13 required domain events', () => {
  assert.equal(REMINDER_EVENT_CATALOG.length, 13);
  const keys = new Set(REMINDER_EVENT_CATALOG.map((e) => e.eventType));
  for (const required of [
    'membership_expiring',
    'invoice_overdue',
    'installment_due',
    'rent_due',
    'appointment_tomorrow',
    'low_stock',
    'expiry_date',
    'service_due',
    'dar_lockout',
    'cheque_due',
    'deadline_cpca',
    'contract_expiry',
    'vehicle_documents_expiry',
  ] as const) {
    assert.ok(keys.has(required), `Missing event type ${required}`);
  }
});

test('scanStateForReminderCandidates detects all 13 event sources accurately', () => {
  const rules = getDefaultReminderRules(ACC, BIZ);
  const nowIso = '2026-11-26T10:00:00.000Z';

  const candidates = scanStateForReminderCandidates(
    {
      businessId: BIZ,
      members: [
        {
          id: 'mem_1',
          accountId: ACC,
          businessId: BIZ,
          branchId: 'br_1',
          staffId: 'stf_1',
          tenantId: ACC,
          facilityId: BIZ,
          fullName: 'Amira Cherif',
          email: 'amira@example.com',
          phoneNumber: '0550112233',
          membershipPlanId: 'p1',
          remainingSessions: 12,
          gender: 'Female',
          status: 'Active',
          startDate: '2026-10-26',
          expirationDate: '2026-11-30',
          createdAt: nowIso,
          updatedAt: nowIso,
        },
      ],
      unifiedDocuments: [
        {
          id: 'doc_1',
          accountId: ACC,
          businessId: BIZ,
          branchId: 'br_1',
          sourceVertical: 'trading_commercial',
          docType: 'facture',
          draftNumber: 'DR-1',
          docNumber: 'FAC-2026-00010',
          fiscalYear: 2026,
          status: 'Issued',
          partyId: 'p_1',
          partyName: 'SARL Atlas',
          docDate: '2026-11-10',
          dueDate: '2026-11-20',
          paymentMethod: 'virement',
          paymentTerms: '30_jours',
          currency: 'DZD',
          fxRate: 1,
          fxRateDate: '2026-11-10',
          timbreBasis: 'exempt',
          items: [],
          tvaBreakdown: [],
          totalHtRawCentimes: 500000,
          generalDiscountPercent: 0,
          totalHtFinalCentimes: 500000,
          totalTvaCentimes: 0,
          timbreFiscalCentimes: 0,
          totalTtcCentimes: 500000,
          guaranteeRetentionPercent: 0,
          guaranteeRetentionCentimes: 0,
          netToPayCentimes: 500000,
          paidCentimes: 0,
          balanceDueCentimes: 500000,
          fiscalHeaderSnapshot: { companyName: 'Atrium' },
          totalsInWordsFr: '',
          totalsInWordsAr: '',
          includeStampSignature: true,
          printedCount: 0,
          createdAt: nowIso,
          updatedAt: nowIso,
        },
      ],
      commercialDocs: [
        {
          id: 'cdoc_1',
          accountId: ACC,
          businessId: BIZ,
          branchId: 'br_1',
          staffId: 'stf_1',
          tenantId: ACC,
          facilityId: BIZ,
          docNumber: 'FAC-B2B-1',
          type: 'facture',
          clientId: 'cli_1',
          clientName: 'Client B2B',
          depotId: 'dep_1',
          date: '2026-11-01',
          dueDate: '2026-11-28',
          status: 'Validated',
          paymentMethod: 'Virement',
          paymentTerms: '30j',
          items: [],
          totalHtRaw: 10000,
          generalDiscountPercent: 0,
          totalHtFinal: 10000,
          totalTva: 1900,
          timbreFiscal: 0,
          totalTtc: 11900,
          guaranteeRetentionPercent: 0,
          guaranteeRetentionAmount: 0,
          netToPay: 11900,
          currency: 'DZD',
          includeStampSignature: false,
          createdAt: nowIso,
          updatedAt: nowIso,
        },
      ],
      eduEnrollments: [
        {
          id: 'enr_1',
          accountId: ACC,
          businessId: BIZ,
          branchId: 'br_1',
          staffId: 'stf_1',
          tenantId: ACC,
          facilityId: BIZ,
          studentId: 'stu_1',
          studentName: 'Yasmine K',
          cohortId: 'coh_1',
          cohortName: 'Bootcamp Dev',
          enrolledAt: '2026-10-01',
          agreedTuition: 40000,
          discountAmount: 0,
          paidAmount: 20000,
          balanceDue: 20000,
          currency: 'DZD',
          paymentStatus: 'Partial',
          status: 'Active',
          installments: [
            {
              dueDate: '2026-11-28',
              amount: 10000,
              isPaid: false,
            },
          ],
        },
      ],
      leases: [
        {
          id: 'lease_1',
          accountId: ACC,
          businessId: BIZ,
          branchId: 'br_1',
          staffId: 'stf_1',
          propertyId: 'prop_1',
          propertyTitle: 'Appart Hydra F4',
          tenantName: 'Karim Mansour',
          tenantPhone: '0661223344',
          startDate: '2026-01-01',
          endDate: '2027-01-01',
          monthlyRentDzd: 85000,
          securityDepositDzd: 170000,
          status: 'Active',
        },
      ],
      appointments: [
        {
          id: 'apt_1',
          accountId: ACC,
          businessId: BIZ,
          branchId: 'br_1',
          tenantId: ACC,
          facilityId: BIZ,
          staffId: 'sty_1',
          staffName: 'Nadia',
          clientId: 'cli_apt_1',
          clientName: 'Lina Haddad',
          clientPhone: '0770123456',
          serviceId: 'srv_1',
          serviceName: 'Coupe & Brushing',
          date: '2026-11-27',
          startTime: '14:00',
          endTime: '15:00',
          durationMinutes: 60,
          price: 3500,
          status: 'Confirmed',
          createdAt: nowIso,
        },
      ],
      products: [
        {
          id: 'prod_1',
          accountId: ACC,
          businessId: BIZ,
          branchId: 'br_1',
          tenantId: ACC,
          facilityId: BIZ,
          name: 'Whey Isolate 2kg',
          description: 'Whey protein',
          category: 'Supplement',
          sku: 'WHEY-2KG',
          price: { amount: 12000, currency: 'DZD' },
          cost: { amount: 8000, currency: 'DZD' },
          stockQuantity: 2,
          reorderLevel: 5,
          isActive: true,
          isPinned: false,
          expiryDate: '2026-12-02',
        } as any,
      ],
      garageVehicles: [
        {
          id: 'veh_1',
          accountId: ACC,
          businessId: BIZ,
          branchId: 'br_1',
          staffId: 'stf_1',
          licensePlate: '00123-116-16',
          vin: 'VF1RFB',
          brand: 'Renault',
          model: 'Clio 5',
          year: 2023,
          engineType: '1.5 dCi',
          ownerName: 'Omar Ziani',
          ownerPhone: '0550998877',
          currentOdometer: 59800,
          nextServiceOdometer: 60000,
          insuranceExpiry: '2026-12-05',
          createdAt: nowIso,
        },
      ],
      dairyCows: [
        {
          id: 'cow_1',
          accountId: ACC,
          businessId: BIZ,
          branchId: 'br_1',
          staffId: 'stf_1',
          earTagNumber: 'DZ-16-0091',
          nameOrNumber: 'Bella',
          breed: 'Holstein',
          birthDate: '2022-05-01',
          reproStatus: 'Quarantaine',
          lactationNumber: 2,
          dailyAvgLiters: 22,
          isInWithholdingLockout: true,
          withholdingLockoutUntil: '2026-11-28',
          withholdingReason: 'Antibiotique',
          createdAt: nowIso,
        },
      ],
      unifiedPayments: [
        {
          id: 'pay_chq_1',
          accountId: ACC,
          businessId: BIZ,
          branchId: 'br_1',
          sourceVertical: 'trading_commercial',
          paymentNumber: 'REG-2026-0001',
          partyName: 'SARL Atlas',
          method: 'cheque',
          direction: 'inflow',
          amountCentimes: 500000,
          unallocatedCreditCentimes: 0,
          currency: 'DZD',
          fxRate: 1,
          paymentDate: '2026-11-20',
          status: 'pending_clearance',
          instrumentDueDate: '2026-11-27',
          instrumentNumber: 'CHQ-9912',
          allocations: [],
          createdAt: nowIso,
          updatedAt: nowIso,
        },
      ],
      cpcaDeadlines: [
        {
          id: 'cpca_1',
          accountId: ACC,
          businessId: BIZ,
          branchId: 'br_1',
          staffId: 'stf_1',
          matterId: 'mat_1',
          caseNumber: 'RG-2026-441',
          courtJurisdiction: 'Cour d Alger',
          chamber: 'Commerciale',
          recourseType: 'appel_commercial',
          notificationDate: '2026-11-01',
          bailiffName: 'Me Saidi',
          domicileCategory: 'local',
          statutoryBaseDays: 30,
          distanceExtensionDays: 0,
          terminalExpiryDate: '2026-11-30',
          isRolledOver: false,
          status: 'critical',
          createdAt: nowIso,
        },
      ],
      mandates: [
        {
          id: 'mnd_1',
          accountId: ACC,
          businessId: BIZ,
          branchId: 'br_1',
          staffId: 'stf_1',
          mandateNumber: 'MND-2026-001',
          mandateType: 'Vente_Exclusif',
          status: 'Active',
          propertyId: 'prop_1',
          propertyTitle: 'Villa El Biar',
          propertyAddress: 'El Biar',
          propertyType: 'Villa',
          listingType: 'Sale',
          ownerFullName: 'Mourad Khelifi',
          ownerPhone: '0551002233',
          ownerNationalId: '1000200030',
          askingPriceDzd: 95000000,
          minimumAcceptablePriceDzd: 90000000,
          commissionCalculationMode: 'DecreeTranches',
          commissionEstimatedHtDzd: 1900000,
          commissionEstimatedTtcDzd: 2261000,
          commissionPayer: 'Seller',
          startDate: '2026-09-01',
          endDate: '2026-12-05',
          renewalCount: 0,
          isExclusive: true,
          createdAt: nowIso,
          updatedAt: nowIso,
        },
      ],
    },
    rules,
    nowIso
  );

  const detectedEvents = new Set(candidates.map((c) => c.eventType));
  assert.equal(detectedEvents.size, 13, `Expected all 13 events, got: ${[...detectedEvents].join(', ')}`);
});

test('quiet hours handles overnight wrap-around (21:00 -> 08:00 Africa/Algiers) and computes next allowed send', () => {
  const qh = getDefaultReminderQuietHours(ACC, BIZ);
  // 21:30 Algiers time = 20:30 UTC
  assert.equal(isWithinQuietHours('2026-11-26T20:30:00.000Z', qh), true);
  // 07:15 Algiers time = 06:15 UTC
  assert.equal(isWithinQuietHours('2026-11-27T06:15:00.000Z', qh), true);
  // 14:00 Algiers time = 13:00 UTC
  assert.equal(isWithinQuietHours('2026-11-26T13:00:00.000Z', qh), false);

  const nextAllowed = computeNextAllowedSendIso('2026-11-26T20:30:00.000Z', qh);
  // Next 08:00 Algiers = 07:00 UTC next day (2026-11-27T07:00:00.000Z)
  assert.equal(nextAllowed, '2026-11-27T07:00:00.000Z');
});

test('planReminderDispatches enforces idempotency (never sent twice), per-rule disable, quiet hours deferral, and CRM opt-out', () => {
  const rules: ReminderRule[] = getDefaultReminderRules(ACC, BIZ);
  const qh = getDefaultReminderQuietHours(ACC, BIZ);
  // Disable low_stock rule
  const customRules = rules.map((r) =>
    r.eventType === 'low_stock' ? { ...r, isEnabled: false } : r
  );

  const optedOutParty: CrmParty = {
    id: 'party_optout',
    accountId: ACC,
    businessId: BIZ,
    partyKind: 'person',
    displayName: 'Amira Cherif',
    phoneRaw: '0550112233',
    phoneE164: '+213550112233',
    phoneValid: true,
    preferredLanguage: 'fr',
    consentWhatsapp: false,
    consentEmail: false,
    optOutAll: true,
    createdAt: '2026-11-01T00:00:00Z',
    updatedAt: '2026-11-01T00:00:00Z',
  };

  // Run during quiet hours (22:30 Algiers = 21:30 UTC)
  const quietNow = '2026-11-26T21:30:00.000Z';
  const candidates = scanStateForReminderCandidates(
    {
      businessId: BIZ,
      members: [
        {
          id: 'mem_optout',
          accountId: ACC,
          businessId: BIZ,
          branchId: 'br_1',
          staffId: 'stf_1',
          tenantId: ACC,
          facilityId: BIZ,
          fullName: 'Amira Cherif',
          email: 'amira@example.com',
          phoneNumber: '0550112233',
          membershipPlanId: 'p1',
          remainingSessions: 12,
          gender: 'Female',
          status: 'Active',
          startDate: '2026-10-26',
          expirationDate: '2026-11-29',
          createdAt: quietNow,
          updatedAt: quietNow,
        },
      ],
      appointments: [
        {
          id: 'apt_q',
          accountId: ACC,
          businessId: BIZ,
          branchId: 'br_1',
          tenantId: ACC,
          facilityId: BIZ,
          staffId: 'st1',
          staffName: 'Salim',
          clientId: 'cli_q',
          clientName: 'Yacine Ben',
          clientPhone: '0770998811',
          serviceId: 's1',
          serviceName: 'Consultation',
          date: '2026-11-27',
          startTime: '09:00',
          endTime: '10:00',
          durationMinutes: 60,
          price: 2000,
          status: 'Confirmed',
          createdAt: quietNow,
        },
      ],
      products: [
        {
          id: 'prod_disabled',
          accountId: ACC,
          businessId: BIZ,
          branchId: 'br_1',
          tenantId: ACC,
          facilityId: BIZ,
          name: 'Disabled Low Stock Item',
          description: 'Item',
          category: 'General',
          sku: 'ITEM-1',
          price: { amount: 500, currency: 'DZD' },
          cost: { amount: 300, currency: 'DZD' },
          stockQuantity: 1,
          reorderLevel: 5,
          isActive: true,
          isPinned: false,
        },
      ],
    },
    customRules,
    quietNow
  );

  // low_stock rule is disabled so it must produce 0 dispatches
  const existingLogs: ReminderDeliveryLog[] = [];
  const firstPlan = planReminderDispatches({
    candidates,
    rules: customRules,
    existingLogs,
    quietHours: qh,
    parties: [optedOutParty],
    nowIso: quietNow,
  });

  assert.equal(
    firstPlan.some((d) => d.candidate.eventType === 'low_stock'),
    false,
    'Disabled rule must not emit dispatches'
  );

  const memWhatsapp = firstPlan.find(
    (d) => d.candidate.eventType === 'membership_expiring' && d.channel === 'whatsapp'
  );
  assert.equal(memWhatsapp?.status, 'blocked_opt_out');

  const memInApp = firstPlan.find(
    (d) => d.candidate.eventType === 'membership_expiring' && d.channel === 'in_app'
  );
  assert.equal(memInApp?.status, 'sent');

  const aptWhatsapp = firstPlan.find(
    (d) => d.candidate.eventType === 'appointment_tomorrow' && d.channel === 'whatsapp'
  );
  assert.equal(aptWhatsapp?.status, 'deferred_quiet_hours');
  assert.ok(aptWhatsapp?.scheduledFor);

  // Second run with existingLogs populated -> strictly 0 duplicates!
  const recorded: ReminderDeliveryLog[] = firstPlan.map((d, i) => ({
    id: `log_${i}`,
    accountId: ACC,
    businessId: BIZ,
    ruleId: d.rule.id,
    eventType: d.candidate.eventType,
    entityType: d.candidate.entityType,
    entityId: d.candidate.entityId,
    channel: d.channel,
    idempotencyKey: d.idempotencyKey,
    status: d.status,
    title: d.title,
    message: d.message,
    attempts: 1,
    createdAt: quietNow,
    updatedAt: quietNow,
  }));

  const secondPlan = planReminderDispatches({
    candidates,
    rules: customRules,
    existingLogs: recorded,
    quietHours: qh,
    parties: [optedOutParty],
    nowIso: quietNow,
  });

  assert.equal(secondPlan.length, 0, 'Idempotency must guarantee zero duplicate reminders');
  assert.equal(
    buildReminderIdempotencyKey({
      ruleId: 'r1',
      eventType: 'cheque_due',
      entityId: 'p1',
      targetDate: '2026-11-27T12:00:00Z',
      channel: 'whatsapp',
    }),
    'r1:cheque_due:p1:2026-11-27:whatsapp'
  );
});
});
// --- Source: wmsEngine.test.ts ---
describe("wmsEngine.test.ts", () => {
const baseLot = (overrides: Partial<WmsStockLot>): WmsStockLot => ({
  id: 'lot_1',
  accountId: 'acc_demo',
  businessId: 'biz_1',
  branchId: 'br_1',
  warehouseId: 'wh_1',
  productId: 'prod_1',
  productName: 'Huile Moteur 5W40',
  lotNumber: 'LOT-A',
  qtyOnHand: 10,
  qtyReserved: 0,
  unitCostCentimes: 250000,
  recallStatus: 'active',
  createdAt: '2026-10-01T00:00:00Z',
  updatedAt: '2026-10-01T00:00:00Z',
  ...overrides,
});

test('FEFO picks earliest non-expired lot first and skips expired & recalled lots', () => {
  const lots: WmsStockLot[] = [
    baseLot({ id: 'lot_expired', lotNumber: 'LOT-EXP', expiryDate: '2026-10-15', qtyOnHand: 50 }),
    baseLot({ id: 'lot_recalled', lotNumber: 'LOT-REC', expiryDate: '2026-12-01', recallStatus: 'recalled', qtyOnHand: 50 }),
    baseLot({ id: 'lot_late', lotNumber: 'LOT-LATE', expiryDate: '2027-06-01', qtyOnHand: 15 }),
    baseLot({ id: 'lot_soon', lotNumber: 'LOT-SOON', expiryDate: '2026-12-10', qtyOnHand: 8 }),
  ];

  const res = evaluateFefoConsumption({
    lots,
    productOnHandQty: 123,
    requestedQty: 12,
    refDateIso: '2026-11-26',
    negativeStockPolicy: 'block',
  });

  assert.equal(res.ok, true);
  assert.equal(res.allocations.length, 2);
  assert.equal(res.allocations[0].lotNumber, 'LOT-SOON');
  assert.equal(res.allocations[0].quantity, 8);
  assert.equal(res.allocations[1].lotNumber, 'LOT-LATE');
  assert.equal(res.allocations[1].quantity, 4);
});

test('Explicit consumption of an expired or recalled lot is blocked even when policy is allow', () => {
  const lots: WmsStockLot[] = [
    baseLot({ id: 'lot_exp', lotNumber: 'LOT-EXP', expiryDate: '2026-11-01', qtyOnHand: 20 }),
    baseLot({ id: 'lot_rec', lotNumber: 'LOT-REC', expiryDate: '2027-01-01', recallStatus: 'recalled', qtyOnHand: 20 }),
  ];

  const expRes = evaluateFefoConsumption({
    lots,
    productOnHandQty: 40,
    requestedQty: 2,
    refDateIso: '2026-11-26',
    explicitLotId: 'lot_exp',
    negativeStockPolicy: 'allow',
  });
  assert.equal(expRes.ok, false);
  assert.equal(expRes.errorCode, 'EXPIRED_LOT_BLOCKED');

  const recRes = evaluateFefoConsumption({
    lots,
    productOnHandQty: 40,
    requestedQty: 2,
    refDateIso: '2026-11-26',
    explicitLotId: 'lot_rec',
    negativeStockPolicy: 'allow',
  });
  assert.equal(recRes.ok, false);
  assert.equal(recRes.errorCode, 'RECALLED_LOT_BLOCKED');
});

test('Negative stock policy enforces block vs warn vs allow', () => {
  const lots = [baseLot({ id: 'lot_1', qtyOnHand: 5, expiryDate: '2027-05-01' })];

  const blocked = evaluateFefoConsumption({
    lots,
    productOnHandQty: 5,
    requestedQty: 9,
    refDateIso: '2026-11-26',
    negativeStockPolicy: 'block',
  });
  assert.equal(blocked.ok, false);
  assert.equal(blocked.errorCode, 'NEGATIVE_STOCK_BLOCKED');

  const warned = evaluateFefoConsumption({
    lots,
    productOnHandQty: 5,
    requestedQty: 9,
    refDateIso: '2026-11-26',
    negativeStockPolicy: 'warn',
  });
  assert.equal(warned.ok, true);
  assert.ok(warned.warningMessage?.includes('4'));
});

test('Unit conversions convert piece <-> carton <-> pallet accurately in both directions', () => {
  const conversions: WmsUnitConversion[] = [
    {
      id: 'uc_1',
      accountId: 'a',
      businessId: 'b',
      branchId: 'br',
      productId: 'prod_1',
      fromUnit: 'carton',
      toBaseUnit: 'piece',
      conversionFactor: 12,
      isDefaultPurchase: true,
      isDefaultSale: false,
      createdAt: '',
      updatedAt: '',
    },
    {
      id: 'uc_2',
      accountId: 'a',
      businessId: 'b',
      branchId: 'br',
      fromUnit: 'pallet',
      toBaseUnit: 'piece',
      conversionFactor: 240,
      isDefaultPurchase: false,
      isDefaultSale: false,
      createdAt: '',
      updatedAt: '',
    },
  ];

  const c2p = convertQuantityUnit({
    quantity: 3,
    fromUnit: 'carton',
    toUnit: 'piece',
    conversions,
    productId: 'prod_1',
  });
  assert.equal(c2p.ok, true);
  assert.equal(c2p.convertedQuantity, 36);

  const p2pal = convertQuantityUnit({
    quantity: 480,
    fromUnit: 'piece',
    toUnit: 'pallet',
    conversions,
    productId: 'prod_1',
  });
  assert.equal(p2pal.ok, true);
  assert.equal(p2pal.convertedQuantity, 2);
});

test('Cycle count variance accounts for active sales during count', () => {
  const line = computeCycleCountVarianceLine({
    id: 'cl_1',
    cycleCountId: 'cc_1',
    productId: 'prod_1',
    productName: 'Filtre à huile',
    systemQty: 50,
    activeSalesDeltaQty: 4, // 4 sold while counting
    countedQty: 45,         // 45 physically counted => true variance is -1, not -5
    varianceQty: 0,
    unitCostCentimes: 120000,
    varianceCentimes: 0,
  });

  assert.equal(line.varianceQty, -1);
  assert.equal(line.varianceCentimes, -120000);
});

test('Landed cost allocation conserves exact integer centimes across lines', () => {
  const res = allocateLandedCosts({
    lines: [
      { productId: 'p1', productName: 'Item A', quantity: 10, baseUnitCostCentimes: 100000 },
      { productId: 'p2', productName: 'Item B', quantity: 5, baseUnitCostCentimes: 200000 },
      { productId: 'p3', productName: 'Item C', quantity: 3, baseUnitCostCentimes: 33333 },
    ],
    freightCentimes: 50001,
    customsCentimes: 25000,
    insuranceCentimes: 10000,
    otherCentimes: 0,
    fxRate: 1,
    method: 'by_value',
  });

  const sumAllocated = res.lines.reduce((s, l) => s + l.allocatedExtraCentimes, 0);
  assert.equal(res.totalLandedCentimes, 85001);
  assert.equal(sumAllocated, 85001);
});

test('Reorder rules generate suggested purchase quantities when stock drops below minQty', () => {
  const rules: WmsReorderRule[] = [
    {
      id: 'rr_1',
      accountId: 'a',
      businessId: 'b',
      branchId: 'br',
      warehouseId: 'wh_1',
      productId: 'prod_1',
      productName: 'Huile 5W40',
      minQty: 15,
      maxQty: 60,
      reorderQty: 45,
      preferredSupplierName: 'Naftal Distribution',
      leadTimeDays: 4,
      isActive: true,
      createdAt: '',
      updatedAt: '',
    },
  ];
  const lots = [baseLot({ id: 'lot_ok', qtyOnHand: 10, expiryDate: '2027-03-01' })];
  const products: Product[] = [];

  const suggestions = computeReorderSuggestions({
    rules,
    products,
    lots,
    refDateIso: '2026-11-26',
  });

  assert.equal(suggestions.length, 1);
  assert.equal(suggestions[0].currentAvailableQty, 10);
  assert.equal(suggestions[0].suggestedOrderQty, 50);
});

test('Consignment ledger summarizes issued, returned, and lost returnable packaging balances', () => {
  const entries: WmsConsignmentEntry[] = [
    {
      id: 'c1',
      accountId: 'a',
      businessId: 'b',
      branchId: 'br',
      partyName: 'SARL Atlas Boissons',
      packagingCode: 'CASIER-24',
      packagingName: 'Casier Plastique 24',
      movementType: 'issued',
      quantity: 40,
      unitDepositCentimes: 50000,
      totalDepositCentimes: 2000000,
      movementDate: '2026-11-20',
      createdAt: '',
      updatedAt: '',
    },
    {
      id: 'c2',
      accountId: 'a',
      businessId: 'b',
      branchId: 'br',
      partyName: 'SARL Atlas Boissons',
      packagingCode: 'CASIER-24',
      packagingName: 'Casier Plastique 24',
      movementType: 'returned',
      quantity: 25,
      unitDepositCentimes: 50000,
      totalDepositCentimes: 1250000,
      movementDate: '2026-11-25',
      createdAt: '',
      updatedAt: '',
    },
  ];

  const summary = summarizeConsignmentBalances(entries);
  assert.equal(summary.length, 1);
  assert.equal(summary[0].netOutstandingQty, 15);
  assert.equal(summary[0].netDepositCentimes, 750000);
});

test('Serial validation rejects duplicate serial numbers and barcode bar builder produces deterministic bars', () => {
  const existing: WmsSerialNumber[] = [
    {
      id: 'sn_1',
      accountId: 'a',
      businessId: 'b',
      branchId: 'br',
      productId: 'prod_1',
      productName: 'Scanner',
      serialNumber: 'SN-2026-001',
      status: 'in_stock',
      createdAt: '',
      updatedAt: '',
    },
  ];
  const dup = validateSerialAssignment({
    existingSerials: existing,
    productId: 'prod_1',
    serialNumber: 'sn-2026-001',
  });
  assert.equal(dup.ok, false);

  const bars = buildDeterministicBarcodeBars('613000123456');
  assert.ok(bars.length > 10);
});
});
