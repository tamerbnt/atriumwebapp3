import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDailySparkSeries,
  buildHourlyWeekdayMatrix,
  computeDeltaPercent,
  getPeriodRange,
  pickText,
  resolveChartState,
} from './common.ts';
import {
  selectAppointmentDashboard,
  selectEducationDashboard,
  selectFreelanceDashboard,
  selectMembershipDashboard,
  selectPosDashboard,
  selectProjectDashboard,
  selectTradingDashboard,
  selectVenueDashboard,
} from './coreVerticals.ts';
import {
  selectAgricultureDashboard,
  selectContractorDashboard,
  selectGarageDashboard,
  selectLegalDashboard,
  selectLogisticsDashboard,
  selectManufacturingDashboard,
  selectMedicalDashboard,
  selectRealEstateDashboard,
} from './specializedVerticals.ts';
import {
  DASHBOARD_HELP_TEXT,
  getDashboardHelpText,
  type DashboardCategoryHelpKey,
} from './dashboardHelpText.ts';
import {
  DASHBOARD_POD_TITLES,
  getDashboardPodTitle,
  type DashboardCategoryPodKey,
} from './dashboardPodTitles.ts';

const ANCHOR = new Date('2026-11-14T14:00:00');

test('common windowing, delta math, and resolveChartState handle empty & boundaries honestly', () => {
  const r7 = getPeriodRange('7d', ANCHOR);
  assert.equal(r7.days, 7);
  assert.ok(r7.endMs > r7.startMs);
  assert.ok(r7.prevEndMs < r7.startMs);

  assert.equal(computeDeltaPercent(120, 100), 20);
  assert.equal(computeDeltaPercent(80, 100), -20);
  assert.equal(computeDeltaPercent(50, 0), 100);
  assert.equal(computeDeltaPercent(0, 0), 0);

  assert.equal(resolveChartState(false, false, false), 'empty');
  assert.equal(resolveChartState(true, true, false), 'loading');
  assert.equal(resolveChartState(true, false, true), 'error');
  assert.equal(resolveChartState(true, false, false), 'ready');

  assert.equal(pickText('fr', 'A', 'B', 'C'), 'A');
  assert.equal(pickText('en', 'A', 'B', 'C'), 'B');
  assert.equal(pickText('ar', 'A', 'B', 'C'), 'C');

  const emptySpark = buildDailySparkSeries([], () => '', () => 0, '30d', 'fr', ANCHOR);
  assert.equal(emptySpark.currentTotal, 0);
  assert.equal(emptySpark.deltaPercent, 0);

  const emptyHeat = buildHourlyWeekdayMatrix([], () => undefined, 'en');
  assert.equal(emptyHeat.hasAny, false);
});

test('buildDailySparkSeries filters strictly by active timeframe (today vs 7d vs 30d vs year)', () => {
  const items = [
    { date: '2026-11-14', amount: 100 }, // today
    { date: '2026-11-10', amount: 250 }, // within 7d
    { date: '2026-10-25', amount: 400 }, // within 30d
    { date: '2026-03-01', amount: 1000 }, // within year
  ];
  const todayRes = buildDailySparkSeries(items, (x) => x.date, (x) => x.amount, 'today', 'fr', ANCHOR);
  const d7Res = buildDailySparkSeries(items, (x) => x.date, (x) => x.amount, '7d', 'fr', ANCHOR);
  const d30Res = buildDailySparkSeries(items, (x) => x.date, (x) => x.amount, '30d', 'fr', ANCHOR);
  const yearRes = buildDailySparkSeries(items, (x) => x.date, (x) => x.amount, 'year', 'fr', ANCHOR);

  assert.equal(todayRes.currentTotal, 100);
  assert.equal(d7Res.currentTotal, 350);
  assert.equal(d30Res.currentTotal, 750);
  assert.equal(yearRes.currentTotal, 1750);
});

test('all 8 core vertical selectors return honest zero/empty payloads on empty collections', () => {
  const mem = selectMembershipDashboard({ members: [], checkIns: [], sales: [], leads: [], period: '30d', language: 'fr', anchorDate: ANCHOR });
  assert.equal(mem.revenueTotal, 0);
  assert.equal(mem.funnelStages.length, 0);
  assert.equal(mem.cohorts.length, 0);
  assert.equal(mem.hasCheckIns, false);

  const apt = selectAppointmentDashboard({ appointments: [], services: [], staff: [], workstations: [], sales: [], period: '30d', language: 'en', anchorDate: ANCHOR });
  assert.equal(apt.totalRevenue, 0);
  assert.equal(apt.donutSegments.length, 0);
  assert.equal(apt.rankedStylists.length, 0);

  const pos = selectPosDashboard({ sales: [], products: [], period: '30d', language: 'ar', anchorDate: ANCHOR });
  assert.equal(pos.grossRevenue, 0);
  assert.equal(pos.waterfallSteps.length, 0);
  assert.equal(pos.treemapItems.length, 0);

  const proj = selectProjectDashboard({ projects: [], milestones: [], payrollBatches: [], expenses: [], period: '30d', language: 'fr', anchorDate: ANCHOR });
  assert.equal(proj.totalBudget, 0);
  assert.equal(proj.waterfallSteps.length, 0);
  assert.equal(proj.rankedProjects.length, 0);

  const venue = selectVenueDashboard({ units: [], bookings: [], deposits: [], period: '30d', language: 'fr', anchorDate: ANCHOR });
  assert.equal(venue.bookingRevenue, 0);
  assert.equal(venue.donutSegments.length, 0);

  const edu = selectEducationDashboard({ students: [], cohorts: [], attendance: [], grades: [], admissions: [], certificates: [], enrollments: [], period: '30d', language: 'en', anchorDate: ANCHOR });
  assert.equal(edu.tuitionCollected, 0);
  assert.equal(edu.gradeBins.length, 0);
  assert.equal(edu.funnelStages.length, 0);

  const fl = selectFreelanceDashboard({ clients: [], projects: [], timeLogs: [], invoices: [], proposals: [], expenses: [], period: '30d', language: 'fr', anchorDate: ANCHOR });
  assert.equal(fl.collectedRevenue, 0);
  assert.equal(fl.funnelStages.length, 0);

  const tr = selectTradingDashboard({ commercialDocs: [], purchaseDocs: [], b2bClients: [], warehouses: [], products: [], period: '30d', language: 'fr', anchorDate: ANCHOR });
  assert.equal(tr.b2bTurnover, 0);
  assert.equal(tr.waterfallSteps.length, 0);
  assert.equal(tr.treemapItems.length, 0);
});

test('all 8 specialized vertical selectors return honest zero/empty payloads on empty collections (no fake defaults)', () => {
  const med = selectMedicalDashboard({ practitioners: [], consultations: [], appointments: [], chifaClaims: [], consumables: [], labRecords: [], period: '30d', language: 'fr', anchorDate: ANCHOR });
  assert.equal(med.consultationRevenue, 0);
  assert.equal(med.radarAxes.length, 0);
  assert.equal(med.funnelStages.length, 0);

  const gar = selectGarageDashboard({ orders: [], bays: [], parts: [], fleets: [], invoices: [], period: '30d', language: 'en', anchorDate: ANCHOR });
  assert.equal(gar.workshopRevenue, 0);
  assert.equal(gar.totalBays, 0);
  assert.equal(gar.waterfallSteps.length, 0);

  const re = selectRealEstateDashboard({ properties: [], mandates: [], leases: [], quittances: [], visits: [], buyers: [], period: '30d', language: 'fr', anchorDate: ANCHOR });
  assert.equal(re.collectedTotal, 0);
  assert.equal(re.funnelStages.length, 0);

  const mfg = selectManufacturingDashboard({ orders: [], boms: [], materials: [], qcRecords: [], period: '30d', language: 'fr', anchorDate: ANCHOR });
  assert.equal(mfg.totalProduced, 0);
  assert.equal(mfg.radarAxes.length, 0);

  const leg = selectLegalDashboard({ matters: [], hearings: [], deadlines: [], notaryDeeds: [], escrowAccounts: [], cashReceipts: [], scfEntries: [], period: '30d', language: 'ar', anchorDate: ANCHOR });
  assert.equal(leg.collectedHonoraires, 0);
  assert.equal(leg.funnelStages.length, 0);

  const log = selectLogisticsDashboard({ shipments: [], discharges: [], remittances: [], period: '30d', language: 'fr', anchorDate: ANCHOR });
  assert.equal(log.codCollected, 0);
  assert.equal(log.weightBins.length, 0);

  const con = selectContractorDashboard({ projects: [], boqItems: [], dailyLogs: [], dgps: [], serviceOrders: [], concretePours: [], subcontractors: [], equipmentLogs: [], period: '30d', language: 'fr', anchorDate: ANCHOR });
  assert.equal(con.dgpCertifiedTotal, 0);
  assert.equal(con.waterfallSteps.length, 0);

  const agri = selectAgricultureDashboard({ parcels: [], cropCycles: [], treatmentLogs: [], pointages: [], dairyCows: [], milkingRecords: [], weighbridgeTickets: [], period: '30d', language: 'fr', anchorDate: ANCHOR });
  assert.equal(agri.harvestKgTotal, 0);
  assert.equal(agri.radarAxes.length, 0);
});

test('selectProjectDashboard ranks projects strictly by descending targetGrossMarginPercent and computes real waterfall', () => {
  const res = selectProjectDashboard({
    projects: [
      { id: 'p1', title: 'Alpha', targetGrossMarginPercent: 18, budgetCapDzd: 100000, createdAt: '2026-11-10' },
      { id: 'p2', title: 'Beta', targetGrossMarginPercent: 42, budgetCapDzd: 200000, createdAt: '2026-11-11' },
      { id: 'p3', title: 'Gamma', targetGrossMarginPercent: 27, budgetCapDzd: 150000, createdAt: '2026-11-12' },
    ] as any,
    milestones: [
      { id: 'm1', isCompleted: true },
      { id: 'm2', isCompleted: false },
    ] as any,
    payrollBatches: [{ id: 'b1', projectId: 'p2', totalAmountDzd: 50000, status: 'pending_direction_approval', createdAt: '2026-11-12' }] as any,
    expenses: [{ id: 'e1', projectId: 'p1', amountDzd: 25000, status: 'approved', createdAt: '2026-11-12' }] as any,
    period: '30d',
    language: 'en',
    anchorDate: ANCHOR,
  });

  assert.deepEqual(
    res.rankedProjects.map((r) => r.id),
    ['p2', 'p3', 'p1']
  );
  assert.equal(res.pendingApprovals, 1);
  assert.equal(res.totalBudget, 450000);
  assert.equal(res.waterfallSteps[0].value, 450000);
  assert.equal(res.waterfallSteps[3].value, 375000);
});

test('per-card cardFilters act independently across core vertical selectors', () => {
  const mem = selectMembershipDashboard({
    members: [
      { id: 'm1', status: 'Active', startDate: '2026-10-01', expirationDate: '2026-11-20' },
      { id: 'm2', status: 'Expired', startDate: '2026-08-01', expirationDate: '2026-09-01' },
      { id: 'm3', status: 'Frozen', startDate: '2026-09-01', expirationDate: '2026-12-15' },
    ] as any,
    checkIns: [{ id: 'c1', timestamp: '2026-11-14T13:30:00' }] as any,
    sales: [
      { id: 's1', totalAmount: 5000, createdAt: '2026-11-14', status: 'Paid', items: [] },
      { id: 's2', totalAmount: 12000, createdAt: '2026-10-25', status: 'Paid', items: [] },
    ] as any,
    leads: [{ id: 'l1', status: 'Pending', createdAt: '2026-11-10' }] as any,
    period: '30d',
    language: 'fr',
    anchorDate: ANCHOR,
    cardFilters: { revenue: 'today', risk: 'expiring' },
  });
  assert.equal(mem.revenueTotal, 5000);
  assert.equal(mem.churnRiskCount, 1);
  assert.equal(mem.funnelStages[0].value, 1);

  const memAll = selectMembershipDashboard({
    members: [
      { id: 'm1', status: 'Active', startDate: '2026-10-01', expirationDate: '2026-11-20' },
      { id: 'm2', status: 'Expired', startDate: '2026-08-01', expirationDate: '2026-09-01' },
      { id: 'm3', status: 'Frozen', startDate: '2026-09-01', expirationDate: '2026-12-15' },
    ] as any,
    checkIns: [],
    sales: [
      { id: 's1', totalAmount: 5000, createdAt: '2026-11-14', status: 'Paid', items: [] },
      { id: 's2', totalAmount: 12000, createdAt: '2026-10-25', status: 'Paid', items: [] },
    ] as any,
    leads: [],
    period: '30d',
    language: 'fr',
    anchorDate: ANCHOR,
    cardFilters: { revenue: '30d', risk: 'inactive' },
  });
  assert.equal(memAll.revenueTotal, 17000);
  assert.equal(memAll.churnRiskCount, 2);

  const posCost = selectPosDashboard({
    sales: [],
    products: [{ id: 'p1', category: 'Boissons', stockQuantity: 10, costPrice: 100, price: { amount: 180 } }] as any,
    period: '30d',
    language: 'fr',
    anchorDate: ANCHOR,
    cardFilters: { treemap: 'cost' },
  });
  const posRetail = selectPosDashboard({
    sales: [],
    products: [{ id: 'p1', category: 'Boissons', stockQuantity: 10, costPrice: 100, price: { amount: 180 } }] as any,
    period: '30d',
    language: 'fr',
    anchorDate: ANCHOR,
    cardFilters: { treemap: 'retail' },
  });
  assert.equal(posCost.treemapItems[0].value, 1000);
  assert.equal(posRetail.treemapItems[0].value, 1800);

  const tradingWatch = selectTradingDashboard({
    commercialDocs: [],
    purchaseDocs: [],
    b2bClients: [
      { id: 'c1', companyName: 'Healthy Co', creditLimit: 100000, outstandingBalance: 20000 },
      { id: 'c2', companyName: 'Watch Co', creditLimit: 100000, outstandingBalance: 90000 },
    ] as any,
    warehouses: [],
    products: [],
    period: '30d',
    language: 'en',
    anchorDate: ANCHOR,
    cardFilters: { bubble: 'watch' },
  });
  assert.deepEqual(tradingWatch.bubblePoints.map((p) => p.id), ['c2']);
});

test('per-card cardFilters and real spark/area series work accurately across specialized vertical selectors', () => {
  const reSale = selectRealEstateDashboard({
    properties: [
      { id: 'pr1', title: 'Villa', listingType: 'Sale', propertyType: 'Villa', surfaceM2: 300, priceDzd: 50000000, roomsCount: 6 },
      { id: 'pr2', title: 'Studio', listingType: 'Rental', propertyType: 'Appartement', surfaceM2: 45, priceDzd: 45000, roomsCount: 1 },
    ] as any,
    mandates: [],
    leases: [],
    quittances: [],
    visits: [],
    buyers: [],
    period: '30d',
    language: 'fr',
    anchorDate: ANCHOR,
    cardFilters: { bubble: 'Sale', donut: 'Rental' },
  });
  assert.deepEqual(reSale.bubblePoints.map((b) => b.id), ['pr1']);
  assert.deepEqual(reSale.donutSegments.map((d) => d.label), ['Appartement']);

  const logRes = selectLogisticsDashboard({
    shipments: [
      { id: 's1', createdAt: '2026-11-14', status: 'Delivered', codAmountDzd: 4500, destinationWilaya: 'Alger', weightKg: 1.5 },
      { id: 's2', createdAt: '2026-11-14', status: 'Returned', codAmountDzd: 0, destinationWilaya: 'Oran', weightKg: 2.0 },
    ] as any,
    discharges: [],
    remittances: [],
    period: '7d',
    language: 'fr',
    anchorDate: ANCHOR,
    cardFilters: { returns: '7d' },
  });
  assert.equal(logRes.returnedCount, 1);
  assert.equal(logRes.returnRate, 50);
  assert.ok(logRes.returnSpark.length > 0);

  const agri = selectAgricultureDashboard({
    parcels: [{ id: 'p1', name: 'Nord', surfaceHectares: 12, anrhAnnualQuotaM3: 1000, anrhConsumedM3: 850 }] as any,
    cropCycles: [{ id: 'c1', parcelId: 'p1', cropName: 'Blé', variety: 'Dur', currentPhase: 'treatment_locked', projectedYieldQtx: 50, actualYieldQtx: 40 }] as any,
    treatmentLogs: [],
    pointages: [],
    dairyCows: [
      { id: 'cow1', isInWithholdingLockout: true, reproStatus: 'Active' },
      { id: 'cow2', isInWithholdingLockout: false, reproStatus: 'Active' },
    ] as any,
    milkingRecords: [{ id: 'mk1', sessionDate: '2026-11-14', conformingLiters: 180 }] as any,
    weighbridgeTickets: [{ id: 'wb1', date: '2026-11-14', netWeightKg: 2400 }] as any,
    period: '7d',
    language: 'fr',
    anchorDate: ANCHOR,
    cardFilters: { trend: 'milk', treemap: 'water', bullets: 'high' },
  });
  assert.equal(agri.lockedParcels, 1);
  assert.equal(agri.quarantinedCows, 1);
  assert.equal(agri.totalMilkLiters, 180);
  assert.equal(agri.treemapItems[0].value, 850);
  assert.equal(agri.waterBullets.length, 1);
  assert.ok(agri.areaPoints.some((pt) => pt.value === 180));
});

test('DASHBOARD_HELP_TEXT covers all 16 business categories in fr, en, and ar with non-empty unique copy', () => {
  const expectedCategories: DashboardCategoryHelpKey[] = [
    'membership',
    'medical',
    'pos',
    'project',
    'agriculture',
    'appointment',
    'contractor',
    'education',
    'freelance',
    'garage',
    'legal',
    'logistics',
    'manufacturing',
    'realestate',
    'trading',
    'venue',
  ];

  assert.deepEqual(Object.keys(DASHBOARD_HELP_TEXT).sort(), [...expectedCategories].sort());

  for (const category of expectedCategories) {
    const cards = DASHBOARD_HELP_TEXT[category];
    const cardKeys = Object.keys(cards);
    assert.ok(cardKeys.length >= 7, `Category ${category} should have >= 7 help entries`);

    for (const cardKey of cardKeys) {
      for (const lang of ['fr', 'en', 'ar'] as const) {
        const text = getDashboardHelpText(category, cardKey, lang);
        assert.ok(text.trim().length > 25, `${category}.${cardKey}.${lang} is too short or empty`);
        assert.ok(!/todo|lorem|placeholder/i.test(text), `${category}.${cardKey}.${lang} contains placeholder text`);
      }
    }
  }

  // Dynamic toggle variants must differ cleanly
  assert.notEqual(
    getDashboardHelpText('medical', 'queueWait', 'en'),
    getDashboardHelpText('medical', 'queueLowStock', 'en')
  );
  assert.notEqual(
    getDashboardHelpText('agriculture', 'darParcels', 'fr'),
    getDashboardHelpText('agriculture', 'darHerd', 'fr')
  );
  assert.notEqual(
    getDashboardHelpText('contractor', 'retentionHeld', 'ar'),
    getDashboardHelpText('contractor', 'retentionStops', 'ar')
  );
  assert.notEqual(
    getDashboardHelpText('garage', 'alertsBlocked', 'en'),
    getDashboardHelpText('garage', 'alertsParts', 'en')
  );
  assert.notEqual(
    getDashboardHelpText('realestate', 'arrearsDebt', 'fr'),
    getDashboardHelpText('realestate', 'arrearsMandates', 'fr')
  );

  // Unknown key returns empty string safely
  assert.equal(getDashboardHelpText('membership', 'nonexistent_key', 'fr'), '');
});

test('DASHBOARD_POD_TITLES covers all 16 business categories with 2-3 concise trilingual pod titles', () => {
  const expectedCategories: DashboardCategoryPodKey[] = [
    'membership',
    'medical',
    'pos',
    'project',
    'agriculture',
    'appointment',
    'contractor',
    'education',
    'freelance',
    'garage',
    'legal',
    'logistics',
    'manufacturing',
    'realestate',
    'trading',
    'venue',
  ];

  assert.deepEqual(Object.keys(DASHBOARD_POD_TITLES).sort(), [...expectedCategories].sort());

  for (const category of expectedCategories) {
    const pods = DASHBOARD_POD_TITLES[category];
    const podKeys = Object.keys(pods);
    assert.ok(
      podKeys.length >= 2 && podKeys.length <= 3,
      `Category ${category} should define 2 to 3 pods (got ${podKeys.length})`
    );

    for (const podKey of podKeys) {
      for (const lang of ['fr', 'en', 'ar'] as const) {
        const title = getDashboardPodTitle(category, podKey as keyof typeof pods, lang);
        assert.ok(title.trim().length >= 8, `${category}.${podKey}.${lang} pod title is too short`);
        assert.ok(!/todo|lorem|placeholder/i.test(title), `${category}.${podKey}.${lang} contains placeholder text`);
      }
    }
  }

  assert.equal(getDashboardPodTitle('membership', 'nonexistent_pod' as any, 'fr'), '');
});

test('selectMembershipDashboard aggregates unified revenue without double-counting and excludes voided/refunded records', () => {
  const res = selectMembershipDashboard({
    members: [
      { id: 'm1', status: 'Active', startDate: '2026-11-01', expirationDate: '2026-12-20' },
    ] as any,
    checkIns: [],
    sales: [
      // Valid partial-refunded POS sale: 2000 gross, 1 of 2 returned -> 1000 net
      {
        id: 'sale_1',
        totalAmount: 2000,
        createdAt: '2026-11-14T09:00:00Z',
        status: 'Completed',
        items: [{ productId: 'p1', productName: 'Protein Shake', quantity: 2, unitPrice: 1000, totalPrice: 2000 }],
        refundedItems: [{ productId: 'p1', productName: 'Protein Shake', quantity: 1 }],
      },
      // Fully refunded POS sale -> 0
      {
        id: 'sale_void',
        totalAmount: 5000,
        createdAt: '2026-11-14T09:30:00Z',
        status: 'Refunded',
        items: [],
      },
    ] as any,
    unifiedPayments: [
      // Subscription payment (counted: 8000)
      {
        id: 'pay_sub_1',
        sourceVertical: 'membership_session',
        paymentDate: '2026-11-14',
        amountCentimes: 800000,
        direction: 'inflow',
        status: 'posted',
        notes: 'Cotisation Mensuelle',
        idempotencyKey: 'mem_enroll_m1',
      },
      // Duplicate POS payment mirror (excluded)
      {
        id: 'pay_pos_dup',
        sourceVertical: 'membership_session',
        paymentDate: '2026-11-14',
        amountCentimes: 200000,
        direction: 'inflow',
        status: 'posted',
        idempotencyKey: 'pos_sale:sale_1',
      },
      // Reversed payment + its refund outflow pair (both excluded so revenue doesn't drop double)
      {
        id: 'pay_rev_1',
        sourceVertical: 'membership_session',
        paymentDate: '2026-11-14',
        amountCentimes: 400000,
        direction: 'inflow',
        status: 'reversed',
        idempotencyKey: 'mem_rev_1',
      },
      {
        id: 'pay_rev_out',
        sourceVertical: 'membership_session',
        paymentDate: '2026-11-14',
        amountCentimes: 400000,
        direction: 'outflow',
        status: 'posted',
        idempotencyKey: 'refund_pay_rev_1',
      },
      // Walk-in payment covered via walkInTickets (excluded here to avoid double counting)
      {
        id: 'pay_walkin_1',
        sourceVertical: 'membership_session',
        paymentDate: '2026-11-14',
        amountCentimes: 110000,
        direction: 'inflow',
        status: 'posted',
        idempotencyKey: 'walkin_t1',
      },
      // Court payment mirror covered via court_pay_ booking
      {
        id: 'pay_court_1',
        sourceVertical: 'membership_session',
        paymentDate: '2026-11-14',
        amountCentimes: 250000,
        direction: 'inflow',
        status: 'posted',
        idempotencyKey: 'court_pay_cb1',
      },
    ] as any,
    walkInTickets: [
      // Issued pass (counted: 1000 + 100 timbre = 1100)
      { id: 't1', amountDzd: 1000, timbreFiscalDzd: 100, status: 'issued', issuedAt: '2026-11-14T10:00:00Z' },
      // Voided pass (excluded)
      { id: 't2', amountDzd: 1000, timbreFiscalDzd: 0, status: 'voided', issuedAt: '2026-11-14T11:00:00Z' },
    ] as any,
    rentableUnits: [
      { id: 'court_1', name: 'Padel Court A', category: 'court' },
    ] as any,
    rentalBookings: [
      // Completed paid court booking (counted: 2500)
      { id: 'cb1', unitId: 'court_1', status: 'Completed', paidAmount: 2500, totalAmount: 2500, startDate: '2026-11-14' },
      // Cancelled booking (excluded)
      { id: 'cb2', unitId: 'court_1', status: 'Cancelled', paidAmount: 2500, totalAmount: 2500, startDate: '2026-11-14' },
    ] as any,
    leads: [],
    period: '30d',
    language: 'en',
    anchorDate: ANCHOR,
  });

  // 1000 (POS net) + 8000 (Subscription) + 1100 (Walk-in) + 2500 (Court) = 12,600
  assert.equal(res.revenueTotal, 12600);
  assert.equal(res.hasSales, true);
});



