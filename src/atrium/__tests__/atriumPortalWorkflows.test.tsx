import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { setPhase2_5EnabledForTests } from '../../config/featureFlags';
import { setLanguageAction, atriumActions, loginWithPinAction, useAtriumStore } from '../../services/store';
import { UnifiedInvoicePrintModal } from '../../components/common/invoicing/UnifiedInvoicePrintModal';
import { UnifiedPaymentsLedgerPanel } from '../../components/common/invoicing/UnifiedPaymentsLedgerPanel';
import { CommercialDocPrintModal } from '../../components/screens/trading/CommercialDocPrintModal';
import { MemberSlideOverInspector } from '../../components/screens/membership/MemberSlideOverInspector';
import type { CommercialDocument, Member, UnifiedDocument, UnifiedPayment, StaffPayrollSlipRecord, AgriWeighbridgeTicket, ContractorDgp, ContractorProject, CrmParty, RealEstateProperty, VerticalClientRecord } from '../../types/index';
import { clearOfflineQueue, clearQuarantinedMutations } from '../../lib/supabase/offlineQueue';
import { summarizeConsignmentBalances } from '../../utils/wmsEngine';
import { WmsWorkspace } from '../../components/common/wms/WmsWorkspace';
import { WmsBarcodePrintModal } from '../../components/common/wms/WmsBarcodePrintModal';
import { TradingInventoryView } from '../../components/screens/trading/TradingInventoryView';
import { PosInventoryView } from '../../components/screens/pos/PosInventoryView';
import fs from 'node:fs';
import path from 'node:path';
import { PrintSheetModal } from '../../components/modals/PrintSheetModal';
import { PayslipPrintModal } from '../../components/common/staff/PayslipPrintModal';
import { buildBiReportPrintHtml } from '../../utils/biKpiRegistry';
import { downloadCsvSafe } from '../../components/ui/kinetic/branchUtils';
import { evaluateLicenseEntitlement } from '../../lib/supabase/services/licenseService';
import { Users } from 'lucide-react';
import { buildLegacyClientBackfillRecords, buildParty360Summary, computePartyRfmScore } from '../../utils/crmPartyEngine';
import { buildClientQrPassPayload, computeEan13CheckDigit, encodeAutoBarcode, generateAlgerianEan13, isValidEan13, parseAtriumToken, parseScaleBarcode } from '../../utils/autoIdEngine';
import { emitScanEvent, lookupScanCode, registerScanLookupEntries, subscribeScanBus } from '../../services/scanBus';
import { VerticalClientsWorkspace } from '../../components/common/clients/VerticalClientsWorkspace';
import { VenueRentersView } from '../../components/screens/venue/VenueRentersView';
import { BonDeVisiteModal } from '../../components/screens/realestate/BonDeVisiteModal';
import { ContractorDecomptePrintModal } from '../../components/screens/contractor/ContractorDecomptePrintModal';
import { AgriWeighbridgePrintModal } from '../../components/screens/agriculture/AgriWeighbridgePrintModal';
import { LabelSelect } from '../../components/ui/LabelSelect';
import { StaffModal } from '../../components/modals/StaffModal';
import { PinVerificationModal } from '../../components/modals/PinVerificationModal';
import { FastSwitchModal } from '../../components/auth/FastSwitchModal';
import { SecurityRbacWorkspace } from '../../components/common/security/SecurityRbacWorkspace';
import { SettingsRolesAccessTab } from '../../components/screens/settings/SettingsRolesAccessTab';
import { SettingsBusinessFiscalTab } from '../../components/screens/settings/SettingsBusinessFiscalTab';

vi.mock('react-dom', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-dom')>();
  return {
    ...actual,
    createPortal: (node: React.ReactNode) => node,
  };
});

// --- Source: phase2InvoicingPayments.test.tsx ---
describe("phase2InvoicingPayments.test.tsx", () => {
describe('Phase 2 Step 2.1 Workflows: Unified Invoicing & Payments UI Adoption', () => {
  beforeEach(() => {
    setPhase2_5EnabledForTests(true);
    setLanguageAction('en');
  });

  afterEach(() => {
    setPhase2_5EnabledForTests(null);
  });

  it('renders UnifiedInvoicePrintModal with live tenant fiscal header without demo constants', () => {
    const doc: UnifiedDocument = {
      id: 'udoc_test_1',
      accountId: 'acc_test',
      businessId: 'biz_1',
      branchId: 'br_1',
      sourceVertical: 'trading_commercial',
      docType: 'facture',
      draftNumber: 'DRAFT-FACT-0001',
      docNumber: 'FAC-2026-00042',
      fiscalYear: 2026,
      status: 'Issued',
      partyName: 'Clinique El Manar',
      partyNif: '002016000011223',
      docDate: '2026-11-26',
      paymentMethod: 'bank_transfer',
      paymentTerms: 'Comptant',
      currency: 'DZD',
      fxRate: 1,
      fxRateDate: '2026-11-26',
      timbreBasis: 'exempt',
      items: [
        {
          id: 'l1',
          description: 'Maintenance annuelle serveur',
          isService: true,
          quantity: 1,
          unit: 'an',
          unitPriceHt: 50000,
          tvaPercent: 19,
          discountPercent: 0,
          totalHtCentimes: 5000000,
          totalTvaCentimes: 950000,
          totalTtcCentimes: 5950000,
        },
      ],
      tvaBreakdown: [{ ratePercent: 19, baseHtCentimes: 5000000, tvaCentimes: 950000 }],
      totalHtRawCentimes: 5000000,
      generalDiscountPercent: 0,
      totalHtFinalCentimes: 5000000,
      totalTvaCentimes: 950000,
      timbreFiscalCentimes: 0,
      totalTtcCentimes: 5950000,
      guaranteeRetentionPercent: 0,
      guaranteeRetentionCentimes: 0,
      netToPayCentimes: 5950000,
      paidCentimes: 0,
      balanceDueCentimes: 5950000,
      fiscalHeaderSnapshot: {
        companyName: 'SARL Numidia Tech',
        nif: '001916099887766',
        rc: '16/00-998877B19',
      },
      totalsInWordsFr: 'Cinquante-neuf mille cinq cents dinars',
      totalsInWordsAr: 'تسعة وخمسون ألفاً وخمسمائة دينار جزائري',
      includeStampSignature: true,
      printedCount: 0,
      createdAt: '2026-11-26T10:00:00Z',
      updatedAt: '2026-11-26T10:00:00Z',
    };

    const html = renderToStaticMarkup(
      <UnifiedInvoicePrintModal isOpen onClose={() => {}} document={doc} />
    );

    expect(html).toContain('FAC-2026-00042');
    expect(html).toContain('SARL Numidia Tech');
    expect(html).toContain('001916099887766');
    expect(html).toContain('Stamp &amp; Signature');
    expect(html).not.toContain('MAGHREB');
    expect(html).not.toContain('002116019842189');

    setLanguageAction('ar');
    const fxDoc: UnifiedDocument = {
      ...doc,
      currency: 'EUR',
      fxRate: 145,
      notesTop: 'Contrat export Q4',
    };
    const arHtml = renderToStaticMarkup(
      <UnifiedInvoicePrintModal isOpen onClose={() => {}} document={fxDoc} />
    );
    expect(arHtml).toContain('dir="rtl"');
    expect(arHtml).toContain('EUR');
    expect(arHtml).toContain('DZD (x145)');
    expect(arHtml).toContain('Contrat export Q4');
    expect(arHtml).toContain('الختم والتوقيع');
  });

  it('CommercialDocPrintModal avoids hardcoded demo fiscal identifiers when business profile is unset', () => {
    const legacyDoc: CommercialDocument = {
      id: 'cd_1',
      tenantId: 'acc_test',
      facilityId: 'br_1',
      type: 'facture',
      docNumber: 'FAC-2026-00010',
      date: '2026-11-26',
      clientId: 'cl_1',
      clientName: 'EURL Horizon',
      depotId: 'dep_1',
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
      paymentMethod: 'Virement',
      paymentTerms: 'Comptant',
      currency: 'DZD',
      status: 'Validated',
      includeStampSignature: false,
      createdAt: '2026-11-26T10:00:00Z',
      updatedAt: '2026-11-26T10:00:00Z',
    };

    const html = renderToStaticMarkup(
      <CommercialDocPrintModal isOpen onClose={() => {}} document={legacyDoc} />
    );
    expect(html).not.toContain('002116019842189');
    expect(html).not.toContain('16/00-0198421B21');
    expect(html).not.toContain('MAGHREB NÉGOCE');
  });

  it('renders UnifiedPaymentsLedgerPanel with cheque/traite lifecycle transitions', () => {
    setLanguageAction('fr');
    const payments: UnifiedPayment[] = [
      {
        id: 'pay_chq_1',
        accountId: 'acc_test',
        businessId: 'biz_1',
        branchId: 'br_1',
        sourceVertical: 'trading_commercial',
        paymentNumber: 'REG-2026-00005',
        partyName: 'EURL Horizon',
        method: 'cheque',
        direction: 'inflow',
        amountCentimes: 1200000,
        unallocatedCreditCentimes: 1200000,
        currency: 'DZD',
        fxRate: 1,
        paymentDate: '2026-11-26',
        status: 'pending_clearance',
        instrumentNumber: 'CHQ-441122',
        instrumentBank: 'BNA',
        instrumentStatus: 'received',
        allocations: [],
        createdAt: '2026-11-26T10:00:00Z',
        updatedAt: '2026-11-26T10:00:00Z',
      },
    ];

    const html = renderToStaticMarkup(<UnifiedPaymentsLedgerPanel payments={payments} />);
    expect(html).toContain('REG-2026-00005');
    expect(html).toContain('CHQ-441122');
    expect(html).toContain('BNA');
    expect(html).toContain('Remettre');
    expect(html).toContain('Encaisser');
    expect(html).toContain('Impayé');
  });

  it('enables Collect balance and New invoice actions in MemberSlideOverInspector billing tab (3.1 & 3.2)', () => {
    setLanguageAction('fr');
    const member: Member = {
      id: 'mem_1',
      tenantId: 'acc_test',
      facilityId: 'br_1',
      fullName: 'Karim Mansouri',
      email: 'karim@example.dz',
      phoneNumber: '0550112233',
      status: 'Active',
      startDate: '2026-10-01',
      expirationDate: '2026-12-31',
      membershipPlanName: 'Gold Mensuel',
      remainingSessions: 12,
      gender: 'Male',
      balance: 2500,
      createdAt: '2026-10-01T10:00:00Z',
      updatedAt: '2026-10-01T10:00:00Z',
    };

    const html = renderToStaticMarkup(
      <MemberSlideOverInspector
        isOpen
        member={member}
        allMembers={[member]}
        initialTab="billing"
        onClose={() => {}}
        onSelectMember={() => {}}
        onEdit={() => {}}
        onDelete={() => {}}
        onCheckIn={() => {}}
        onRenew={() => {}}
        onToggleBlock={() => {}}
        onUpdateNotes={() => {}}
        showToast={() => {}}
      />
    );

    expect(html).toContain('Encaisser le solde');
    expect(html).toContain('Nouvelle');
    const billingPanelHtml = html.slice(html.indexOf('role="tabpanel"'));
    expect(billingPanelHtml).not.toContain('cursor-not-allowed');
    expect(billingPanelHtml).not.toContain('Pas encore disponible');
  });
});
});
// --- Source: phase2Wms.test.tsx ---
describe("phase2Wms.test.tsx", () => {
function readStoreSnapshot() {
  let snap: ReturnType<typeof useAtriumStore> | null = null;
  const Probe: React.FC = () => {
    snap = useAtriumStore();
    return null;
  };
  renderToStaticMarkup(<Probe />);
  return snap!;
}

describe('Phase 2 Step 5 (6.6): Shared Inventory / WMS Services', () => {
  beforeEach(() => {
    clearOfflineQueue();
    clearQuarantinedMutations();
    atriumActions.resetAllData();
    setLanguageAction('fr');
    const pinResult = loginWithPinAction('1234');
    expect(pinResult.success).toBe(true);
  });

  it('enforces FEFO picking, skips expired/recalled lots, converts units, and applies negative stock policy', () => {
    atriumActions.addProduct({
      name: 'Amoxicilline 500mg',
      description: 'Antibiotique boîte',
      sku: 'AMX-500',
      category: 'Other',
      price: { amount: 450, currency: 'DZD' },
      cost: { amount: 250, currency: 'DZD' },
      stockQuantity: 0,
      reorderLevel: 5,
      unit: 'piece',
      isActive: true,
      isPinned: false,
    });

    const snap0 = readStoreSnapshot();
    const product = snap0.products.find((p) => p.sku === 'AMX-500')!;
    expect(product).toBeDefined();
    const wh1 = snap0.warehouses[0]?.id;

    // 1. Expired lot (2024-01-01) must be skipped
    const expiredLot = atriumActions.upsertWmsStockLot({
      warehouseId: wh1,
      productId: product.id,
      lotNumber: 'LOT-EXP',
      expiryDate: '2024-01-01',
      qtyOnHand: 20,
      unitCostCentimes: 20000,
    });
    // 2. Quarantined/recalled lot must be skipped
    const recalledLot = atriumActions.upsertWmsStockLot({
      warehouseId: wh1,
      productId: product.id,
      lotNumber: 'LOT-REC',
      expiryDate: '2027-06-01',
      qtyOnHand: 15,
      unitCostCentimes: 22000,
    });
    atriumActions.setWmsLotRecallStatus(recalledLot.id, 'recalled', 'Lot recall QA-01');

    // 3. Earliest sellable active lot
    const soonLot = atriumActions.upsertWmsStockLot({
      warehouseId: wh1,
      productId: product.id,
      lotNumber: 'LOT-SOON',
      expiryDate: '2027-08-15',
      qtyOnHand: 14,
      unitCostCentimes: 25000,
    });
    // 4. Later sellable active lot
    const laterLot = atriumActions.upsertWmsStockLot({
      warehouseId: wh1,
      productId: product.id,
      lotNumber: 'LOT-LATER',
      expiryDate: '2028-02-01',
      qtyOnHand: 20,
      unitCostCentimes: 26000,
    });

    // Register unit conversion: 1 carton = 12 piece
    atriumActions.upsertWmsUnitConversion({
      productId: product.id,
      fromUnit: 'carton',
      toBaseUnit: 'piece',
      conversionFactor: 12,
    });

    // Consume 1 carton (= 12 piece): should come exclusively from LOT-SOON (earliest valid expiry)
    const dispatchRes = atriumActions.consumeWmsStockAtomic({
      productId: product.id,
      quantity: 1,
      unit: 'carton',
      warehouseId: wh1,
      referenceDoc: 'BL-FEFO-1',
    });
    expect(dispatchRes.ok).toBe(true);
    expect(dispatchRes.convertedBaseQty).toBe(12);
    expect(dispatchRes.allocations).toHaveLength(1);
    expect(dispatchRes.allocations[0]?.lotId).toBe(soonLot.id);
    expect(dispatchRes.allocations[0]?.quantity).toBe(12);

    const afterConsume = readStoreSnapshot();
    expect(afterConsume.wmsStockLots.find((l) => l.id === expiredLot.id)?.qtyOnHand).toBe(20);
    expect(afterConsume.wmsStockLots.find((l) => l.id === recalledLot.id)?.qtyOnHand).toBe(15);
    expect(afterConsume.wmsStockLots.find((l) => l.id === soonLot.id)?.qtyOnHand).toBe(2);
    expect(afterConsume.wmsStockLots.find((l) => l.id === laterLot.id)?.qtyOnHand).toBe(20);

    // Block policy rejects consuming beyond remaining sellable lots (2 + 20 = 22)
    atriumActions.setWmsNegativeStockPolicy('block');
    const blockedRes = atriumActions.consumeWmsStockAtomic({
      productId: product.id,
      quantity: 50,
      warehouseId: wh1,
    });
    expect(blockedRes.ok).toBe(false);
    expect(blockedRes.errorCode).toBe('NEGATIVE_STOCK_BLOCKED');

    // Warn policy permits with warningMessage
    atriumActions.setWmsNegativeStockPolicy('warn');
    const warnRes = atriumActions.consumeWmsStockAtomic({
      productId: product.id,
      quantity: 25,
      warehouseId: wh1,
    });
    expect(warnRes.ok).toBe(true);
    expect(warnRes.warningMessage).toBeDefined();

    // Allow policy permits without error
    atriumActions.setWmsNegativeStockPolicy('allow');
    const allowRes = atriumActions.consumeWmsStockAtomic({
      productId: product.id,
      quantity: 3,
      warehouseId: wh1,
    });
    expect(allowRes.ok).toBe(true);
  });

  it('rejects duplicate serial numbers per product and tracks serial status lifecycle', () => {
    atriumActions.addProduct({
      name: 'Scanner Code-Barres Zebra',
      description: 'Douchette sans fil',
      sku: 'ZEBRA-1D',
      category: 'Equipment',
      price: { amount: 12000, currency: 'DZD' },
      cost: { amount: 8500, currency: 'DZD' },
      stockQuantity: 5,
      reorderLevel: 2,
      unit: 'piece',
      isActive: true,
      isPinned: false,
    });
    const snap0 = readStoreSnapshot();
    const product = snap0.products.find((p) => p.sku === 'ZEBRA-1D')!;
    expect(product).toBeDefined();

    const bin = atriumActions.upsertWmsBin({
      warehouseId: snap0.warehouses[0]?.id || 'wh_default',
      code: 'A-01-01',
      name: 'Allée A Rack 1',
      zone: 'Zone A',
      isDefault: true,
    });
    expect(bin.code).toBe('A-01-01');

    const firstReg = atriumActions.registerWmsSerialNumber({
      productId: product.id,
      serialNumber: 'SN-DZ-2026-0001',
      binId: bin.id,
    });
    expect(firstReg.ok).toBe(true);
    expect(firstReg.serial?.status).toBe('in_stock');

    const dupReg = atriumActions.registerWmsSerialNumber({
      productId: product.id,
      serialNumber: 'sn-dz-2026-0001',
    });
    expect(dupReg.ok).toBe(false);
    expect(dupReg.errorMessage).toBeTruthy();

    const soldSerial = atriumActions.updateWmsSerialStatus(
      firstReg.serial!.id,
      'sold',
      'sale_ref_1'
    );
    expect(soldSerial?.status).toBe('sold');
    expect(soldSerial?.saleId).toBe('sale_ref_1');
  });

  it('tracks live POS sales deltas during active cycle counts and adjusts stock upon posting', () => {
    atriumActions.addProduct({
      name: 'Café Moulu 250g',
      description: 'Café arabica',
      sku: 'CAFE-250',
      category: 'Food',
      price: { amount: 650, currency: 'DZD' },
      cost: { amount: 420, currency: 'DZD' },
      stockQuantity: 0,
      reorderLevel: 5,
      unit: 'piece',
      isActive: true,
      isPinned: false,
    });

    const snap0 = readStoreSnapshot();
    const product = snap0.products.find((p) => p.sku === 'CAFE-250')!;
    const wh1 = snap0.warehouses[0]?.id;

    const lot = atriumActions.upsertWmsStockLot({
      warehouseId: wh1,
      productId: product.id,
      lotNumber: 'LOT-CAFE-01',
      expiryDate: '2028-01-15',
      qtyOnHand: 30,
      unitCostCentimes: 42000,
    });

    const cycle = atriumActions.createWmsCycleCount({ warehouseId: wh1 });
    const line = cycle.lines.find((l) => l.lotId === lot.id)!;
    expect(line.systemQty).toBe(30);
    expect(line.activeSalesDeltaQty).toBe(0);

    // POS sale happens while cycle count is open -> FEFO decrements lot & updates activeSalesDeltaQty
    const refreshedProduct = readStoreSnapshot().products.find((p) => p.id === product.id)!;
    atriumActions.processSale([{ product: refreshedProduct, quantity: 4 }], 'Cash');

    const afterSale = readStoreSnapshot();
    const liveCycle = afterSale.wmsCycleCounts.find((c) => c.id === cycle.id)!;
    const liveLine = liveCycle.lines.find((l) => l.id === line.id)!;
    expect(liveLine.activeSalesDeltaQty).toBe(4);

    // Physical shelf count was 24 (expected after -4 live sale is 30 + (-4) = 26 -> variance = -2)
    atriumActions.updateWmsCycleCountLine({
      cycleCountId: cycle.id,
      lineId: line.id,
      countedQty: 24,
      reason: '2 damaged packs',
    });

    const posted = atriumActions.postWmsCycleCount(cycle.id);
    expect(posted?.status).toBe('posted');
    expect(posted?.totalVarianceUnits).toBe(-2);

    const afterPost = readStoreSnapshot();
    expect(afterPost.wmsStockLots.find((l) => l.id === lot.id)?.qtyOnHand).toBe(24);
    expect(
      afterPost.stockMovements.some(
        (m) => m.productId === product.id && m.type === 'Adjustment' && m.quantity === -2
      )
    ).toBe(true);
  });

  it('executes inter-warehouse stock transfers, reorder draft POs, landed costs, and consignment balances', () => {
    const baseSnap = readStoreSnapshot();
    const wh1 = atriumActions.createWarehouseDepot({
      businessId: baseSnap.currentBusinessId,
      branchId: baseSnap.currentBranchId,
      tenantId: baseSnap.account.id,
      facilityId: baseSnap.currentBranchId,
      code: 'DEP-NORTH',
      name: 'Entrepôt Nord',
      address: 'Zone Industrielle Rouiba',
      city: 'Alger',
      isMain: true,
      totalSkusCount: 0,
      totalValuationDzd: 0,
    });
    const wh2 = atriumActions.createWarehouseDepot({
      businessId: baseSnap.currentBusinessId,
      branchId: baseSnap.currentBranchId,
      tenantId: baseSnap.account.id,
      facilityId: baseSnap.currentBranchId,
      code: 'DEP-SOUTH',
      name: 'Entrepôt Sud',
      address: 'Zone Logistique Oran',
      city: 'Oran',
      isMain: false,
      totalSkusCount: 0,
      totalValuationDzd: 0,
    });

    atriumActions.addProduct({
      name: 'Huile Olive 5L',
      description: 'Huile vierge extra',
      sku: 'HUILE-5L',
      category: 'Food',
      price: { amount: 4200, currency: 'DZD' },
      cost: { amount: 3000, currency: 'DZD' },
      stockQuantity: 0,
      reorderLevel: 10,
      unit: 'bidon',
      isActive: true,
      isPinned: false,
    });
    const snap1 = readStoreSnapshot();
    const product = snap1.products.find((p) => p.sku === 'HUILE-5L')!;

    const srcLot = atriumActions.upsertWmsStockLot({
      warehouseId: wh1.id,
      productId: product.id,
      lotNumber: 'LOT-OIL-01',
      qtyOnHand: 20,
      unitCostCentimes: 300000,
    });

    // Inter-warehouse transfer in transit
    const trf = atriumActions.createWmsStockTransfer({
      fromWarehouseId: wh1.id,
      toWarehouseId: wh2.id,
      carrierName: 'Yalidine Freight',
      items: [
        {
          productId: product.id,
          productName: product.name,
          sku: product.sku,
          lotId: srcLot.id,
          lotNumber: srcLot.lotNumber,
          quantity: 12,
          unitCostCentimes: srcLot.unitCostCentimes,
        },
      ],
    });
    const dispatched = atriumActions.transitionWmsStockTransfer(trf.id, 'dispatch');
    expect(dispatched?.status).toBe('in_transit');
    expect(readStoreSnapshot().wmsStockLots.find((l) => l.id === srcLot.id)?.qtyOnHand).toBe(8);

    const received = atriumActions.transitionWmsStockTransfer(trf.id, 'receive');
    expect(received?.status).toBe('received');
    const destLot = readStoreSnapshot().wmsStockLots.find(
      (l) => l.warehouseId === wh2.id && l.productId === product.id && l.lotNumber === srcLot.lotNumber
    );
    expect(destLot?.qtyOnHand).toBe(12);

    // Reorder rule -> Draft PO creation (product total qty = 20; minQty = 25 triggers reorder)
    atriumActions.upsertWmsReorderRule({
      productId: product.id,
      minQty: 25,
      maxQty: 60,
      reorderQty: 40,
      preferredSupplierName: 'Huilerie Kabylie',
    });
    const createdPos = atriumActions.createPurchaseOrdersFromReorderSuggestions();
    expect(createdPos).toHaveLength(1);
    expect(createdPos[0]?.type).toBe('po');
    expect(createdPos[0]?.status).toBe('Draft');
    expect(createdPos[0]?.items[0]?.orderedQty).toBe(40);

    // Landed cost allocation in exact integer centimes applied immediately to srcLot (qty=8, base=300000 -> total base = 2,400,000)
    // Add 40,000 centimes (400 DA) freight -> +5,000 centimes per unit => 305,000 centimes
    const landed = atriumActions.createLandedCostAllocation({
      referenceNumber: 'IMP-2026-99',
      method: 'by_quantity',
      freightCentimes: 40000,
      customsCentimes: 0,
      insuranceCentimes: 0,
      otherCentimes: 0,
      lines: [
        {
          productId: product.id,
          productName: product.name,
          lotId: srcLot.id,
          lotNumber: srcLot.lotNumber,
          quantity: 8,
          baseUnitCostCentimes: 300000,
        },
      ],
      applyImmediately: true,
    });
    expect(landed.status).toBe('applied');
    expect(landed.lines[0]?.newUnitCostCentimes).toBe(305000);
    expect(readStoreSnapshot().wmsStockLots.find((l) => l.id === srcLot.id)?.unitCostCentimes).toBe(
      305000
    );

    // Returnable packaging / consignment ledger
    atriumActions.recordWmsConsignmentEntry({
      partyName: 'Client Grossiste Setif',
      packagingCode: 'CASIER-24',
      packagingName: 'Casier Plastique 24',
      movementType: 'issued',
      quantity: 30,
      unitDepositCentimes: 50000,
    });
    atriumActions.recordWmsConsignmentEntry({
      partyName: 'Client Grossiste Setif',
      packagingCode: 'CASIER-24',
      packagingName: 'Casier Plastique 24',
      movementType: 'returned',
      quantity: 12,
      unitDepositCentimes: 50000,
    });
    const balances = summarizeConsignmentBalances(readStoreSnapshot().wmsConsignmentEntries);
    expect(balances).toHaveLength(1);
    expect(balances[0]?.netOutstandingQty).toBe(18);
    expect(balances[0]?.netDepositCentimes).toBe(900000);
  });

  it('renders WmsWorkspace, WmsBarcodePrintModal, TradingInventoryView, and PosInventoryView cleanly', () => {
    atriumActions.addProduct({
      name: 'Produit Test UI',
      description: 'Article de démonstration',
      sku: 'UI-001',
      category: 'General',
      price: { amount: 500, currency: 'DZD' },
      cost: { amount: 300, currency: 'DZD' },
      stockQuantity: 10,
      reorderLevel: 3,
      unit: 'piece',
      isActive: true,
      isPinned: false,
    });
    const snap = readStoreSnapshot();
    const product = snap.products[0];
    if (product) {
      atriumActions.upsertWmsStockLot({
        warehouseId: snap.warehouses[0]?.id,
        productId: product.id,
        lotNumber: 'LOT-UI-1',
        expiryDate: '2027-12-31',
        qtyOnHand: 10,
        unitCostCentimes: 15000,
      });
    }

    const wmsHtml = renderToStaticMarkup(<WmsWorkspace />);
    expect(wmsHtml).toContain('data-testid="wms-workspace"');

    const barcodeHtml = renderToStaticMarkup(
      <WmsBarcodePrintModal
        isOpen={true}
        onClose={() => {}}
        target={{
          code: 'LOT-UI-1',
          productName: product?.name || 'Produit Test',
          lotNumber: 'LOT-UI-1',
          expiryDate: '2027-12-31',
          unitCostCentimes: 15000,
        }}
      />
    );
    expect(barcodeHtml).toContain('LOT-UI-1');
    expect(barcodeHtml).toContain('<svg');

    const tradingInvHtml = renderToStaticMarkup(<TradingInventoryView />);
    expect(tradingInvHtml).toBeTruthy();

    const posInvHtml = renderToStaticMarkup(<PosInventoryView />);
    expect(posInvHtml).toBeTruthy();
  });
});
});
// --- Source: phase5PrintQuality.test.tsx ---
describe("phase5PrintQuality.test.tsx", () => {
describe('Phase 5 Section 10 & 11 — Security, Entitlements & Print Quality', () => {
  beforeEach(() => {
    setLanguageAction('fr');
  });

  it('renders PrintSheetModal cleanly in A4 and 80mm formats with RTL Arabic & watermark', () => {
    const a4Html = renderToStaticMarkup(
      <PrintSheetModal
        isOpen={true}
        onClose={() => {}}
        language="ar"
        format="a4"
        title="كشف مالي"
        pages={[
          {
            id: 'page_1',
            title: 'تقرير المبيعات',
            watermarkText: 'DUPLICATA',
            tableHeaders: ['البند', 'المبلغ'],
            tableRows: [
              ['خدمة 1', '12 000 دج'],
              ['خدمة 2', '8 500 دج'],
            ],
            footerNote: 'وثيقة رسمية',
          },
        ]}
      />
    );

    expect(a4Html).toContain('dir="rtl"');
    expect(a4Html).toContain('max-w-[820px]');
    expect(a4Html).toContain('print-format-a4');
    expect(a4Html).toContain('DUPLICATA');
    expect(a4Html).toContain('12 000 دج');

    const thermalHtml = renderToStaticMarkup(
      <PrintSheetModal
        isOpen={true}
        onClose={() => {}}
        language="fr"
        format="80mm"
        title="Ticket 80mm"
        pages={[
          {
            id: 'page_80',
            title: 'Reçu Caisse',
            sections: [{ rows: [{ label: 'Total', value: '1 500 DA' }] }],
          },
        ]}
      />
    );

    expect(thermalHtml).toContain('dir="ltr"');
    expect(thermalHtml).toContain('max-w-[380px]');
    expect(thermalHtml).toContain('print-format-80mm');
    expect(thermalHtml).not.toContain('print:max-w-none');
    expect(thermalHtml).toContain('1 500 DA');
  });

  it('renders UnifiedInvoicePrintModal with missing fiscal headers as dash, FR+AR totals in words, and 80mm mode', () => {
    setLanguageAction('ar');
    const doc: UnifiedDocument = {
      id: 'udoc_print_p5',
      accountId: 'acc_test',
      businessId: 'biz_1',
      branchId: 'br_1',
      sourceVertical: 'pos_inventory',
      docType: 'facture',
      draftNumber: 'DRAFT-FAC-99',
      docNumber: 'FAC-2026-0099',
      fiscalYear: 2026,
      status: 'Issued',
      partyName: 'SARL Atlas Distribution',
      docDate: '2026-11-28',
      paymentMethod: 'cash',
      paymentTerms: 'Comptant',
      currency: 'DZD',
      fxRate: 1,
      fxRateDate: '2026-11-28',
      timbreBasis: 'exempt',
      items: [
        {
          id: 'item_1',
          description: 'Scanner Thermique',
          isService: false,
          quantity: 2,
          unit: 'u',
          unitPriceHt: 10000,
          tvaPercent: 19,
          discountPercent: 0,
          totalHtCentimes: 2000000,
          totalTvaCentimes: 380000,
          totalTtcCentimes: 2380000,
        },
      ],
      tvaBreakdown: [{ ratePercent: 19, baseHtCentimes: 2000000, tvaCentimes: 380000 }],
      totalHtRawCentimes: 2000000,
      generalDiscountPercent: 0,
      totalHtFinalCentimes: 2000000,
      totalTvaCentimes: 380000,
      timbreFiscalCentimes: 23800,
      totalTtcCentimes: 2380000,
      guaranteeRetentionPercent: 0,
      guaranteeRetentionCentimes: 0,
      netToPayCentimes: 2403800,
      paidCentimes: 0,
      balanceDueCentimes: 2403800,
      fiscalHeaderSnapshot: { companyName: '' },
      totalsInWordsFr: 'Vingt-quatre mille trente-huit dinars',
      totalsInWordsAr: 'أربعة وعشرون ألفاً وثمانية وثلاثون ديناراً',
      includeStampSignature: true,
      printedCount: 0,
      createdAt: '2026-11-28T00:00:00Z',
      updatedAt: '2026-11-28T00:00:00Z',
    };

    const a4Html = renderToStaticMarkup(
      <UnifiedInvoicePrintModal isOpen={true} onClose={() => {}} document={doc} defaultFormat="a4" />
    );
    expect(a4Html).toContain('dir="rtl"');
    expect(a4Html).toContain('FAC-2026-0099');
    expect(a4Html).toContain('Vingt-quatre mille trente-huit dinars');
    expect(a4Html).toContain('أربعة وعشرون ألفاً وثمانية وثلاثون ديناراً');
    expect(a4Html).toContain('—');

    const receipt80Html = renderToStaticMarkup(
      <UnifiedInvoicePrintModal isOpen={true} onClose={() => {}} document={doc} defaultFormat="80mm" />
    );
    expect(receipt80Html).toContain('max-w-[320px]');
    expect(receipt80Html).toContain('NET A PAYER');
  });

  it('renders PayslipPrintModal safely with fallback dashes when NIF/RC/NSS are absent', () => {
    const slip: StaffPayrollSlipRecord = {
      id: 'slip_p5_1',
      payrollRunId: 'run_p5_1',
      staffId: 'stf_1',
      staffFullName: 'Karim Mansouri',
      matricule: 'MAT-042',
      role: 'Technicien',
      periodMonth: 11,
      periodYear: 2026,
      periodLabel: 'Novembre 2026',
      baseSalary: 60000,
      standardDays: 22,
      workedDays: 22,
      actualBaseSalary: 60000,
      primesCotisables: [],
      salaireBrutCotisable: 60000,
      cnasSalarial: 5400,
      cnasPatronal: 15600,
      salaireBrutImposable: 54600,
      irgTax: 8200,
      primesNonImposables: [],
      acomptesDeduits: 0,
      autresRetenues: 0,
      netAPayer: 46400,
      paymentMethod: 'cash',
      isPaid: true,
      receiptNumber: 'BP-2026-11-042',
    };

    const html = renderToStaticMarkup(
      <PayslipPrintModal
        isOpen={true}
        onClose={() => {}}
        slip={slip}
        businessName=""
        businessAddress=""
        language="fr"
      />
    );

    const plainHtml = html.replace(/<\/?bdi>/g, '');
    expect(plainHtml).toContain('NIF : —');
    expect(plainHtml).toContain('RC : —');
    expect(html).toContain('BP-2026-11-042');
    expect(html).toContain('Karim Mansouri');
    expect(html).toContain('Barèmes non vérifiés');
    expect(html).toContain('Base héritée');

    // Bilingual EN + AR RTL + dynamic rateSnapshot percentages
    const customRateSlip: StaffPayrollSlipRecord = {
      ...slip,
      paymentMethod: 'ccp',
      rateBasis: 'versioned',
      rateSnapshot: {
        id: 'rate_test',
        versionCode: 'TEST-2026',
        cnasSalarialRate: 0.085,
        cnasPatronalRate: 0.255,
        verificationStatus: 'unverified',
        roundingMode: 'half_away_from_zero',
        roundingModeVerified: false,
      } as any,
    };

    const enHtml = renderToStaticMarkup(
      <PayslipPrintModal
        isOpen={true}
        onClose={() => {}}
        slip={customRateSlip}
        businessName="Atlas Gym"
        businessAddress="Alger"
        language="en"
      />
    );
    expect(enHtml).toContain('dir="ltr"');
    expect(enHtml).toContain('Payslip');
    expect(enHtml).toContain('CCP Postal Transfer');
    expect(enHtml).toContain('8.5 %');
    expect(enHtml).toContain('25.5%');
    expect(enHtml).toContain('Rates not verified');
    expect(enHtml).toContain('Algerian dinars');

    const arHtml = renderToStaticMarkup(
      <PayslipPrintModal
        isOpen={true}
        onClose={() => {}}
        slip={customRateSlip}
        businessName="Atlas Gym"
        businessAddress="الجزائر"
        language="ar"
      />
    );
    expect(arHtml).toContain('dir="rtl"');
    expect(arHtml).toContain('كشف الراتب');
    expect(arHtml).toContain('تحويل بريدي CCP');
    expect(arHtml).toContain('8.5 %');
    expect(arHtml).toContain('25.5%');
    expect(arHtml).toContain('المعدلات غير موثقة');
    expect(arHtml).toContain('دينار جزائري');
  });

  it('escapes HTML/script XSS payloads and applies lang/dir in buildBiReportPrintHtml', () => {
    const html = buildBiReportPrintHtml({
      businessName: 'Atrium <script>alert(1)</script>',
      reportTitle: 'Monthly "BI" & <Report>',
      bounds: {
        periodStart: '2026-11-01',
        periodEnd: '2026-11-30',
        previousPeriodStart: '2026-10-01',
        previousPeriodEnd: '2026-10-31',
        startMs: Date.parse('2026-11-01T00:00:00Z'),
        endMs: Date.parse('2026-11-30T23:59:59Z'),
        prevStartMs: Date.parse('2026-10-01T00:00:00Z'),
        prevEndMs: Date.parse('2026-10-31T23:59:59Z'),
      },
      evaluations: [],
      agingBuckets: [],
      branchComparison: [],
      language: 'ar',
    });

    expect(html).toContain('<html lang="ar" dir="rtl">');
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('Monthly &quot;BI&quot; &amp; &lt;Report&gt;');
  });

  it('enforces multi-page table pagination and physical Auto-ID label/card rules in src/index.css @media print', () => {
    const css = fs.readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf8');
    expect(css).toContain('@media print');
    expect(css).toContain('display: table-header-group !important;');
    expect(css).toContain('display: table-footer-group !important;');
    expect(css).toContain('break-inside: avoid !important;');
    expect(css).toContain('@page a4');
    expect(css).toContain('.print-format-80mm');
    expect(css).toContain('.print-format-cr80');
    expect(css).toContain('.print-format-40x25');
    expect(css).toContain('.print-format-50x30');
    expect(css).toContain('.print-format-100x150');
  });

  it('renders PrintSheetModal Auto-ID QR, Code-128 barcode, and PNG/SVG/Share toolbar when verification metadata is supplied', () => {
    const html = renderToStaticMarkup(
      <PrintSheetModal
        isOpen={true}
        onClose={() => {}}
        language="fr"
        format="a4"
        title="Quittance Certifiée"
        pages={[
          {
            id: 'page_autoid',
            title: 'Quittance N° QT-2026-01',
            qrValue: 'https://erp.atrium.dz/?verify=ATRIUM%3AINV%3AQT-2026-01',
            verifyUrl: 'https://erp.atrium.dz/?verify=ATRIUM%3AINV%3AQT-2026-01',
            barcodeValue: 'QT-2026-01',
            barcodeFormat: 'code128',
            sections: [{ rows: [{ label: 'Total', value: '25 000 DA' }] }],
          },
        ]}
      />
    );
    expect(html).toContain('[CODE128]');
    expect(html).toContain('QT-2026-01');
    expect(html).toContain('PNG');
    expect(html).toContain('SVG');
    expect(html).toContain('Partager');
  });

  it('neutralizes CSV formula-injection payloads in downloadCsvSafe and enforces license limits cleanly', () => {
    let capturedCsv = '';
    const origBlob = globalThis.Blob;
    const origUrl = globalThis.URL;
    const origDoc = globalThis.document;
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (globalThis as any).Blob = class MockBlob {
        constructor(parts: BlobPart[]) {
          capturedCsv = String(parts[0] || '');
        }
      };
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (globalThis as any).URL = {
        createObjectURL: () => 'blob:mock',
        revokeObjectURL: () => {},
      };
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (globalThis as any).document = {
        body: {
          appendChild: () => {},
          removeChild: () => {},
        },
        createElement: () => ({
          setAttribute: () => {},
          style: { display: '' },
          click: () => {},
        }),
      };

      downloadCsvSafe('test.csv', ['Name', 'Formula'], [['=CMD|"/C calc"!A0', '+1+1']]);
    } finally {
      globalThis.Blob = origBlob;
      globalThis.URL = origUrl;
      globalThis.document = origDoc;
    }

    expect(capturedCsv).toContain("'=CMD|");
    expect(capturedCsv).toContain("'+1+1");

    const allowed = evaluateLicenseEntitlement(
      {
        status: 'active',
        is_lifetime: true,
        subscription_plans: {
          name: 'Starter',
          tier_rank: 1,
          max_businesses: 1,
          max_branches: 2,
          max_devices: 2,
          max_staff: 10,
          cross_branch_reports: false,
          shared_members: false,
        },
      },
      'branches',
      1
    );
    expect(allowed.allowed).toBe(true);
    expect(allowed.reason).toBe('OK');

    const blocked = evaluateLicenseEntitlement(
      {
        status: 'active',
        is_lifetime: true,
        subscription_plans: {
          name: 'Starter',
          tier_rank: 1,
          max_businesses: 1,
          max_branches: 2,
          max_devices: 2,
          max_staff: 10,
          cross_branch_reports: false,
          shared_members: false,
        },
      },
      'branches',
      2
    );
    expect(blocked.allowed).toBe(false);
    expect(blocked.reason).toBe('LIMIT_REACHED');

    const expired = evaluateLicenseEntitlement(
      {
        status: 'trial',
        is_lifetime: false,
        trial_ends_at: '2020-01-01T00:00:00Z',
        subscription_plans: {
          name: 'Free Trial',
          tier_rank: 0,
          max_businesses: 1,
          max_branches: 1,
          max_devices: 1,
          max_staff: 3,
        },
      },
      'businesses',
      0,
      Date.parse('2026-11-28T00:00:00Z')
    );
    expect(expired.allowed).toBe(false);
    expect(expired.reason).toBe('TRIAL_EXPIRED');
  });
});
});
// --- Source: phase6ClientsAutoId.test.tsx ---
describe("phase6ClientsAutoId.test.tsx", () => {
describe('Phase 6 — Enterprise 16-Category CRM & End-to-End Auto-ID', () => {
  beforeEach(() => {
    clearOfflineQueue();
    clearQuarantinedMutations();
    atriumActions.resetAllData();
    setLanguageAction('fr');
    const pinResult = loginWithPinAction('1234');
    expect(pinResult.success).toBe(true);
  });

  it('aggregates Customer 360 timeline across Group A and Group B verticals cleanly', () => {
    const party: CrmParty = {
      id: 'pty_p6_01',
      accountId: 'acc_1',
      businessId: 'biz_1',
      displayName: 'SARL El Djazair Multi',
      partyKind: 'company',
      phoneRaw: '0550123456',
      phoneE164: '+213550123456',
      phoneValid: true,
      consentWhatsapp: true,
      consentEmail: true,
      optOutAll: false,
      preferredLanguage: 'fr',
      lifecycleStage: 'customer',
      tags: [],
      version: 1,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };

    const summary = buildParty360Summary({
      party,
      links: [
        {
          id: 'lnk_1',
          accountId: 'acc_1',
          businessId: 'biz_1',
          partyId: party.id,
          sourceVertical: 'pos_inventory',
          entityType: 'pos_customer',
          entityId: 'pos_c_1',
          createdAt: '2026-02-01T00:00:00.000Z',
          updatedAt: '2026-02-01T00:00:00.000Z',
        },
      ],
      unifiedDocuments: [],
      unifiedPayments: [],
      notes: [],
      tasks: [],
      communications: [],
      garageOrders: [
        {
          id: 'ro_p6',
          orderNumber: 'OR-2026-101',
          clientName: 'SARL El Djazair Multi',
          vehicleModel: 'Toyota Hilux',
          vehiclePlate: '01234-116-16',
          estimatedCostDzd: 45000,
          finalCostDzd: 48000,
          status: 'InRepair',
          intakeDate: '2026-10-12',
        },
      ],
      mfgOrders: [
        {
          id: 'of_p6',
          accountId: 'acc_1',
          businessId: 'biz_1',
          branchId: 'br_1',
          staffId: 'st_1',
          orderNumber: 'OF-2026-88',
          bomId: 'bom_1',
          batchLotNumber: 'LOT-88',
          productName: 'Cuve Inox 2000L',
          clientName: 'SARL El Djazair Multi',
          targetQuantity: 2,
          actualQuantityProduced: 1,
          status: 'InProduction',
          totalMaterialCostDzd: 140000,
          totalLaborCostDzd: 70000,
          totalCostDzd: 210000,
          startDate: '2026-10-15',
          dueDate: '2026-11-20',
          createdAt: '2026-10-15T00:00:00.000Z',
        },
      ],
      reLeases: [
        {
          id: 'lease_p6',
          accountId: 'acc_1',
          businessId: 'biz_1',
          branchId: 'br_1',
          staffId: 'st_1',
          propertyId: 'prop_1',
          propertyTitle: 'Dépôt Hydra',
          tenantName: 'SARL El Djazair Multi',
          tenantPhone: '0550123456',
          monthlyRentDzd: 95000,
          securityDepositDzd: 190000,
          startDate: '2026-01-01',
          endDate: '2027-01-01',
          status: 'Active',
          createdAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      agriTickets: [
        {
          id: 'tk_p6',
          accountId: 'acc_1',
          businessId: 'biz_1',
          branchId: 'br_1',
          staffId: 'st_1',
          ticketNumber: 'PES-2026-09',
          buyerName: 'SARL El Djazair Multi',
          destinationWholesaleMarket: 'Boufarik',
          truckPlate: '00441-320-09',
          cropDesignation: 'Oranges Thomson',
          grossWeightKg: 6200,
          truckTareKg: 3000,
          crateCount: 40,
          crateUnitTareKg: 2,
          totalCrateTareKg: 80,
          netWeightKg: 3120,
          netWeightQuintaux: 31.2,
          unitPriceDzdPerKg: 140,
          subtotalProduceDzd: 436800,
          timbreFiscalDzd: 0,
          totalAmountDzd: 436800,
          paidAmountDzd: 400000,
          remainingDueDzd: 36800,
          paymentMethod: 'bank_transfer',
          date: '2026-11-05',
          createdAt: '2026-11-05T00:00:00.000Z',
        },
      ],
    });

    expect(summary.timeline.some((i) => i.kind === 'garage_order')).toBe(true);
    expect(summary.timeline.some((i) => i.kind === 'mfg_order')).toBe(true);
    expect(summary.timeline.some((i) => i.kind === 're_lease')).toBe(true);
    expect(summary.timeline.some((i) => i.kind === 'agri_weighbridge')).toBe(true);
    expect(summary.linkedVerticals.length).toBeGreaterThanOrEqual(4);

    const rfm = computePartyRfmScore({
      timeline: summary.timeline,
      totalBilledDzd: 694800,
      refDateIso: '2026-11-10T00:00:00.000Z',
    });
    expect(rfm.frequencyCount).toBe(4);
    expect(['champion', 'loyal']).toContain(rfm.tier);
  });

  it('idempotently backfills legacy plain-text clients without duplicating existing phone/name rows', () => {
    const existing: VerticalClientRecord[] = [
      {
        id: 'existing_1',
        accountId: 'acc_1',
        businessId: 'biz_1',
        branchId: 'br_1',
        fullName: 'Karim Benali',
        clientRole: 'Individual',
        phone: '0550998877',
        balanceCentimes: 0,
        loyaltyPoints: 0,
        lifecycleStage: 'customer',
        rfmTier: 'loyal',
        tags: [],
        meta: {},
        version: 1,
        createdAt: '2026-11-01T00:00:00.000Z',
        updatedAt: '2026-11-01T00:00:00.000Z',
      },
    ];

    const backfilled = buildLegacyClientBackfillRecords({
      sourceVertical: 'auto_garage',
      accountId: 'acc_1',
      businessId: 'biz_1',
      branchId: 'br_1',
      existingClients: existing,
      garageOrders: [
        {
          id: 'ro_1',
          orderNumber: 'OR-1',
          clientName: 'Karim Benali',
          clientPhone: '+213550998877',
          vehicleModel: 'Clio',
          vehiclePlate: '111-116-16',
          estimatedCostDzd: 12000,
          status: 'Intake',
          intakeDate: '2026-11-01',
        },
        {
          id: 'ro_2',
          orderNumber: 'OR-2',
          clientName: 'Nadia Toumi',
          clientPhone: '0661334455',
          vehicleModel: '208',
          vehiclePlate: '222-116-16',
          estimatedCostDzd: 25000,
          status: 'Diagnostic',
          intakeDate: '2026-11-02',
        },
        {
          id: 'ro_3',
          orderNumber: 'OR-3',
          clientName: 'Nadia Toumi',
          clientPhone: '0661334455',
          vehicleModel: '208',
          vehiclePlate: '222-116-16',
          estimatedCostDzd: 15000,
          status: 'InRepair',
          intakeDate: '2026-11-03',
        },
      ],
    });

    expect(backfilled).toHaveLength(1);
    expect(backfilled[0].fullName).toBe('Nadia Toumi');
    expect(backfilled[0].balanceCentimes).toBe(2500000);
  });

  it('encodes GS1 Algeria 613 EAN-13, parses weighted scale barcodes, and resolves ScanBus tokens', () => {
    const ean = generateAlgerianEan13('456789123');
    expect(ean.startsWith('613')).toBe(true);
    expect(isValidEan13(ean)).toBe(true);

    const encoded128 = encodeAutoBarcode('OR-2026-101', 'code128');
    expect(encoded128.format).toBe('code128');
    expect(encoded128.bars.length).toBeGreaterThan(10);

    const scaleBase12 = '211234501750';
    const scale13 = `${scaleBase12}${computeEan13CheckDigit(scaleBase12)}`;
    const parsedScale = parseScaleBarcode(scale13);
    expect(parsedScale?.pluCode).toBe('12345');
    expect(parsedScale?.weightKg).toBeCloseTo(1.75, 3);

    const cliToken = buildClientQrPassPayload({
      vertical: 'pos_inventory',
      clientId: 'cli_999',
      businessId: 'biz_atrium_01',
    });
    const parsedCli = parseAtriumToken(cliToken);
    expect(parsedCli.format).toBe('atrium_client');
    expect(parsedCli.entityId).toBe('cli_999');

    registerScanLookupEntries([
      {
        keys: ['OF-2026-77', 'LOT-77'],
        hit: {
          kind: 'lot',
          entityType: 'work_order',
          id: 'of_77',
          vertical: 'manufacturing_industry',
          label: 'OF-2026-77',
          tokenValue: 'ATRIUM:OF:OF-2026-77:LOT-77',
        },
      },
    ]);
    expect(lookupScanCode('LOT-77')?.id).toBe('of_77');

    let capturedRaw = '';
    const unsub = subscribeScanBus((ev) => {
      capturedRaw = ev.raw;
      return true;
    });
    const scanEv = emitScanEvent('LOT-77', 'hid_wedge');
    unsub();
    expect(capturedRaw).toBe('LOT-77');
    expect(scanEv?.lookupHit?.id).toBe('of_77');
  });

  it('renders VerticalClientsWorkspace smart view presets, CR80 print action, and Arabic RTL cleanly', () => {
    setLanguageAction('ar');
    const html = renderToStaticMarkup(
      <VerticalClientsWorkspace
        tableName="pos_customers"
        sourceVertical="pos_inventory"
        entityType="pos_customer"
        headerIcon={<Users size={20} />}
        title="عملاء نقاط البيع"
        singularLabel="عميل نقاط البيع"
        pluralLabel="عملاء نقاط البيع"
        roleTabs={[
          { value: 'Retail', label: 'تجزئة' },
          { value: 'Wholesale', label: 'جملة' },
        ]}
        domainTabLabel="نقاط البيع"
        columns={['العميل', 'النوع', 'الهاتف', 'المشتريات', 'الحالة']}
        primaryKpiLabel="إجمالي العملاء"
        secondaryKpiLabel="نشطون"
        darkKpiLabel="الذمم المالية"
        renderDomainTab={() => null}
      />
    );

    expect(html).toContain('خامل +45 يوم');
    expect(html).toContain('تجاوز سقف الائتمان');
    expect(html).toContain('NIF / RC ناقص');
    expect(html).toContain('بطاقات CR80');
    expect(html).toContain('حملة تواصل');
  });

  it('renders VenueRentersView and Auto-ID verified print modals with real QR & Code-128 SVG graphics', () => {
    setLanguageAction('fr');
    const venueHtml = renderToStaticMarkup(<VenueRentersView />);
    expect(venueHtml).toContain('Locataires');

    const prop: RealEstateProperty = {
      id: 'prop_test_1',
      accountId: 'acc_1',
      businessId: 'biz_1',
      branchId: 'br_1',
      staffId: 'st_1',
      title: 'Villa Hydra R+2',
      propertyType: 'Villa',
      listingType: 'Sale',
      address: 'Rue Didouche',
      cityWilaya: 'Alger (16)',
      surfaceM2: 320,
      roomsCount: 7,
      priceDzd: 85000000,
      status: 'Available',
      ownerName: 'Mme Kaci',
      ownerPhone: '0550112233',
      createdAt: '2026-10-01T00:00:00.000Z',
    };
    const visitHtml = renderToStaticMarkup(
      <BonDeVisiteModal
        isOpen={true}
        onClose={() => {}}
        onSave={() => {}}
        properties={[prop]}
        selectedProperty={prop}
      />
    );
    expect(visitHtml).toContain('verify=ATRIUM%3ACERT%3AVISITE%3Aprop_test_1%3Aguest');
    expect(visitHtml).toContain('PNG');
    expect(visitHtml).toContain('SVG');
    expect(visitHtml).toContain('Partager');

    const dgp: ContractorDgp = {
      id: 'dgp_p6',
      accountId: 'acc_1',
      businessId: 'biz_1',
      branchId: 'br_1',
      staffId: 'st_1',
      projectId: 'proj_p6',
      dgpNumber: 'DGP-2026-04',
      periodLabel: 'Novembre 2026',
      grossCompletedDzd: 3500000,
      previousCumulDzd: 1000000,
      periodGrossDzd: 2500000,
      retentionGuaranteePercent: 5,
      retentionGuaranteeDzd: 125000,
      advanceAmortizationDzd: 0,
      tvaPercent: 19,
      tvaAmountDzd: 451250,
      netPayableDzd: 2826250,
      status: 'ApprovedBE',
      issuedDate: '2026-11-15',
      createdAt: '2026-11-15T00:00:00.000Z',
    };
    const proj: ContractorProject = {
      id: 'proj_p6',
      accountId: 'acc_1',
      businessId: 'biz_1',
      branchId: 'br_1',
      staffId: 'st_1',
      projectCode: 'CHANT-ALG-2026',
      projectName: 'Lycée Cheraga',
      clientName: 'DLEP Alger',
      wilayaNumber: 16,
      siteLocation: 'Cheraga',
      contractAmountDzd: 120000000,
      retentionGuaranteePercent: 5,
      retentionAmountDzd: 6000000,
      status: 'InProgress',
      startDate: '2026-03-01',
      targetEndDate: '2027-06-01',
      supervisorName: 'Ing. Mansouri',
      progressPercent: 45,
      createdAt: '2026-03-01T00:00:00.000Z',
    };
    const dgpHtml = renderToStaticMarkup(
      <ContractorDecomptePrintModal isOpen={true} onClose={() => {}} dgp={dgp} project={proj} />
    );
    expect(dgpHtml).toContain('verify=ATRIUM%3AINV%3ADGP%3ADGP-2026-04%3ACHANT-ALG-2026');
    expect(dgpHtml).toContain('[CODE128]');

    const ticket: AgriWeighbridgeTicket = {
      id: 'tk_print_p6',
      accountId: 'acc_1',
      businessId: 'biz_1',
      branchId: 'br_1',
      staffId: 'st_1',
      ticketNumber: 'PES-2026-077',
      buyerName: 'Grossiste Mitidja',
      destinationWholesaleMarket: 'Eucalyptus',
      truckPlate: '04521-120-09',
      cropDesignation: 'Pommes Golden',
      grossWeightKg: 8000,
      truckTareKg: 3200,
      crateCount: 50,
      crateUnitTareKg: 2,
      totalCrateTareKg: 100,
      netWeightKg: 4700,
      netWeightQuintaux: 47,
      unitPriceDzdPerKg: 180,
      subtotalProduceDzd: 846000,
      timbreFiscalDzd: 0,
      totalAmountDzd: 846000,
      paidAmountDzd: 846000,
      remainingDueDzd: 0,
      paymentMethod: 'bank_transfer',
      date: '2026-11-18',
      createdAt: '2026-11-18T00:00:00.000Z',
    };
    const weighHtml = renderToStaticMarkup(
      <AgriWeighbridgePrintModal isOpen={true} onClose={() => {}} ticket={ticket} />
    );
    expect(weighHtml).toContain('verify=ATRIUM%3ACERT%3APES%3APES-2026-077%3A04521-120-09');
    expect(weighHtml).toContain('[CODE128]');
  });

  it('renders PublicVerifyScreen with privacy-safe reference masking, export actions, and zero PHI/PII leakage', async () => {
    const { PublicVerifyScreen } = await import('../../components/common/autoid/PublicVerifyScreen');
    const html = renderToStaticMarkup(
      <PublicVerifyScreen
        rawToken="ATRIUM:RX:ord_8812345:pat_99"
        language="en"
        isAuthenticated={true}
        onContinueToApp={() => {}}
        onOpenInWorkspace={() => {}}
      />
    );
    expect(html).toContain('ATRIUM AUTO-ID VERIFICATION');
    expect(html).toContain('Medical Prescription');
    expect(html).toContain('PNG');
    expect(html).toContain('SVG');
    expect(html).toContain('Copy link');
    expect(html).toContain('Open in workspace');
    expect(html).not.toContain('ord_8812345');
  });

  it('renders QuittanceModal, MedicalOrdonnancePersonalizerModal, ContractorSitesView, AgricultureHarvestView, and ProjectComptaView with Auto-ID & print isolation', async () => {
    setLanguageAction('fr');
    const [
      { QuittanceModal },
      { MedicalOrdonnancePersonalizerModal },
      { ContractorSitesView },
      { AgricultureHarvestView },
      { ProjectComptaView },
    ] = await Promise.all([
      import('../../components/screens/realestate/QuittanceModal'),
      import('../../components/screens/medical/MedicalOrdonnancePersonalizerModal'),
      import('../../components/screens/contractor/ContractorSitesView'),
      import('../../components/screens/agriculture/AgricultureHarvestView'),
      import('../../components/screens/project/ProjectComptaView'),
    ]);

    const lease = {
      id: 'lease_auto_1',
      accountId: 'acc_1',
      businessId: 'biz_1',
      branchId: 'br_1',
      staffId: 'st_1',
      propertyId: 'prop_1',
      propertyTitle: 'Appartement F4 Hydra',
      tenantName: 'SARL Atlas Conseil',
      tenantPhone: '0550778899',
      monthlyRentDzd: 120000,
      securityDepositDzd: 240000,
      startDate: '2026-01-01',
      endDate: '2027-01-01',
      status: 'Active' as const,
      createdAt: '2026-01-01T00:00:00.000Z',
    };

    const quittanceHtml = renderToStaticMarkup(
      <QuittanceModal
        isOpen={true}
        onClose={() => {}}
        onSave={() => {}}
        leases={[lease]}
        selectedLease={lease}
      />
    );
    expect(quittanceHtml).toContain('data-print-modal="true"');
    expect(quittanceHtml).toContain('printable-document');
    expect(quittanceHtml).toContain('verify=ATRIUM%3AINV%3AQTC%3Alease_auto_1');
    expect(quittanceHtml).toContain('[CODE128]');
    expect(quittanceHtml).toContain('PNG');
    expect(quittanceHtml).toContain('SVG');
    expect(quittanceHtml).toContain('Partager');

    const ordonnanceHtml = renderToStaticMarkup(
      <MedicalOrdonnancePersonalizerModal
        isOpen={true}
        onClose={() => {}}
        practitioners={[
          {
            id: 'doc_1',
            fullName: 'Dr. Amel Bensaid',
            specialty: 'Cardiologie',
            department: 'Cardiologie',
            licenseNumber: '16/1234',
            phone: '0550112233',
            commissionRatePercent: 0,
            isAvailable: true,
            roomNumber: 'Cab 2',
            color: '#0D9488',
          },
        ]}
        doctorConfigs={{}}
        onSaveConfig={() => {}}
      />
    );
    expect(ordonnanceHtml).toContain('data-print-modal="true"');
    expect(ordonnanceHtml).toContain('printable-document');
    expect(ordonnanceHtml).toContain('Imprimer');

    const sitesHtml = renderToStaticMarkup(<ContractorSitesView />);
    expect(sitesHtml).toContain('Chantiers');

    const harvestHtml = renderToStaticMarkup(<AgricultureHarvestView />);
    expect(harvestHtml).toContain('Récoltes');

    const comptaHtml = renderToStaticMarkup(<ProjectComptaView />);
    expect(comptaHtml.length).toBeGreaterThan(200);
  });
});
});
// --- Source: sizeAwareRbac.test.tsx ---
describe("sizeAwareRbac.test.tsx", () => {
describe('Size-Aware RBAC UI & Hardened PIN Components', () => {
  beforeEach(() => {
    atriumActions.resetAllData();
    setLanguageAction('en');
    loginWithPinAction('1234');
  });

  it('renders LabelSelect with inline Advanced roles support without throwing', () => {
    const html = renderToStaticMarkup(
      <LabelSelect
        label="Role"
        value="cashier"
        searchable
        options={[
          { value: 'cashier', label: 'Cashier' },
          { value: 'waiter', label: 'Waiter' },
        ]}
        advancedOptions={[
          { value: 'branch_manager', label: 'Branch Manager' },
          { value: 'hq_controller', label: 'HQ Financial Controller' },
        ]}
        advancedToggleLabel="Advanced roles (2)"
        advancedCollapseLabel="Hide advanced roles"
        onChange={() => {}}
      />
    );
    const plainText = html.replace(/<[^>]+>/g, '');
    expect(plainText).toContain('Role');
    expect(html).toContain('Cashier');
  });

  it('renders StaffModal cleanly with size-filtered role selector and branch selector on multi-branch', () => {
    atriumActions.completeOnboarding({
      fullName: 'Owner Test',
      email: 'owner@clinic.dz',
      businessName: 'Polyclinic Test',
      branchName: 'HQ Algiers',
      category: 'medical_clinic',
      onboardingContext: { teamScale: 'small' },
    });

    const smallHtml = renderToStaticMarkup(
      <StaffModal
        isOpen={true}
        onClose={() => {}}
        currentCategory="medical_clinic"
      />
    );
    expect(smallHtml).toContain('Medical Secretary');

    atriumActions.updateBusinessSize('large');
    const largeHtml = renderToStaticMarkup(
      <StaffModal
        isOpen={true}
        onClose={() => {}}
        currentCategory="medical_clinic"
      />
    );
    expect(largeHtml).toContain('Medical');
  });

  it('renders SettingsRolesAccessTab without business size selector (moved exclusively to Entreprise tab), and SecurityRbacWorkspace without legacy RBAC matrix', () => {
    const rolesHtml = renderToStaticMarkup(<SettingsRolesAccessTab />);
    expect(rolesHtml).toContain('data-testid="settings-roles-access-tab"');
    expect(rolesHtml).not.toContain('data-testid="roles-access-size-control"');
    expect(rolesHtml).toContain('data-testid="roles-access-role-select"');

    const bizHtml = renderToStaticMarkup(<SettingsBusinessFiscalTab />);
    expect(bizHtml).toContain('data-testid="settings-business-size-section"');

    const secHtml = renderToStaticMarkup(<SecurityRbacWorkspace />);
    expect(secHtml).toContain('2FA');
    expect(secHtml).not.toContain('data-testid="rbac-business-size-control"');
  });

  it('renders PinVerificationModal and FastSwitchModal without hardcoded 1234/0000 hints or plaintext PINs', () => {
    const pinHtml = renderToStaticMarkup(
      <PinVerificationModal isOpen={true} onClose={() => {}} onSuccess={() => {}} />
    );
    expect(pinHtml).not.toContain('1234');
    expect(pinHtml).not.toContain('0000');

    const fastSwitchHtml = renderToStaticMarkup(
      <FastSwitchModal isOpen={true} onClose={() => {}} onOpenOnboarding={() => {}} />
    );
    expect(fastSwitchHtml).not.toContain('PIN: 1234');
    expect(fastSwitchHtml).not.toContain('PIN: 5566');
    expect(fastSwitchHtml).not.toContain('PIN: 9988');
  });
});
});
