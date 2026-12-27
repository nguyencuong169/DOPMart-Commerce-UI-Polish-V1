import { strFromU8, unzipSync } from 'fflate';
import { revenueWorkbook } from '../src/utils/reportWorkbook';
import { describe, expect, it } from 'vitest';
import { inPeriod, isPeriodKey, latestRequest, vietnamDayKey, vietnamPeriod } from '../src/composables/periodFilter';

describe('financial reporting calendar', () => {
  it('uses UTC+7 at the midnight boundary, independent of browser timezone', () => {
    const justBefore = new Date('2026-12-15T16:59:59.999Z');
    const after = new Date('2026-12-15T17:05:00Z');
    const now = new Date('2026-12-15T17:10:00Z');
    expect(vietnamDayKey(justBefore)).toBe('2026-12-15');
    expect(vietnamDayKey(after)).toBe('2026-12-16');
    expect(vietnamPeriod('today', now)).toMatchObject({
      from: '2026-12-15T17:00:00.000Z', to: '2026-12-16T17:00:00.000Z',
      chartFrom: '2026-12-09T17:00:00.000Z', chartTo: '2026-12-16T17:00:00.000Z',
      chartDays: ['2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16'],
    });
    expect(inPeriod(justBefore.toISOString(), 'today', now)).toBe(false);
    expect(inPeriod(after.toISOString(), 'today', now)).toBe(true);
  });

  it('uses calendar month and a rolling seven inclusive calendar days across year boundaries', () => {
    const now = new Date('2026-12-31T17:01:00Z');
    expect(vietnamPeriod('month', now).from).toBe('2026-12-31T17:00:00.000Z');
    expect(vietnamPeriod('week', now).from).toBe('2026-12-25T17:00:00.000Z');
    expect(vietnamPeriod('week', now).chartDays.at(-1)).toBe('2027-01-01');
    expect(isPeriodKey('week')).toBe(true);
    expect(isPeriodKey(['today'])).toBe(false);
  });

  it('ignores an older request completing after the current selection', async () => {
    const start = latestRequest();
    const completed: string[] = [];
    let finishOld!: () => void;
    const older = start();
    const pending = new Promise<void>((resolve) => { finishOld = resolve; }).then(() => {
      if (older()) completed.push('week');
    });
    const newer = start();
    if (newer()) completed.push('today');
    finishOld();
    await pending;
    expect(completed).toEqual(['today']);
  });
});

describe('Revenue workbook', () => {
  it.each([true, false])('keeps shipping out of gross profit and preserves missing costs (known=%s)', known => {
    // 100k goods less 20k voucher plus 5k shipping. A 90k corrected cost means a 10k loss.
    const cogs = known ? 90000 : null;
    const grossProfit = known ? -10000 : null;
    const bytes = revenueWorkbook({
      page: 1, pageSize: 20, total: 1,
      summary: {
        completedOrders: 1, completedOrderRevenue: 85000, completedOrderSubtotal: 100000,
        completedOrderMerchandiseDiscount: 20000, completedOrderNetMerchandiseRevenue: 80000,
        completedOrderShippingFee: 8000, completedOrderShippingDiscount: 3000,
        completedOrderShippingCollected: 5000, completedOrderUnclassifiedDiscount: 0,
        completedOrderUnreconciledCount: 0, completedOrderCostComplete: known,
        completedOrderCogs: cogs, completedOrderGrossProfitBeforeVoucher: known ? 10000 : null,
        completedOrderNetProfit: grossProfit,
        ...(known ? { completedOrderOriginalCogs: 75000, completedOrderCostAdjustment: 15000 } : {}),
      },
      rows: [{
        id: 'QA-1', recognizedAt: '2026-12-15T17:05:00Z', usedCreatedAtFallback: false,
        promotionCode: 'QA20', subtotal: 100000, merchandiseDiscount: 20000,
        netMerchandiseRevenue: 80000, shippingFee: 8000, shippingDiscount: 3000,
        shippingCollected: 5000, total: 85000, unclassifiedDiscount: 0, needsReconciliation: false,
        cogs, grossProfit, ...(known ? { originalCogs: 75000, costAdjustment: 15000 } : {}),
      }],
    }, '2026-12-16', '2026-12-16');
    const files = unzipSync(bytes);
    const summary = strFromU8(files['xl/worksheets/sheet1.xml']);
    const detail = strFromU8(files['xl/worksheets/sheet2.xml']);
    const cell = (ref: string, value: number) => `r="${ref}" s="2"><v>${value}</v>`;
    expect(summary).toContain(cell('B7', 80000));
    expect(detail).toContain(cell('K2', 85000));
    if (known) {
      expect(summary).toContain(cell('B10', 90000));
      expect(summary).toContain(cell('B13', -10000));
      expect(detail).toContain(cell('M2', -10000));
      expect(detail).toContain(cell('P2', 75000));
      expect(detail).toContain(cell('Q2', 15000));
    } else {
      expect(summary).not.toMatch(/r="B1[01]"/);
      expect(detail).not.toMatch(/r="[LM]2"/);
    }
  });
});
