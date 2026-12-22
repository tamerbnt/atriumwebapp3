import { describe, it, expect, beforeEach, vi } from 'vitest';
import { computeAppointmentFinanceMetrics } from '../appointmentMetrics';
import type { Appointment, StylistPayout, PMProject, PMExpense, PMMission, PMAttendance, PMPayrollBatch } from '../../types/index';
import { inspectBatFileBytes } from '../batMetadata';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MandateModal } from '../../components/screens/realestate/MandateModal';
import { CacobatphDossierModal } from '../../components/screens/contractor/CacobatphDossierModal';
import { PosFinanceView } from '../../components/screens/pos/PosFinanceView';
import { PosRegisterView } from '../../components/screens/pos/PosRegisterView';
import { MembershipFinanceView } from '../../components/screens/membership/MembershipFinanceView';
import { TradingRepCommissionsPanel } from '../../components/screens/trading/TradingRepCommissionsPanel';
import { EducationTimetableView } from '../../components/screens/education/EducationTimetableView';
import { computeOrderActualVsStandardCosting } from '../manufacturingDepth';
import { atriumActions, setLanguageAction } from '../../services/store';
import type { ManufacturingOrder, WorkstationSessionLog } from '../../types';
import { CENTIMES_PER_DZD, HALF_AWAY_FROM_ZERO, MONEY_ROUNDING_MODE, roundHalfAwayFromZero, dzdToCentimes, centimesToDzd, addCentimes, subtractCentimes, multiplyCentimes, percentOfCentimes, allocateCentimesProRata, formatCentimes } from '../money';
import { computeAvailableAuditYears, computeDirectionFinancialAudit, computeSuperviseurSlaSummary } from '../projectMetrics';

vi.mock('react-dom', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-dom')>();
  return {
    ...actual,
    createPortal: (node: React.ReactNode) => node,
  };
});

// --- Source: appointmentMetrics.test.ts ---
describe("appointmentMetrics.test.ts", () => {
describe('computeAppointmentFinanceMetrics (4.1)', () => {
  it('starts cash, BaridiMob, and CIB totals strictly at 0 when no paid appointments exist', () => {
    const res = computeAppointmentFinanceMetrics([], [], () => 'Main');
    expect(res.cash).toBe(0);
    expect(res.baridiMob).toBe(0);
    expect(res.cib).toBe(0);
    expect(res.netSalonProfit).toBe(0);
  });

  it('aggregates only paid appointments by payment channel and ignores unpaid appointments', () => {
    const appointments = [
      { id: '1', price: 3500, isPaid: true, paymentMethod: 'Cash' },
      { id: '2', price: 4200, isPaid: true, paymentMethod: 'BaridiMob' },
      { id: '3', price: 6000, isPaid: true, paymentMethod: 'CIB' },
      { id: '4', price: 9900, isPaid: false, paymentMethod: 'Cash' },
    ] as unknown as Appointment[];

    const payouts = [
      {
        id: 'p1',
        totalServiceRevenue: 20000,
        retailSalesRevenue: 5000,
        totalPayout: 8000,
        status: 'Paid',
      },
    ] as unknown as StylistPayout[];

    const res = computeAppointmentFinanceMetrics(payouts, appointments, () => 'Alger Centre');
    expect(res.cash).toBe(3500);
    expect(res.baridiMob).toBe(4200);
    expect(res.cib).toBe(6000);
    expect(res.netSalonProfit).toBe(17000);
    expect(res.paidCount).toBe(1);
    expect(res.branchOptionsWithCounts).toEqual([{ value: 'Alger Centre', label: 'Alger Centre', count: 1 }]);
  });
});
});
// --- Source: batMetadata.test.ts ---
describe("batMetadata.test.ts", () => {
function makeChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(8 + data.length + 4);
  const len = data.length >>> 0;
  out[0] = (len >>> 24) & 0xff;
  out[1] = (len >>> 16) & 0xff;
  out[2] = (len >>> 8) & 0xff;
  out[3] = len & 0xff;
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  return out;
}

function makePngBytes(width: number, height: number, dpi?: number): Uint8Array {
  const sig = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = new Uint8Array(13);
  ihdr[0] = (width >>> 24) & 0xff;
  ihdr[1] = (width >>> 16) & 0xff;
  ihdr[2] = (width >>> 8) & 0xff;
  ihdr[3] = width & 0xff;
  ihdr[4] = (height >>> 24) & 0xff;
  ihdr[5] = (height >>> 16) & 0xff;
  ihdr[6] = (height >>> 8) & 0xff;
  ihdr[7] = height & 0xff;
  ihdr[8] = 8;
  ihdr[9] = 2;
  const chunks: Uint8Array[] = [sig, makeChunk('IHDR', ihdr)];

  if (dpi && dpi > 0) {
    const ppu = Math.round(dpi / 0.0254);
    const phys = new Uint8Array(9);
    phys[0] = (ppu >>> 24) & 0xff;
    phys[1] = (ppu >>> 16) & 0xff;
    phys[2] = (ppu >>> 8) & 0xff;
    phys[3] = ppu & 0xff;
    phys[4] = phys[0];
    phys[5] = phys[1];
    phys[6] = phys[2];
    phys[7] = phys[3];
    phys[8] = 1; // meters
    chunks.push(makeChunk('pHYs', phys));
  }

  chunks.push(makeChunk('IEND', new Uint8Array(0)));
  const total = chunks.reduce((s, c) => s + c.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

function makeTiffLeCmykBytes(width: number, height: number, dpi: number): Uint8Array {
  // Header (8 bytes) + IFD count (2) + 5 entries (60) + rational (8) = 78 bytes
  const buf = new Uint8Array(96);
  // Little-endian TIFF magic: II 42 0
  buf[0] = 0x49;
  buf[1] = 0x49;
  buf[2] = 0x2a;
  buf[3] = 0x00;
  buf[4] = 8; // IFD offset = 8

  // 5 IFD entries
  buf[8] = 5;
  const writeEntry = (idx: number, tag: number, type: number, count: number, value: number) => {
    const o = 10 + idx * 12;
    buf[o] = tag & 0xff;
    buf[o + 1] = (tag >>> 8) & 0xff;
    buf[o + 2] = type & 0xff;
    buf[o + 3] = (type >>> 8) & 0xff;
    buf[o + 4] = count & 0xff;
    buf[o + 5] = (count >>> 8) & 0xff;
    buf[o + 6] = (count >>> 16) & 0xff;
    buf[o + 7] = (count >>> 24) & 0xff;
    buf[o + 8] = value & 0xff;
    buf[o + 9] = (value >>> 8) & 0xff;
    buf[o + 10] = (value >>> 16) & 0xff;
    buf[o + 11] = (value >>> 24) & 0xff;
  };

  const ratOffset = 72;
  writeEntry(0, 256, 4, 1, width); // ImageWidth
  writeEntry(1, 257, 4, 1, height); // ImageLength
  writeEntry(2, 262, 3, 1, 5); // PhotometricInterpretation = 5 (CMYK)
  writeEntry(3, 296, 3, 1, 2); // ResolutionUnit = 2 (inches)
  writeEntry(4, 282, 5, 1, ratOffset); // XResolution RATIONAL

  // Rational: dpi / 1
  buf[ratOffset] = dpi & 0xff;
  buf[ratOffset + 1] = (dpi >>> 8) & 0xff;
  buf[ratOffset + 4] = 1;
  return buf;
}

describe('batMetadata.ts — binary BAT header inspection without fabricated defaults', () => {
  it('reads PNG dimensions and DPI from IHDR/pHYs and marks bleed unreadable', () => {
    const png = makePngBytes(1920, 1080, 300);
    const meta = inspectBatFileBytes('flyer.png', png);
    expect(meta.fileFormat).toBe('png');
    expect(meta.widthPx).toBe(1920);
    expect(meta.heightPx).toBe(1080);
    expect(meta.colorSpace).toBe('RVB');
    expect(meta.resolutionDpi).toBe(300);
    expect(meta.hasBleedIncluded).toBeNull();
    expect(meta.metadataStatus).toBe('manual / unverified');
    expect(meta.unreadableFields).toEqual(['bleed']);
  });

  it('never fabricates DPI on PNG missing pHYs chunk', () => {
    const png = makePngBytes(800, 600);
    const meta = inspectBatFileBytes('web-banner.png', png);
    expect(meta.widthPx).toBe(800);
    expect(meta.heightPx).toBe(600);
    expect(meta.resolutionDpi).toBeNull();
    expect(meta.metadataStatus).toBe('manual / unverified');
    expect(meta.unreadableFields).toContain('resolutionDpi');
  });

  it('reads TIFF CMYK colorspace and resolution without inventing bleed', () => {
    const tiff = makeTiffLeCmykBytes(2480, 3508, 300);
    const meta = inspectBatFileBytes('packaging.tif', tiff);
    expect(meta.fileFormat).toBe('tiff');
    expect(meta.widthPx).toBe(2480);
    expect(meta.heightPx).toBe(3508);
    expect(meta.colorSpace).toBe('CMJN');
    expect(meta.resolutionDpi).toBe(300);
    expect(meta.hasBleedIncluded).toBeNull();
    expect(meta.metadataStatus).toBe('manual / unverified');
  });

  it('detects DeviceCMYK and BleedBox in PDF bytes and keeps DPI null', () => {
    const pdfText = '%PDF-1.7\n1 0 obj << /ColorSpace /DeviceCMYK /BleedBox [0 0 600 850] >> endobj';
    const bytes = new TextEncoder().encode(pdfText);
    const meta = inspectBatFileBytes('catalogue.pdf', bytes);
    expect(meta.fileFormat).toBe('pdf');
    expect(meta.colorSpace).toBe('CMJN');
    expect(meta.hasBleedIncluded).toBe(true);
    expect(meta.resolutionDpi).toBeNull();
    expect(meta.metadataStatus).toBe('manual / unverified');
    expect(meta.unreadableFields).toEqual(['resolutionDpi']);
  });

  it('falls back safely to manual / unverified with null fields on corrupt or empty binary', () => {
    const meta = inspectBatFileBytes('corrupt.psd', new Uint8Array([0x00, 0xff, 0x12]));
    expect(meta.fileFormat).toBe('psd');
    expect(meta.colorSpace).toBeNull();
    expect(meta.resolutionDpi).toBeNull();
    expect(meta.hasBleedIncluded).toBeNull();
    expect(meta.widthPx).toBeNull();
    expect(meta.heightPx).toBeNull();
    expect(meta.metadataStatus).toBe('manual / unverified');
    expect(meta.unreadableFields).toEqual(['colorSpace', 'resolutionDpi', 'bleed']);
  });
});
});
// --- Source: formDefaultsRemoval.test.tsx ---
describe("formDefaultsRemoval.test.tsx", () => {
describe('Stage 1 Item 4 — Hardcoded Financial & Form Defaults Removal (4.11)', () => {
  beforeEach(() => {
    atriumActions.resetAllData();
    setLanguageAction('fr');
  });

  it('MandateModal opens with empty asking price, Daira, and CNI issue date when no property is selected', () => {
    const html = renderToStaticMarkup(
      <MandateModal
        isOpen={true}
        onClose={() => {}}
        properties={[]}
        existingMandates={[]}
        onSave={() => {}}
      />
    );
    expect(html).not.toContain('15000000');
    expect(html).not.toContain('14250000');
    expect(html).not.toContain('2021-05-10');
    expect(html).not.toContain('value="Alger"');
  });

  it('CacobatphDossierModal opens with empty ONM bulletin, weather condition, and CACOBATPH center', () => {
    const html = renderToStaticMarkup(<CacobatphDossierModal isOpen={true} onClose={() => {}} />);
    expect(html).not.toContain('ONM-METEO-DZ-2026-8841');
    expect(html).not.toContain('Pluvieux');
    expect(html).not.toContain('Agence Régionale Alger Centre');
  });

  it('PosRegisterView and PosFinanceView contain no hardcoded 15000 cash float or 1500 expense/placeholder defaults', () => {
    const regHtml = renderToStaticMarkup(<PosRegisterView />);
    const finHtml = renderToStaticMarkup(<PosFinanceView />);
    expect(regHtml).not.toContain('15 000 DA');
    expect(regHtml).not.toContain('15000');
    expect(regHtml).not.toContain('placeholder="1500"');
    expect(finHtml).not.toContain('value="15000"');
    expect(finHtml).not.toContain('value="1500"');
  });

  it('TradingRepCommissionsPanel and EducationTimetableView omit prefilled financial/route/vehicle defaults', () => {
    const repHtml = renderToStaticMarkup(
      <TradingRepCommissionsPanel staffList={[]} payrollRuns={[]} language="fr" />
    );
    const eduHtml = renderToStaticMarkup(<EducationTimetableView />);
    expect(repHtml).not.toContain('value="150000"');
    expect(repHtml).not.toContain('value="2.5"');
    expect(eduHtml).not.toContain('Clio 5 Auto-École #01');
    expect(eduHtml).not.toContain('00421-125-16');
    expect(eduHtml).not.toContain('Bus Scolaire Matin & Soir');
    expect(eduHtml).not.toContain('Circuit Hydra — Ben Aknoun');
    expect(eduHtml).not.toContain('value="6500"');
  });

  it('MembershipFinanceView does not fabricate 4500 DZD when member membershipFee is unset', () => {
    const finHtml = renderToStaticMarkup(<MembershipFinanceView />);
    expect(finHtml).not.toContain('4 500');
  });

  it('computeOrderActualVsStandardCosting does not invent 2800 DZD/h when routingSteps are absent', () => {
    const order: ManufacturingOrder = {
      id: 'of_test_1',
      accountId: 'acc_test',
      businessId: 'biz_mfg',
      branchId: 'br_mfg',
      staffId: 'st_test',
      orderNumber: 'OF-2026-9999',
      bomId: 'bom_none',
      productName: 'Pièce Test',
      targetQuantity: 10,
      quantityOrdered: 10,
      quantityProduced: 0,
      quantityScrapped: 0,
      batchLotNumber: 'LOT-TEST-01',
      status: 'InProduction',
      startDate: '2026-05-01',
      dueDate: '2026-05-02',
      totalMaterialCostDzd: 0,
      totalLaborCostDzd: 0,
      totalCostDzd: 0,
      createdAt: '2026-05-01T00:00:00Z',
    };
    const logs: WorkstationSessionLog[] = [
      {
        id: 'wsl_1',
        accountId: 'acc_test',
        businessId: 'biz_mfg',
        branchId: 'br_mfg',
        staffId: 'st_test',
        operatorName: 'Operateur Test',
        orderId: 'of_test_1',
        orderNumber: 'OF-2026-9999',
        workCenterId: 'wc_1',
        workCenterName: 'Poste 1',
        stepNumber: 1,
        operationName: 'Cutting',
        startTime: '2026-05-01T08:00:00Z',
        endTime: '2026-05-01T09:00:00Z',
        durationSeconds: 3600,
        pauseDurationSeconds: 0,
        goodQuantity: 5,
        scrapQuantity: 0,
        status: 'Submitted',
        createdAt: '2026-05-01T09:00:00Z',
      },
    ];
    const cost = computeOrderActualVsStandardCosting({
      order,
      vouchers: [],
      sessionLogs: logs,
    });
    expect(cost.actualHoursLogged).toBe(1);
    expect(cost.actualLaborMachineCentimes).toBe(0);
  });
});
});
// --- Source: money.test.ts ---
describe("money.test.ts", () => {
describe('money.ts — HALF_AWAY_FROM_ZERO integer centimes helper', () => {
  it('declares 100 centimes per DZD and HALF_AWAY_FROM_ZERO policy', () => {
    expect(CENTIMES_PER_DZD).toBe(100);
    expect(HALF_AWAY_FROM_ZERO).toBe('HALF_AWAY_FROM_ZERO');
    expect(MONEY_ROUNDING_MODE).toBe('HALF_AWAY_FROM_ZERO');
  });

  it('rounds half ties away from zero for positive and negative amounts without float drift', () => {
    expect(roundHalfAwayFromZero(0.5)).toBe(1);
    expect(roundHalfAwayFromZero(2.5)).toBe(3);
    expect(roundHalfAwayFromZero(-0.5)).toBe(-1);
    expect(roundHalfAwayFromZero(-1.5)).toBe(-2);
    expect(roundHalfAwayFromZero(-2.5)).toBe(-3);
    expect(roundHalfAwayFromZero(1.49999)).toBe(1);
    expect(roundHalfAwayFromZero(-1.49999)).toBe(-1);

    // Classic binary float traps: 1.005 * 100 === 100.49999999999999 in JS
    expect(dzdToCentimes(1.005)).toBe(101);
    expect(dzdToCentimes(19.995)).toBe(2000);
    expect(dzdToCentimes(100.505)).toBe(10051);
    expect(dzdToCentimes(-1.005)).toBe(-101);
    expect(dzdToCentimes(-19.995)).toBe(-2000);
    expect(dzdToCentimes(-100.505)).toBe(-10051);

    // Refunds mirror sales exactly
    expect(addCentimes(dzdToCentimes(19.995), dzdToCentimes(-19.995))).toBe(0);
    expect(addCentimes(dzdToCentimes(1.005), dzdToCentimes(-1.005))).toBe(0);

    expect(dzdToCentimes(0)).toBe(0);
    expect(dzdToCentimes(Number.NaN)).toBe(0);
  });

  it('converts between DZD and integer centimes accurately including negatives', () => {
    expect(dzdToCentimes(15000)).toBe(1500000);
    expect(dzdToCentimes(42.75)).toBe(4275);
    expect(centimesToDzd(1500000)).toBe(15000);
    expect(centimesToDzd(4275)).toBe(42.75);
    expect(centimesToDzd(-250)).toBe(-2.5);
    expect(centimesToDzd(-2000)).toBe(-20);
  });

  it('performs arithmetic and percentage math in integer centimes for positive and negative values', () => {
    expect(addCentimes(10050, 2025, -75)).toBe(12000);
    expect(subtractCentimes(50000, 12500)).toBe(37500);
    expect(subtractCentimes(12500, 50000)).toBe(-37500);
    expect(multiplyCentimes(1000, 1.5)).toBe(1500);
    expect(multiplyCentimes(-1005, 0.5)).toBe(-503);
    expect(percentOfCentimes(10000, 19)).toBe(1900);
    expect(percentOfCentimes(1005, 50)).toBe(503);
    expect(percentOfCentimes(-1005, 50)).toBe(-503);
  });

  it('allocates positive and negative centimes pro-rata while preserving exact total sum', () => {
    const splits = allocateCentimesProRata(1000, [1, 1, 1]);
    expect(splits).toEqual([334, 333, 333]);
    expect(splits.reduce((a, b) => a + b, 0)).toBe(1000);

    const negSplits = allocateCentimesProRata(-1000, [1, 1, 1]);
    expect(negSplits).toEqual([-334, -333, -333]);
    expect(negSplits.reduce((a, b) => a + b, 0)).toBe(-1000);

    const zeroWeights = allocateCentimesProRata(500, [0, 0]);
    expect(zeroWeights).toEqual([0, 0]);
  });

  it('formats centimes cleanly', () => {
    expect(formatCentimes(125050, 'DZD', 2)).toBe('1,250.50 DZD');
    expect(formatCentimes(-125050, 'DZD', 2)).toBe('-1,250.50 DZD');
    expect(formatCentimes(125000, 'DZD', 0)).toBe('1,250 DZD');
    expect(formatCentimes(5000, 'EUR', 2)).toBe('€50.00');
  });
});
});
// --- Source: projectMetrics.test.ts ---
describe("projectMetrics.test.ts", () => {
describe('projectMetrics.ts — real data financial audit & SLA summaries', () => {
  it('returns zero metrics and hasData=false when tenant has no projects, expenses, missions, or batches', () => {
    const summary = computeDirectionFinancialAudit({
      projects: [],
      expenses: [],
      missions: [],
      attendances: [],
      payrollBatches: [],
      selectedYear: 2026,
    });

    expect(summary.hasData).toBe(false);
    expect(summary.totalRevenueDzd).toBe(0);
    expect(summary.totalExpensesDzd).toBe(0);
    expect(summary.totalPayrollDzd).toBe(0);
    expect(summary.avgMarginPct).toBe(0);
    expect(summary.closedMissionsCount).toBe(0);
    expect(summary.activeWilayasCount).toBe(0);
    expect(summary.attendanceCompliancePct).toBe(0);
    expect(summary.avgMissionRating).toBe(0);
    expect(summary.clientProfitability).toEqual([]);
    expect(summary.expenseBreakdown).toEqual([]);
    expect(summary.availableYears).toEqual([2026]);
  });

  it('computes sorted available audit years from records', () => {
    const years = computeAvailableAuditYears(
      [{ startDate: '2025-03-01' } as unknown as PMProject],
      [{ createdAt: '2026-01-15T10:00:00Z' } as unknown as PMExpense],
      [{ startDate: '2024-11-01' } as unknown as PMMission],
      [{ disbursedAt: '2026-02-28', createdAt: '2026-02-28' } as unknown as PMPayrollBatch],
      2026
    );
    expect(years).toEqual([2026, 2025, 2024]);
  });

  it('aggregates revenue, excludes rejected expenses, and computes margins and wilaya coverage accurately', () => {
    const projects = [
      {
        id: 'proj_1',
        tenantId: 't1',
        branchId: 'b1',
        title: 'Salon Agro',
        clientName: 'Sonatrach',
        budgetCapDzd: 1_000_000,
        startDate: '2026-02-01',
        status: 'active',
        createdAt: '2026-01-20T00:00:00Z',
        updatedAt: '2026-01-20T00:00:00Z',
      },
      {
        id: 'proj_2',
        tenantId: 't1',
        branchId: 'b1',
        title: 'Campagne Oran',
        clientName: 'Cevital',
        budgetCapDzd: 500_000,
        startDate: '2026-04-01',
        status: 'active',
        createdAt: '2026-03-20T00:00:00Z',
        updatedAt: '2026-03-20T00:00:00Z',
      },
    ] as unknown as PMProject[];

    const expenses = [
      {
        id: 'exp_1',
        projectId: 'proj_1',
        amountDzd: 200_000,
        category: 'logistics',
        status: 'approved',
        createdAt: '2026-02-10T00:00:00Z',
      },
      {
        id: 'exp_rejected',
        projectId: 'proj_1',
        amountDzd: 999_000,
        category: 'logistics',
        status: 'rejected',
        createdAt: '2026-02-11T00:00:00Z',
      },
    ] as unknown as PMExpense[];

    const missions = [
      {
        id: 'mis_1',
        projectId: 'proj_1',
        wilayaCode: '16',
        status: 'completed',
        startDate: '2026-02-05',
      },
      {
        id: 'mis_2',
        projectId: 'proj_2',
        wilayaCode: '31',
        status: 'in_progress',
        startDate: '2026-04-05',
      },
    ] as unknown as PMMission[];

    const attendances = [
      {
        id: 'att_1',
        missionId: 'mis_1',
        date: '2026-02-05',
        isLocked: true,
        shiftRating: 5,
        grossPayableDzd: 100_000,
      },
      {
        id: 'att_2',
        missionId: 'mis_2',
        date: '2026-04-05',
        isLocked: false,
        shiftRating: 4,
        grossPayableDzd: 50_000,
      },
    ] as unknown as PMAttendance[];

    const payrollBatches = [
      {
        id: 'bat_1',
        disbursedAt: '2026-04-30',
        totalAmountDzd: 300_000,
        createdAt: '2026-04-30T00:00:00Z',
      },
    ] as unknown as PMPayrollBatch[];

    const summary = computeDirectionFinancialAudit({
      projects,
      expenses,
      missions,
      attendances,
      payrollBatches,
      selectedYear: 2026,
    });

    expect(summary.hasData).toBe(true);
    expect(summary.totalRevenueDzd).toBe(1_500_000);
    expect(summary.totalExpensesDzd).toBe(200_000);
    expect(summary.totalPayrollDzd).toBe(300_000);
    // Margin: (1_500_000 - 500_000) / 1_500_000 = 66.7%
    expect(summary.avgMarginPct).toBe(66.7);
    expect(summary.closedMissionsCount).toBe(1);
    expect(summary.activeWilayasCount).toBe(2);
    expect(summary.attendanceCompliancePct).toBe(50);
    expect(summary.avgMissionRating).toBe(4.5);
    expect(summary.clientProfitability[0]).toEqual({
      clientName: 'Sonatrach',
      revenueDzd: 1_000_000,
      pctShare: 67,
      marginPct: 80,
    });
    expect(summary.expenseBreakdown[0]).toEqual({
      categoryKey: 'payroll_ccp',
      amountDzd: 300_000,
      pctShare: 60,
    });
  });

  it('computes superviseur SLA summary excluding cancelled missions', () => {
    const sla = computeSuperviseurSlaSummary(
      [
        { id: 'm1', wilayaCode: '16', status: 'completed' },
        { id: 'm2', wilayaCode: '31', status: 'in_progress' },
        { id: 'm3', wilayaCode: '25', status: 'cancelled' },
      ] as unknown as PMMission[],
      [
        { id: 'a1', isLocked: true },
        { id: 'a2', isLocked: false },
      ] as unknown as PMAttendance[]
    );
    expect(sla.totalMissions).toBe(2);
    expect(sla.closedMissionsCount).toBe(1);
    expect(sla.activeWilayasCount).toBe(2);
    expect(sla.closureCompliancePct).toBe(50);
    expect(sla.hasData).toBe(true);
  });
});
});
