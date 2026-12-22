import test, { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { resolveBatchSelection, formatBatchSelectionWarning, evaluateClassEnrollment, planWeekDuplication, prepareDepositReceiptPrint, isInspectionEditable, buildRealEstateInspectionShareText, buildScrapNcrArtifacts } from './step5Actions';
import { appendEduAttendanceChange, buildPersistedChairStation, clampPartialRefundItems, computeDrawerExpectedCentimes, computeElapsedMinutesFromIso, dedupeEduAttendanceRecords, evaluateMemberCheckIn, evaluateProvisionalZReportDrift, requiresVarianceManagerPin } from './step6Persistence';
import { clearPinLockoutsForTests, getPinLockStatus, issueActingStaffToken, recordFailedPinAttempt, verifyActingStaffToken } from '../server/actingStaffAuth';
import { checkCgnatRateLimit, createPublicSiteSubmission, listSubmissionsForSite, lookupCustomerTrackingStatus, renderDisabledOrSuspendedSiteHtml, renderPublishedPublicSiteHtml, resetPublicSiteStoreForTests, syncPublicSiteSnapshotToServer } from '../server/publicSiteEngine';
import { CATEGORY_WEBSITE_TEMPLATES, buildTaskDedupeKey, computeChecklistCompletionRate, computeNeutralTaskCounts, computeNextRecurrenceDate, escapeHtml, evaluateAutomationRuleWithSafetyValves, extractConfiguredSocialLinks, formatNotificationForExternalChannel, getCategoryWebsiteTemplate, normalizeSocialUrl, sanitizeCsvCell, sanitizePublicHref } from './categoryContextRegistry';
import { tasksService } from '../lib/supabase/services/tasksService';
import { buildCatalogFromErp, websiteService } from '../lib/supabase/services/websiteService';
import type { AutomationRule, Business, BusinessCategory, BusinessSiteRecord, Product, StaffMember } from '../types/index';

// --- Source: step5Actions.test.ts ---
describe("step5Actions.test.ts", () => {
describe('Step 5 Pure Action Helpers', () => {
  it('handles 0, 1000+, and deleted/missing selections cleanly with localized warnings', () => {
    const items = Array.from({ length: 1200 }, (_, i) => ({ id: `rec_${i}`, name: `R${i}` }));

    const empty = resolveBatchSelection([], items, (r) => r.id);
    assert.equal(empty.isEmpty, true);
    assert.equal(empty.selectedItems.length, 0);
    assert.equal(formatBatchSelectionWarning(empty, 'en'), null);

    const mixedIds = ['rec_0', 'deleted_999', 'rec_1', 'rec_0'];
    const mixed = resolveBatchSelection(mixedIds, items, (r) => r.id);
    assert.equal(mixed.selectedItems.length, 2);
    assert.deepEqual(mixed.missingIds, ['deleted_999']);
    assert.match(formatBatchSelectionWarning(mixed, 'fr') || '', /1 élément\(s\) introuvable\(s\)/);
    assert.match(formatBatchSelectionWarning(mixed, 'en') || '', /1 unavailable or deleted/);
    assert.match(formatBatchSelectionWarning(mixed, 'ar') || '', /تجاهل 1 سجل/);

    const capped = resolveBatchSelection(
      items.map((x) => x.id),
      items,
      (r) => r.id,
      1000
    );
    assert.equal(capped.selectedItems.length, 1000);
    assert.equal(capped.truncatedCount, 200);
    assert.match(formatBatchSelectionWarning(capped, 'en') || '', /200 additional item/);
    assert.match(formatBatchSelectionWarning(capped, 'fr') || '', /200 élément\(s\) supplémentaire/);
    assert.match(formatBatchSelectionWarning(capped, 'ar') || '', /200 سجل إضافي/);
  });

  it('enforces class enrollment capacity, waitlist, and duplicate prevention (3.4)', () => {
    const fullCheck = evaluateClassEnrollment({
      eventId: 'ev_1',
      memberId: 'mem_2',
      capacity: 10,
      enrolledCount: 10,
      existingEnrollments: [{ eventId: 'ev_1', memberId: 'mem_1', status: 'enrolled' }],
    });
    assert.equal(fullCheck.allowed, true);
    assert.equal(fullCheck.assignedStatus, 'waitlisted');
    assert.equal(fullCheck.nextEnrolledCount, 10);

    const openCheck = evaluateClassEnrollment({
      eventId: 'ev_1',
      memberId: 'mem_3',
      capacity: 10,
      enrolledCount: 7,
      existingEnrollments: [],
    });
    assert.equal(openCheck.allowed, true);
    assert.equal(openCheck.assignedStatus, 'enrolled');
    assert.equal(openCheck.nextEnrolledCount, 8);

    const dupCheck = evaluateClassEnrollment({
      eventId: 'ev_1',
      memberId: 'mem_1',
      capacity: 10,
      enrolledCount: 7,
      existingEnrollments: [{ eventId: 'ev_1', memberId: 'mem_1', status: 'enrolled' }],
    });
    assert.equal(dupCheck.allowed, false);
    assert.equal(dupCheck.errorCode, 'DUPLICATE_ENROLLMENT');
  });

  it('detects room/coach conflicts during schedule week duplication (3.6)', () => {
    const existing = [
      {
        id: 'ev_1',
        title: 'Boxe',
        trainerOrStaff: 'Coach Ali',
        roomOrArea: 'Ring A',
        dayOfWeek: 0,
        startTime: '18:00',
        endTime: '19:00',
        capacity: 15,
        enrolledCount: 8,
        category: 'Class',
      },
    ];

    const sameDayConflict = planWeekDuplication(existing, {
      dayOffset: 0,
      generateId: (_s, i) => `dup_${i}`,
    });
    assert.equal(sameDayConflict.created.length, 0);
    assert.equal(sameDayConflict.conflicts.length, 1);
    assert.equal(sameDayConflict.conflicts[0].reason, 'room_conflict');

    const nextDay = planWeekDuplication(existing, {
      dayOffset: 1,
      generateId: (_s, i) => `dup_${i}`,
    });
    assert.equal(nextDay.created.length, 1);
    assert.equal(nextDay.created[0].dayOfWeek, 1);
    assert.equal(nextDay.created[0].enrolledCount, 0);
  });

  it('assigns sequential deposit receipt number once and flags Duplicata on reprints (3.9)', () => {
    let seq = 41;
    const alloc = () => `RC-${++seq}`;

    const first = prepareDepositReceiptPrint(undefined, 0, alloc);
    assert.equal(first.depositReceiptNumber, 'RC-42');
    assert.equal(first.printedCount, 1);
    assert.equal(first.isDuplicate, false);

    const second = prepareDepositReceiptPrint(first.depositReceiptNumber, first.printedCount, alloc);
    assert.equal(second.depositReceiptNumber, 'RC-42');
    assert.equal(second.printedCount, 2);
    assert.equal(second.isDuplicate, true);
  });

  it('locks real estate inspections after validation and formats Arabic RTL share text without public URLs (3.10/3.11)', () => {
    assert.equal(isInspectionEditable({ isLocked: false }), true);
    assert.equal(isInspectionEditable({ isLocked: true }), false);

    const arText = buildRealEstateInspectionShareText(
      {
        propertyTitle: 'شقة حيدرة F4',
        inspectionDate: '2026-11-25',
        generalCondition: 'Bon',
        isLocked: true,
        keysDeliveredCount: 3,
      },
      'ar'
    );
    assert.match(arText, /محضر معاينة عقارية/);
    assert.match(arText, /مصادق ومقفل/);
    assert.doesNotMatch(arText, /https?:\/\//);
  });

  it('creates Scrapped QC + NCR with cmupAdjustmentHeld locked to true (3.12)', () => {
    const { qcRecord, ncrRecord } = buildScrapNcrArtifacts({
      ncrId: 'ncr_1',
      qcId: 'qc_1',
      ncrNumber: 'NCR-2026-0001',
      inspectionNumber: 'QC-2026-0001',
      accountId: 'acc_test',
      businessId: 'biz_test',
      branchId: 'br_test',
      staffId: 'stf_test',
      orderId: 'of_1',
      orderNumber: 'OF-001',
      batchLotNumber: 'LOT-A1',
      productName: 'Profilé Alu 4m',
      inspectorName: 'Karim QC',
      scrappedQuantity: 12,
      reason: 'Défaut anodisation',
      inspectionDate: '2026-11-25',
    });

    assert.equal(qcRecord.verdict, 'Scrapped');
    assert.equal(qcRecord.rejectedQuantity, 12);
    assert.equal(ncrRecord.disposition, 'Scrapped');
    assert.equal(ncrRecord.cmupAdjustmentHeld, true);
  });
});
});
// --- Source: step6Persistence.test.ts ---
describe("step6Persistence.test.ts", () => {
test('1.1 check-in guard blocks duplicate within 5 minutes unless override reason given', () => {
  const member = {
    id: 'm_1',
    status: 'Active' as const,
    expirationDate: '2027-01-01',
    remainingSessions: 8,
  };
  const recentLog = [
    {
      memberId: 'm_1',
      timestamp: '2026-11-26T10:00:00.000Z',
      accessStatus: 'Granted' as const,
    },
  ];

  const blocked = evaluateMemberCheckIn(member, recentLog, '2026-11-26T10:03:00.000Z');
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.duplicateBlocked, true);
  assert.equal(blocked.shouldDecrementSession, false);
  assert.equal(blocked.remainingSessionsAfter, 8);

  const overridden = evaluateMemberCheckIn(member, recentLog, '2026-11-26T10:03:00.000Z', {
    overrideReason: 'Re-entry verified by coach',
  });
  assert.equal(overridden.allowed, true);
  assert.equal(overridden.duplicateBlocked, false);
  assert.equal(overridden.shouldDecrementSession, true);
  assert.equal(overridden.remainingSessionsAfter, 7);
});

test('1.1 frozen or expired members do not decrement sessions unless expired override given', () => {
  const frozen = evaluateMemberCheckIn(
    { id: 'm_2', status: 'Frozen', expirationDate: '2027-01-01', remainingSessions: 5 },
    [],
    '2026-11-26T10:00:00.000Z'
  );
  assert.equal(frozen.allowed, false);
  assert.equal(frozen.accessStatus, 'Denied_Frozen');
  assert.equal(frozen.shouldDecrementSession, false);
  assert.equal(frozen.remainingSessionsAfter, 5);

  const expiredDenied = evaluateMemberCheckIn(
    { id: 'm_3', status: 'Expired', expirationDate: '2026-10-01', remainingSessions: 0 },
    [],
    '2026-11-26T10:00:00.000Z'
  );
  assert.equal(expiredDenied.allowed, false);
  assert.equal(expiredDenied.accessStatus, 'Denied_Expired');

  const expiredAllowed = evaluateMemberCheckIn(
    { id: 'm_3', status: 'Expired', expirationDate: '2026-10-01', remainingSessions: 0 },
    [],
    '2026-11-26T10:00:00.000Z',
    {
      allowExpiredOrQuotaOverride: true,
      overrideReason: 'Renewal payment promised at front desk',
    }
  );
  assert.equal(expiredAllowed.allowed, true);
  assert.equal(expiredAllowed.accessStatus, 'Warning_Expiring');
  assert.equal(expiredAllowed.shouldDecrementSession, false);
  assert.equal(expiredAllowed.remainingSessionsAfter, 0);
});

test('1.2 edu attendance deduplicates by (businessId, sessionId, studentId) and tracks change history', () => {
  const deduped = dedupeEduAttendanceRecords([
    {
      id: 'att_old',
      businessId: 'b1',
      tenantId: 't1',
      facilityId: 'br1',
      sessionId: 's1',
      cohortId: 'c1',
      studentId: 'st1',
      studentName: 'Amine',
      status: 'Present',
      recordedAt: '2026-11-26T08:00:00.000Z',
    },
    {
      id: 'att_new',
      businessId: 'b1',
      tenantId: 't1',
      facilityId: 'br1',
      sessionId: 's1',
      cohortId: 'c1',
      studentId: 'st1',
      studentName: 'Amine',
      status: 'Late',
      recordedAt: '2026-11-26T08:15:00.000Z',
    },
  ]);

  assert.equal(deduped.length, 1);
  assert.equal(deduped[0].id, 'att_new');
  assert.equal(deduped[0].status, 'Late');

  const history = appendEduAttendanceChange(
    deduped[0],
    'Excused',
    'staff_director',
    'Medical note',
    '2026-11-26T09:00:00.000Z'
  );
  assert.equal(history.length, 1);
  assert.equal(history[0].previousStatus, 'Late');
  assert.equal(history[0].newStatus, 'Excused');
});

test('1.3 salon chair station computes live elapsed minutes from ISO startedAt', () => {
  const nowMs = Date.parse('2026-11-26T11:30:00.000Z');
  assert.equal(computeElapsedMinutesFromIso('2026-11-26T10:45:00.000Z', nowMs), 45);
  const station = buildPersistedChairStation(
    {
      workstationId: 'ws_1',
      workstationName: 'Fauteuil 1',
      stage: 'in_progress',
      startTime: '2026-11-26T11:10:00.000Z',
    },
    nowMs
  );
  assert.equal(station.elapsedMinutes, 20);
});

test('1.4 POS cash drawer computes exact centimes, variance PIN rule & provisional Z drift', () => {
  const summary = computeDrawerExpectedCentimes({
    openingFloatCentimes: 1500000, // 15,000 DZD
    cashSalesCentimes: 850050, // 8,500.50 DZD
    cashMovements: [
      { direction: 'out', paymentMethod: 'Cash', amountCentimes: 120000 }, // 1,200 DZD
      { direction: 'in', paymentMethod: 'Cash', amountCentimes: 50000 }, // 500 DZD
      { direction: 'out', paymentMethod: 'Card', amountCentimes: 99900 }, // ignored (Card)
    ],
    cashRefundsCentimes: 30050, // 300.50 DZD
  });

  assert.equal(summary.expectedCashCentimes, 2250000); // 22,500.00 DZD
  assert.equal(requiresVarianceManagerPin(-60000, 50000), true);
  assert.equal(requiresVarianceManagerPin(-20000, 50000), false);
  assert.equal(requiresVarianceManagerPin(100000, 50000), false);

  const clean = evaluateProvisionalZReportDrift(
    {
      cashSalesCentimes: 850050,
      cardSalesCentimes: 200000,
      baridimobSalesCentimes: 0,
      refundsTotalCentimes: 30050,
    },
    {
      cashSalesCentimes: 850050,
      cardSalesCentimes: 200000,
      baridimobSalesCentimes: 0,
      refundsTotalCentimes: 30050,
    }
  );
  assert.equal(clean.driftDetected, false);
  assert.equal(clean.nextStatus, 'finalized');

  const drifted = evaluateProvisionalZReportDrift(
    {
      cashSalesCentimes: 850050,
      cardSalesCentimes: 200000,
      baridimobSalesCentimes: 0,
      refundsTotalCentimes: 30050,
    },
    {
      cashSalesCentimes: 950050,
      cardSalesCentimes: 200000,
      baridimobSalesCentimes: 0,
      refundsTotalCentimes: 30050,
    }
  );
  assert.equal(drifted.driftDetected, true);
  assert.equal(drifted.nextStatus, 'drift_flagged');
});

test('1.5 partial refund clamps quantities against prior refunds and skips service lines cleanly', () => {
  const sale = {
    id: 'sale_123456',
    items: [
      { productId: 'p1', productName: 'Eau', quantity: 4, unitPrice: 100, totalPrice: 400 },
      { productId: '', productName: 'Coupe Express (Service)', quantity: 1, unitPrice: 500, totalPrice: 500 },
    ],
  };

  const priorMovements = [
    {
      productId: 'p1',
      productName: 'Eau',
      type: 'Return' as const,
      quantity: 1,
      reason: 'Refund #123456: Opened bottle',
    },
  ];

  const attempt = clampPartialRefundItems(
    sale,
    [
      { productId: 'p1', productName: 'Eau', quantity: 5 },
      { productId: '', productName: 'Coupe Express (Service)', quantity: 1 },
    ],
    priorMovements
  );

  assert.equal(attempt.hasExceededRequest, true);
  assert.equal(attempt.validItems[0].quantity, 3);
  assert.equal(attempt.validItems[1].productId, '');
  assert.equal(attempt.isFullRefund, true);
});
});
// --- Source: tasksAndWebsites.test.ts ---
describe("tasksAndWebsites.test.ts", () => {
function setupMemoryStorage() {
  const store = new Map<string, string>();
  const mockStorage = {
    getItem(key: string) {
      return store.get(key) ?? null;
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
  (globalThis as any).localStorage = mockStorage;
  return mockStorage;
}

test('Acting-staff HMAC token issuance, 20-min expiry, tampering, and 5-attempt lockout', () => {
  clearPinLockoutsForTests();

  const now = 1_750_000_000_000;
  const { token, claims } = issueActingStaffToken({
    staffId: 'stf_cashier_1',
    staffName: 'Amine Counter',
    role: 'caissier',
    roleRank: 3,
    businessId: 'biz_shop_1',
    branchId: 'br_1',
    nowMs: now,
  });

  assert.ok(token.startsWith('AST1.'));
  assert.equal(claims.staffId, 'stf_cashier_1');

  const ok = verifyActingStaffToken(token, now + 60_000);
  assert.equal(ok.valid, true);
  assert.equal(ok.expired, false);
  assert.equal(ok.claims?.staffId, 'stf_cashier_1');

  // Tampered payload rejected
  const parts = token.split('.');
  const tampered = `${parts[0]}.${parts[1]}A.${parts[2]}`;
  const bad = verifyActingStaffToken(tampered, now + 60_000);
  assert.equal(bad.valid, false);
  assert.equal(bad.reason, 'INVALID_SIGNATURE');

  // Expired after 20 minutes
  const expired = verifyActingStaffToken(token, now + 21 * 60_000);
  assert.equal(expired.valid, false);
  assert.equal(expired.expired, true);

  // 5-attempt terminal lockout
  for (let i = 1; i <= 4; i++) {
    const attempt = recordFailedPinAttempt('biz_shop_1', 'pos_term_1', now + i * 1000);
    assert.equal(attempt.locked, false);
    assert.equal(attempt.remainingAttempts, 5 - i);
  }
  const fifth = recordFailedPinAttempt('biz_shop_1', 'pos_term_1', now + 5000);
  assert.equal(fifth.locked, true);
  assert.equal(fifth.remainingAttempts, 0);
  assert.ok(fifth.retryAfterSeconds > 0);

  const lockAfter16Min = getPinLockStatus('biz_shop_1', 'pos_term_1', now + 5000 + 16 * 60_000);
  assert.equal(lockAfter16Min.locked, false);
});

test('Tasks automation safety valves (dry-run, daily cap, kill switch, dedupeKey), auto-close, blocked reason, and 90d archiving', () => {
  setupMemoryStorage();

  const staff: StaffMember[] = [
    {
      id: 'stf_1',
      businessId: 'biz_task_1',
      fullName: 'Nadia Manager',
      role: 'manager',
      phone: '+213555000111',
      status: 'active',
      createdAt: new Date().toISOString(),
    } as unknown as StaffMember,
  ];

  const bundle = tasksService.loadWorkspace({
    accountId: 'acc_1',
    businessId: 'biz_task_1',
    branchId: 'br_1',
    category: 'pos_inventory',
    staff,
  });

  assert.ok(bundle.tasks.length > 0);
  assert.ok(bundle.automationRules.length > 0);

  // Blocked requires reason
  const firstTask = bundle.tasks[0];
  const blockedFail = tasksService.updateTaskStatus({
    taskId: firstTask.id,
    status: 'blocked',
    blockedReason: '   ',
  });
  assert.equal(blockedFail.ok, false);

  const blockedOk = tasksService.updateTaskStatus({
    taskId: firstTask.id,
    status: 'blocked',
    blockedReason: 'Waiting on supplier delivery slip',
  });
  assert.equal(blockedOk.ok, true);
  assert.equal(blockedOk.task?.status, 'blocked');

  // Deduplication check & domain auto-close
  const dedupeKey = buildTaskDedupeKey({
    triggerEvent: 'overdue_invoice',
    linkType: 'invoice',
    linkId: 'inv_99',
  });

  const c1 = tasksService.createTask({
    accountId: 'acc_1',
    businessId: 'biz_task_1',
    category: 'pos_inventory',
    title: 'Relancer facture FAC-099',
    kind: 'follow_up',
    priority: 'high',
    linkType: 'invoice',
    linkId: 'inv_99',
    dedupeKey,
  });
  assert.equal(c1.deduplicated, false);

  const c2 = tasksService.createTask({
    accountId: 'acc_1',
    businessId: 'biz_task_1',
    category: 'pos_inventory',
    title: 'Relancer facture FAC-099',
    kind: 'follow_up',
    priority: 'high',
    linkType: 'invoice',
    linkId: 'inv_99',
    dedupeKey,
  });
  assert.equal(c2.deduplicated, true);
  assert.equal(c2.task.id, c1.task.id);

  // Domain event auto-close resolves the open linked task
  const closedCount = tasksService.autoCloseTasksForLink({
    businessId: 'biz_task_1',
    linkType: 'invoice',
    linkId: 'inv_99',
    resolutionSource: 'invoice_paid',
  });
  assert.equal(closedCount, 1);

  // Safety valves: Dry-Run, Kill Switch, Daily Cap
  const rule: AutomationRule = {
    id: 'rule_sv_1',
    accountId: 'acc_1',
    businessId: 'biz_task_1',
    context: 'pos_inventory',
    triggerEvent: 'low_stock_alert',
    name: 'Stock bas',
    isEnabled: true,
    dryRun: true,
    dailyCap: 2,
    runsToday: 0,
    lastResetDate: '2026-12-03',
    killSwitched: false,
    ruleConfig: { priority: 'normal', dueOffsetHours: 12, shiftMode: 'direct' },
    updatedAt: new Date().toISOString(),
  };

  const candidates = [
    { dedupeKey: 'k1', title: 'C1', linkType: 'pos_order' as const, linkId: 'p1' },
    { dedupeKey: 'k2', title: 'C2', linkType: 'pos_order' as const, linkId: 'p2' },
    { dedupeKey: 'k3', title: 'C3', linkType: 'pos_order' as const, linkId: 'p3' },
  ];

  const dryRes = evaluateAutomationRuleWithSafetyValves({
    rule,
    candidates,
    existingActiveTasks: [],
    now: new Date('2026-12-03T10:00:00Z'),
  });
  assert.equal(dryRes.mode, 'dry_run');
  assert.equal(dryRes.createdCount, 0);
  assert.equal(dryRes.eligible.length, 3);

  const liveRes = evaluateAutomationRuleWithSafetyValves({
    rule: { ...rule, dryRun: false },
    candidates,
    existingActiveTasks: [],
    now: new Date('2026-12-03T10:00:00Z'),
  });
  assert.equal(liveRes.mode, 'live');
  assert.equal(liveRes.eligible.length, 2);
  assert.equal(liveRes.remainingCap, 0);

  const killedRes = evaluateAutomationRuleWithSafetyValves({
    rule: { ...rule, dryRun: false, killSwitched: true },
    candidates,
    existingActiveTasks: [],
    now: new Date('2026-12-03T10:00:00Z'),
  });
  assert.equal(killedRes.mode, 'blocked_killswitch');
  assert.equal(killedRes.eligible.length, 0);

  // 90+ day archiving test
  const oldDone = tasksService.createTask({
    accountId: 'acc_1',
    businessId: 'biz_task_1',
    category: 'pos_inventory',
    title: 'Old completed check',
    kind: 'follow_up',
    priority: 'low',
  }).task;
  tasksService.updateTaskStatus({ taskId: oldDone.id, status: 'done' });
  const futureNow = new Date(Date.now() + 95 * 86_400_000);
  const archived = tasksService.archiveOldCompletedTasks('biz_task_1', futureNow);
  assert.ok(archived >= 1);
});

test('Africa/Algiers recurrence skips weekends & holidays, routine rate, and neutral counts only (no staff ranking)', () => {
  // 2026-07-02 is Thursday in Algiers; next day Friday 2026-07-03 (weekend) and Saturday 2026-07-04,
  // Sunday 2026-07-05 is Algerian Independence Day (07-05 holiday)!
  // So sun_thu skipping weekends (Fri/Sat) & holidays (07-05) should land on Monday 2026-07-06.
  const nextIso = computeNextRecurrenceDate({
    fromIso: '2026-07-02T09:00:00.000Z',
    intervalDays: 1,
    workweekMode: 'sun_thu',
    skipWeekends: true,
    skipHolidays: true,
  });
  assert.equal(nextIso.slice(0, 10), '2026-07-06');

  const rate = computeChecklistCompletionRate([
    {
      id: 't1',
      accountId: 'a',
      businessId: 'b',
      context: 'pos_inventory',
      title: 'Open',
      kind: 'routine_checklist',
      status: 'done',
      priority: 'normal',
      checklist: [
        { id: 'c1', taskId: 't1', label: 'A', done: true, sortOrder: 1 },
        { id: 'c2', taskId: 't1', label: 'B', done: true, sortOrder: 2 },
      ],
      assignees: [],
      comments: [],
      activity: [],
      evidenceUrls: [],
      shiftAssignmentMode: 'direct',
      requiresApproval: false,
      version: 1,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
    {
      id: 't2',
      accountId: 'a',
      businessId: 'b',
      context: 'pos_inventory',
      title: 'Close',
      kind: 'routine_checklist',
      status: 'todo',
      priority: 'normal',
      checklist: [
        { id: 'c3', taskId: 't2', label: 'C', done: false, sortOrder: 1 },
      ],
      assignees: [],
      comments: [],
      activity: [],
      evidenceUrls: [],
      shiftAssignmentMode: 'direct',
      requiresApproval: false,
      version: 1,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
  ]);
  assert.equal(rate.totalRoutines, 2);
  assert.equal(rate.completedRoutines, 1);
  assert.equal(rate.completionRatePct, 67);

  const counts = computeNeutralTaskCounts([]);
  assert.deepEqual(Object.keys(counts).sort(), [
    'blocked',
    'completedToday',
    'dueToday',
    'open',
    'overdue',
    'reassignmentRequired',
    'waitingExternal',
  ]);
});

test('Medical/legal external notification redaction strips PHI and client identifiers', () => {
  const medSafe = formatNotificationForExternalChannel({
    category: 'medical_clinic',
    kind: 'task_assigned',
    title: 'Rappel Patient Karim Benali dossier diabète',
    body: 'Appeler Karim Benali (+213550123456) pour ordonnance.',
    lang: 'fr',
    channel: 'web_push',
  });
  assert.ok(!medSafe.body.includes('Karim'));
  assert.ok(!medSafe.body.includes('diabète'));

  const legalSafe = formatNotificationForExternalChannel({
    category: 'legal_accounting',
    kind: 'task_due_soon',
    title: 'Audience Tribunal Sidi Mhamed Affaire SARL XYZ',
    body: 'Préparer dossier client Confidentiel.',
    lang: 'en',
    channel: 'email',
  });
  assert.ok(!legalSafe.title.includes('SARL XYZ'));
});

test('Websites across all 16 verticals: live price/stock sync, Accept-only stock deduction, 503 disabled mode, CSV/XSS sanitization & source=website', async () => {
  setupMemoryStorage();
  resetPublicSiteStoreForTests();

  // Verify all 16 verticals resolve distinct templates & regulated light mode for medical/legal
  const allCategories = Object.keys(CATEGORY_WEBSITE_TEMPLATES) as BusinessCategory[];
  assert.equal(allCategories.length, 16);
  for (const cat of allCategories) {
    const tpl = getCategoryWebsiteTemplate(cat);
    assert.ok(tpl.templateKey.length > 0);
    assert.ok(tpl.heroTitleFr.length > 0);
    assert.ok(tpl.heroTitleAr.length > 0);
  }
  assert.equal(getCategoryWebsiteTemplate('medical_clinic').isRegulatedLight, true);
  assert.equal(getCategoryWebsiteTemplate('legal_accounting').isRegulatedLight, true);
  assert.equal(getCategoryWebsiteTemplate('pos_inventory', 'restaurant_menu').ctaLabelFr, 'Commander mon repas');

  // Build site for pos_inventory with live Product price & stock
  const biz: Business = {
    id: 'biz_pos_web',
    accountId: 'acc_1',
    name: 'Café & Boutique Casbah',
    displayName: 'Casbah Store',
    category: 'pos_inventory',
    phone: '+213555998877',
    address: 'Alger Centre',
    isActive: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  } as unknown as Business;

  const products: Product[] = [
    {
      id: 'prod_1',
      businessId: 'biz_pos_web',
      name: 'Café Moulu 250g',
      sku: 'CAF-250',
      category: 'Épicerie',
      price: { amount: 850, currency: 'DZD' },
      stockQuantity: 10,
      minStockThreshold: 2,
      active: true,
    } as unknown as Product,
  ];

  const site = websiteService.initializeOrLoadSiteFromBusiness({
    business: biz,
    source: { products, plans: [], services: [] },
  });

  // Update product price in ERP -> live resync updates catalog WITHOUT Publish
  products[0].price = { amount: 950, currency: 'DZD' };
  const resynced = websiteService.resyncLiveCatalogPricesAndStock(site.id, { products, plans: [], services: [] })!;
  assert.equal(resynced.catalogItems[0].priceCentimes, 95_000);

  const published = websiteService.publishSiteVersion({
    siteId: site.id,
    businessName: biz.displayName!,
  })!;
  syncPublicSiteSnapshotToServer(published);

  // SSR HTML escapes unsafe markup & never contains Law 18-07 compliance claims
  const html = renderPublishedPublicSiteHtml({
    site: published,
    lang: 'fr',
    originUrl: 'https://sites.atrium.dz',
  });
  assert.ok(html.includes('Café Moulu 250g'));
  assert.ok(!html.toLowerCase().includes('18-07'));
  assert.ok(html.includes('950'));

  // Public checkout recalculates live price (950 DZD * 2 = 1900 DZD) and leaves stockDeductedAt = null
  const catItemId = published.catalogItems[0].id;
  const subRes = createPublicSiteSubmission(published.slug, {
    customerName: 'Samir Client',
    customerPhone: '0550112233',
    wilayaCode: 16,
    deliveryMode: 'pickup',
    paymentMethod: 'cod',
    items: [{ catalogItemId: catItemId, quantity: 2 }],
    utmSource: 'instagram',
    consentGiven: true,
    idempotencyKey: 'idem_web_1',
  });
  assert.equal(subRes.ok, true);
  if (!subRes.ok) return;
  assert.equal(subRes.submission.computedSubtotalCentimes, 190_000);
  assert.equal(subRes.submission.stockDeductedAt, null);

  // Customer order lookup requires 4-digit phone verification to prevent enumeration
  const unverifiedTrack = lookupCustomerTrackingStatus(
    published.slug,
    subRes.submission.referenceCode
  );
  assert.equal(unverifiedTrack.found, false);

  const tracked = lookupCustomerTrackingStatus(
    published.slug,
    subRes.submission.referenceCode,
    '2233'
  );
  assert.equal(tracked.found, true);
  assert.equal(tracked.referenceCode, subRes.submission.referenceCode);

  // Staff Accept deducts stock once and only once
  await websiteService.fetchSubmissions(published.id);
  const allSubs = listSubmissionsForSite(published.id);
  assert.equal(allSubs.length, 1);

  let deductedTotal = 0;
  // Seed local submission store for websiteService transition check
  (globalThis as any).localStorage.setItem(
    'atrium_site_submissions_cache_v1',
    JSON.stringify(allSubs)
  );
  const accepted = await websiteService.transitionSubmissionStatus({
    siteId: published.id,
    submissionId: subRes.submission.id,
    nextStatus: 'confirmed',
    deductStockCallback: (lines) => {
      for (const l of lines) deductedTotal += l.quantity;
    },
  });
  assert.ok(accepted?.stockDeductedAt);
  assert.equal(deductedTotal, 2);

  // Converting carries source = 'website'
  const conv = websiteService.buildErpConversionTarget({
    category: 'pos_inventory',
    submission: accepted!,
  });
  assert.equal(conv.saleRecord?.source, 'website');
  assert.equal(conv.saleRecord?.siteSubmissionId, subRes.submission.id);

  // Disabling website returns HTTP 503 + noindex & blocks POST while keeping slug
  const disabled = websiteService.toggleSiteOnlineStatus(published.id)!;
  assert.equal(disabled.status, 'disabled');
  assert.equal(disabled.slug, published.slug);
  syncPublicSiteSnapshotToServer(disabled);

  const disabledRes = renderDisabledOrSuspendedSiteHtml({ site: disabled, lang: 'fr' });
  assert.equal(disabledRes.statusCode, 503);
  assert.ok(disabledRes.html.includes('noindex, nofollow'));
  const rejectedPost = createPublicSiteSubmission(disabled.slug, {
    customerName: 'Late Buyer',
    customerPhone: '0550112233',
  });
  assert.equal(rejectedPost.ok, false);
  if (!rejectedPost.ok) {
    assert.equal(rejectedPost.statusCode, 503);
  }

  // Formula-safe CSV export & XSS/href sanitization
  assert.equal(sanitizeCsvCell('=CMD("calc")'), '"\'=CMD(""calc"")"');
  assert.equal(escapeHtml('<script>alert(1)</script>'), '&lt;script&gt;alert(1)&lt;/script&gt;');
  assert.equal(sanitizePublicHref('javascript:alert(1)'), '#');
  assert.equal(sanitizePublicHref('https://example.dz/menu'), 'https://example.dz/menu');

  // CGNAT-safe sliding rate limit allows reasonable bursts and enforces cap
  for (let i = 0; i < 3; i++) {
    const rl = checkCgnatRateLimit({ ip: '41.100.1.2', userAgent: 'atrium-test', slug: 'x', maxRequests: 3 });
    assert.equal(rl.allowed, true);
  }
  const blockedRl = checkCgnatRateLimit({ ip: '41.100.1.2', userAgent: 'atrium-test', slug: 'x', maxRequests: 3 });
  assert.equal(blockedRl.allowed, false);

  // Ensure direct catalog builder picks up Product & stockQuantity properly
  const built: Partial<BusinessSiteRecord> = {
    catalogItems: buildCatalogFromErp({
      siteId: site.id,
      businessId: biz.id,
      category: 'pos_inventory',
      existingCatalog: [],
      source: { products, plans: [], services: [] },
    }),
  };
  assert.equal(built.catalogItems?.[0].stockQty, 10);

  // Verify all 16 templates have unique layoutVariant, kickers, catalog headings, and 3 highlights
  const seenVariants = new Set<string>();
  for (const cat of allCategories) {
    const tpl = getCategoryWebsiteTemplate(cat);
    assert.ok(!seenVariants.has(tpl.layoutVariant), `Duplicate layoutVariant for ${cat}`);
    seenVariants.add(tpl.layoutVariant);
    assert.ok(tpl.kickerFr.length > 0 && tpl.kickerAr.length > 0);
    assert.ok(tpl.catalogHeadingFr.length > 0 && tpl.catalogHeadingAr.length > 0);
    assert.equal(tpl.highlights.length, 3);
  }

  // Social link normalization & XSS prevention
  assert.equal(normalizeSocialUrl('tiktok', '@casbah.coffee'), 'https://tiktok.com/@casbah.coffee');
  assert.equal(normalizeSocialUrl('instagram', 'casbah_dz'), 'https://instagram.com/casbah_dz');
  assert.equal(normalizeSocialUrl('facebook', 'javascript:alert(1)'), undefined);
  const extractedSocials = extractConfiguredSocialLinks({
    tiktok: '@casbah.coffee',
    instagram: 'https://instagram.com/casbah_dz',
    facebook: 'facebook.com/casbah',
  });
  assert.equal(extractedSocials.length, 3);

  // Social links, search bar, interactive modal, click toast & Made by Atrium badge in SSR HTML
  const withSocials = websiteService.saveDraftAutosave(published.id, {
    settings: {
      socialLinks: {
        tiktok: '@casbah.coffee',
        instagram: 'https://instagram.com/casbah_dz',
      },
    },
  })!;
  const publishedWithSocials = websiteService.publishSiteVersion({
    siteId: withSocials.id,
    businessName: biz.displayName!,
  })!;
  const htmlWithSocialsFr = renderPublishedPublicSiteHtml({
    site: publishedWithSocials,
    lang: 'fr',
    originUrl: 'https://sites.atrium.dz',
  });
  assert.ok(htmlWithSocialsFr.includes('id="siteSearchInput"'));
  assert.ok(htmlWithSocialsFr.includes('id="itemDetailModal"'));
  assert.ok(htmlWithSocialsFr.includes('id="siteToast"'));
  assert.ok(htmlWithSocialsFr.includes('https://tiktok.com/@casbah.coffee'));
  assert.ok(htmlWithSocialsFr.includes('https://instagram.com/casbah_dz'));
  assert.ok(htmlWithSocialsFr.includes('PROPULSÉ PAR ATRIUM'));

  const htmlWithSocialsAr = renderPublishedPublicSiteHtml({
    site: publishedWithSocials,
    lang: 'ar',
    originUrl: 'https://sites.atrium.dz',
  });
  assert.ok(htmlWithSocialsAr.includes('بدعم من ATRIUM'));
});
});
