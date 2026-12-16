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
