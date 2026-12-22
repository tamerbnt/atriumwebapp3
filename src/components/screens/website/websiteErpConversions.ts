import { agricultureService } from '../../../lib/supabase/services/agricultureService';
import { contractorService } from '../../../lib/supabase/services/contractorService';
import { garageService } from '../../../lib/supabase/services/garageService';
import { legalService } from '../../../lib/supabase/services/legalService';
import { logisticsService } from '../../../lib/supabase/services/logisticsService';
import { manufacturingService } from '../../../lib/supabase/services/manufacturingService';
import { realEstateService } from '../../../lib/supabase/services/realEstateService';
import { websiteService } from '../../../lib/supabase/services/websiteService';
import { setUnifiedSliceValue } from '../../../lib/unifiedCategoryStore';
import { centimesToDzd } from '../../../utils/money';
import type {
  AgriWeighbridgeTicket,
  BusinessCategory,
  CommercialDocument,
  ContractorQuickQuote,
  FreelanceClient,
  FreelanceProposal,
  LegalMatter,
  LogisticsShipment,
  ManufacturingOrder,
  PMProject,
  RealEstateMandate,
  SiteSubmissionRecord,
} from '../../../types/index';
import type { RepairOrder } from '../garage/garageData';

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export interface VerticalConversionContext {
  category: BusinessCategory;
  submission: SiteSubmissionRecord;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  staffName: string;
  currency: string;
  partyId: string;
  subNotes: string;
  selectedCatalogTitle: string;
  addPmProject?: (data: Omit<PMProject, 'id' | 'createdAt' | 'updatedAt'>) => PMProject | null | undefined;
  createCommercialDoc?: (
    doc: Omit<CommercialDocument, 'id' | 'createdAt' | 'updatedAt'>
  ) => CommercialDocument | null | undefined;
  addFreelanceClient?: (
    data: Omit<FreelanceClient, 'id' | 'tenantId' | 'facilityId' | 'lifetimeBilled' | 'createdAt'>
  ) => FreelanceClient | null | undefined;
  createFreelanceProposal?: (
    data: Omit<FreelanceProposal, 'id' | 'tenantId' | 'facilityId' | 'createdAt'>
  ) => FreelanceProposal | null | undefined;
}

/**
 * Converts a website submission into a real native ERP record for the 9 remaining verticals
 * plus `project_milestone` client briefs. Never injects synthetic/fake personal or financial data.
 */
export function convertSubmissionToVerticalErpRecord(
  ctx: VerticalConversionContext
): string | null {
  const { category, submission: sub, accountId, businessId, branchId, staffId, staffName, partyId, subNotes, selectedCatalogTitle } = ctx;
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  const subPayload = (sub.payload || {}) as Record<string, unknown>;
  const extra = (subPayload.extra && typeof subPayload.extra === 'object' ? subPayload.extra : {}) as Record<string, string>;
  const totalDzd = centimesToDzd(sub.computedTotalCentimes || 0);
  const subtotalDzd = centimesToDzd(sub.computedSubtotalCentimes || 0);
  const deliveryFeeDzd = centimesToDzd(sub.deliveryFeeCentimes || 0);
  const itemsSummary = sub.items.map((i) => `${i.title} x${i.quantity}`).join(', ') || selectedCatalogTitle || '';

  if (category === 'project_milestone' && ctx.addPmProject) {
    const project = ctx.addPmProject({
      accountId,
      businessId,
      branchId,
      staffId,
      tenantId: accountId,
      facilityId: branchId,
      clientId: partyId,
      clientName: extra.company || sub.customerName,
      title: `${sub.customerName}${selectedCatalogTitle ? ` — ${selectedCatalogTitle}` : ''}`.slice(0, 120),
      scopeOfWork: `source=website · ${sub.referenceCode}${subNotes ? ` — ${subNotes}` : ''}`,
      budgetCapDzd: totalDzd,
      maxFieldExpensesDzd: 0,
      targetGrossMarginPercent: 0,
      startDate: extra.dateFrom || today,
      endDate: extra.dateTo || extra.dateFrom || today,
      kvDeadline: extra.dateFrom || today,
      printDeadline: extra.dateTo || extra.dateFrom || today,
      executionStartDate: extra.dateFrom || today,
      projectManagerId: staffId,
      projectManagerName: staffName,
      leadCreativeId: '',
      leadCreativeName: '',
      status: 'framing',
    });
    return project?.id || null;
  }

  if (category === 'trading_commercial' && ctx.createCommercialDoc) {
    const docItems = sub.items.map((it, idx) => ({
      id: `${sub.id}_l_${idx}`,
      productId: it.sourceId || it.catalogItemId || it.title,
      productName: it.title,
      sku: it.sourceId || '',
      quantity: Math.max(1, it.quantity),
      unitPriceHt: centimesToDzd(it.unitPriceCentimes || 0),
      discountPercent: 0,
      taxRatePercent: 0,
      totalHt: centimesToDzd(it.lineTotalCentimes || 0),
    }));
    const doc = ctx.createCommercialDoc({
      accountId,
      businessId,
      branchId,
      staffId,
      docNumber: sub.referenceCode,
      type: sub.kind === 'order' ? 'bon_commande' : 'devis',
      status: 'Draft',
      clientId: partyId,
      clientName: extra.company || sub.customerName,
      items: docItems,
      subtotalHt: subtotalDzd,
      totalTax: 0,
      timbreFiscal: 0,
      totalTtc: totalDzd,
      paidAmount: 0,
      remainingAmount: totalDzd,
      issueDate: today,
      notes: `source=website · ${sub.referenceCode}${subNotes ? ` — ${subNotes}` : ''}`,
    } as unknown as Omit<CommercialDocument, 'id' | 'createdAt' | 'updatedAt'>);
    return doc?.id || null;
  }

  if (category === 'freelance_solo') {
    const client = ctx.addFreelanceClient?.({
      name: sub.customerName,
      company: extra.company || undefined,
      email: sub.customerEmail || '',
      phone: sub.customerPhone || '',
      notes: `source=website · ${sub.referenceCode}`,
    } as unknown as Omit<FreelanceClient, 'id' | 'tenantId' | 'facilityId' | 'lifetimeBilled' | 'createdAt'>);
    if (ctx.createFreelanceProposal) {
      const proposal = ctx.createFreelanceProposal({
        clientId: client?.id || partyId,
        clientName: extra.company || sub.customerName,
        title: selectedCatalogTitle || itemsSummary || `Proposal ${sub.referenceCode}`,
        proposalNumber: sub.referenceCode,
        status: 'Draft',
        lineItems: sub.items.map((it, idx) => ({
          id: `${sub.id}_p_${idx}`,
          description: it.title,
          quantity: Math.max(1, it.quantity),
          unitPrice: centimesToDzd(it.unitPriceCentimes || 0),
          total: centimesToDzd(it.lineTotalCentimes || 0),
        })),
        subtotal: subtotalDzd,
        total: totalDzd,
        currency: ctx.currency || 'DZD',
        notes: `source=website · ${sub.referenceCode}${subNotes ? ` — ${subNotes}` : ''}`,
      } as unknown as Omit<FreelanceProposal, 'id' | 'tenantId' | 'facilityId' | 'createdAt'>);
      return proposal?.id || client?.id || null;
    }
    return client?.id || null;
  }

  if (category === 'legal_accounting') {
    // Enforce 240-char legal note cap strictly
    const safeNotes = `source=website · ${sub.referenceCode}${subNotes ? ` — ${subNotes.slice(0, 180)}` : ''}`.slice(0, 240);
    const matter: LegalMatter = {
      id: makeId('leg'),
      accountId,
      businessId,
      branchId,
      staffId,
      matterNumber: sub.referenceCode,
      title: selectedCatalogTitle || itemsSummary || sub.customerName,
      category: 'Commercial',
      clientName: sub.customerName,
      clientPhone: sub.customerPhone || '',
      crmPartyId: partyId,
      assignedLawyer: staffName,
      retainerAmountDzd: totalDzd,
      trustEscrowBalanceDzd: 0,
      status: 'Active',
      notes: safeNotes,
      conflictStatus: 'clear',
      createdAt: nowIso,
    };
    setUnifiedSliceValue<LegalMatter[]>(
      branchId,
      'legal_matters',
      (prev) => [matter, ...prev],
      [],
      'atrium_legal_matters_v1'
    );
    void legalService.upsertMatter(matter);
    return matter.id;
  }

  if (category === 'real_estate') {
    const mandate: RealEstateMandate = {
      id: makeId('rem'),
      accountId,
      businessId,
      branchId,
      staffId,
      negotiatorName: staffName,
      mandateNumber: sub.referenceCode,
      mandateType: sub.kind === 'booking' ? 'Location_Habitation' : 'Vente_Simple',
      status: 'Draft',
      propertyId: sub.items[0]?.sourceId || '',
      propertyTitle: selectedCatalogTitle || itemsSummary || sub.customerName,
      propertyAddress: extra.propertyAddress || sub.commune || '',
      propertyType: extra.propertyType || '',
      listingType: sub.kind === 'booking' ? 'Rental' : 'Sale',
      ownerFullName: sub.customerName,
      ownerPhone: sub.customerPhone || '',
      ownerNationalId: '',
      askingPriceDzd: totalDzd,
      minimumAcceptablePriceDzd: 0,
      commissionCalculationMode: 'FlatPercent',
      commissionEstimatedHtDzd: 0,
      commissionEstimatedTtcDzd: 0,
      commissionPayer: 'Seller',
      startDate: today,
      endDate: today,
      renewalCount: 0,
      isExclusive: false,
      notes: `source=website · ${sub.referenceCode}${subNotes ? ` — ${subNotes}` : ''}`,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    setUnifiedSliceValue<RealEstateMandate[]>(
      branchId,
      're_mandates',
      (prev) => [mandate, ...prev],
      [],
      'atrium_re_mandates_v1'
    );
    void realEstateService.upsertMandate(mandate);
    return mandate.id;
  }

  if (category === 'auto_garage') {
    const workOrder: RepairOrder = {
      id: makeId('gar'),
      accountId,
      businessId,
      branchId,
      staffId,
      clientCrmPartyId: partyId,
      orderNumber: sub.referenceCode,
      vehiclePlate: extra.plateNumber || '',
      vehicleModel: selectedCatalogTitle || itemsSummary || '',
      clientName: sub.customerName,
      clientPhone: sub.customerPhone || '',
      technicianName: staffName,
      inOdometerKm: 0,
      status: 'Intake',
      laborCostDzd: 0,
      partsCostDzd: 0,
      estimatedCostDzd: totalDzd,
      finalCostDzd: 0,
      intakeDate: today,
      partsUsed: [],
      diagnosticNotes: `source=website · ${sub.referenceCode}${subNotes ? ` — ${subNotes}` : ''}`,
    };
    setUnifiedSliceValue<RepairOrder[]>(
      branchId,
      'garage_orders',
      (prev) => [workOrder, ...prev],
      [],
      'atrium_garage_orders_v1'
    );
    void garageService.upsertWorkOrder(workOrder, { accountId, businessId, branchId, staffId });
    return workOrder.id;
  }

  if (category === 'manufacturing_production') {
    const totalQty = sub.items.reduce((sum, it) => sum + Math.max(1, it.quantity), 0) || 1;
    const order: ManufacturingOrder = {
      id: makeId('mfg'),
      accountId,
      businessId,
      branchId,
      staffId,
      orderNumber: sub.referenceCode,
      bomId: '',
      productName: itemsSummary || selectedCatalogTitle || sub.customerName,
      targetQuantity: totalQty,
      quantityOrdered: totalQty,
      batchLotNumber: sub.referenceCode,
      startDate: today,
      dueDate: extra.dateTo || extra.dateFrom || today,
      status: 'Draft',
      totalMaterialCostDzd: 0,
      totalLaborCostDzd: 0,
      totalCostDzd: totalDzd,
      clientName: extra.company || sub.customerName,
      crmPartyId: partyId,
      createdAt: nowIso,
    };
    setUnifiedSliceValue<ManufacturingOrder[]>(
      branchId,
      'mfg_orders',
      (prev) => [order, ...prev],
      [],
      'atrium_mfg_orders_v1'
    );
    void manufacturingService.upsertOrder(order);
    return order.id;
  }

  if (category === 'construction_contractor') {
    const quote: ContractorQuickQuote = {
      id: makeId('ctr'),
      accountId,
      businessId,
      branchId,
      staffId,
      quoteNumber: sub.referenceCode,
      tradeDomain: 'electrical',
      clientName: extra.company || sub.customerName,
      crmPartyId: partyId,
      siteAddress: extra.propertyAddress || sub.commune || '',
      interventionSummary: subNotes || itemsSummary || sub.referenceCode,
      partsCostDzd: subtotalDzd,
      laborHours: 0,
      hourlyRateDzd: 0,
      totalHtDzd: totalDzd,
      tvaPercent: 0,
      totalTtcDzd: totalDzd,
      status: 'Quote',
      technicianName: staffName,
      scheduledDate: extra.dateFrom || today,
      createdAt: nowIso,
    };
    setUnifiedSliceValue<ContractorQuickQuote[]>(
      branchId,
      'contractor_quick_quotes',
      (prev) => [quote, ...prev],
      [],
      'atrium_contractor_quick_quotes_v1'
    );
    void contractorService.upsertQuickQuote(quote);
    return quote.id;
  }

  if (category === 'logistics_delivery') {
    const wilayaLabel = sub.wilayaCode ? String(sub.wilayaCode).padStart(2, '0') : '';
    const shipment: LogisticsShipment = {
      id: makeId('shp'),
      accountId,
      businessId,
      branchId,
      staffId,
      trackingCode: sub.referenceCode,
      merchantName: extra.company || sub.customerName,
      crmPartyId: partyId,
      recipientName: sub.customerName,
      recipientPhone: sub.customerPhone || '',
      destinationWilaya: wilayaLabel,
      destinationAddress: sub.commune || '',
      codAmountDzd: sub.paymentMethod === 'cod' ? totalDzd : 0,
      shippingFeeDzd: deliveryFeeDzd,
      weightKg: 0,
      status: 'Created',
      deliveryMode: sub.deliveryMode === 'pickup' ? 'StopDesk' : 'HomeDelivery',
      createdAt: nowIso,
    };
    setUnifiedSliceValue<LogisticsShipment[]>(
      branchId,
      'logistics_shipments',
      (prev) => [shipment, ...prev],
      [],
      'atrium_logistics_shipments_v1'
    );
    void logisticsService.upsertShipment(shipment);
    // Wire public parcel tracking projection with required 4-digit phone verification
    void websiteService.pushParcelTrackingNow({
      businessId,
      trackingNumber: shipment.trackingCode,
      status: shipment.status,
      wilayaName: wilayaLabel,
      customerPhone: shipment.recipientPhone,
    });
    return shipment.id;
  }

  if (category === 'agriculture_farming') {
    const ticket: AgriWeighbridgeTicket = {
      id: makeId('agr'),
      accountId,
      businessId,
      branchId,
      staffId,
      ticketNumber: sub.referenceCode,
      buyerName: extra.company || sub.customerName,
      crmPartyId: partyId,
      truckPlate: extra.plateNumber || '',
      cropDesignation: itemsSummary || selectedCatalogTitle || sub.customerName,
      grossWeightKg: 0,
      truckTareKg: 0,
      crateCount: 0,
      crateUnitTareKg: 0,
      totalCrateTareKg: 0,
      netWeightKg: 0,
      netWeightQuintaux: 0,
      unitPriceDzdPerKg: 0,
      subtotalProduceDzd: subtotalDzd,
      paymentMethod: 'cash',
      timbreFiscalDzd: 0,
      totalAmountDzd: totalDzd,
      paidAmountDzd: 0,
      remainingDueDzd: totalDzd,
      date: today,
      destinationWholesaleMarket: sub.commune || '',
      createdAt: nowIso,
    };
    setUnifiedSliceValue<AgriWeighbridgeTicket[]>(
      branchId,
      'agri_tickets',
      (prev) => [ticket, ...prev],
      [],
      'atrium_agri_tickets_v1'
    );
    void agricultureService.upsertHarvestTicket(ticket, '');
    return ticket.id;
  }

  return null;
}
