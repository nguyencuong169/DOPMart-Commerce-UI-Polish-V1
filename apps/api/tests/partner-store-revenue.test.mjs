import assert from 'node:assert/strict';
import test from 'node:test';
import { partnerRevenueNet, partnerRevenueRange } from '../src/partner-store-revenue.ts';

test('marketplace reporting windows use Vietnam midnight and an inclusive seven-day period', () => {
  const time = new Date('2026-12-31T17:03:00Z');
  const range = p => Object.values(partnerRevenueRange(p, time)).map(x => x.toISOString());
  assert.deepEqual(range('today'), ['2026-12-31T17:00:00.000Z', '2027-01-01T17:00:00.000Z']);
  assert.deepEqual(range('week'), ['2026-12-25T17:00:00.000Z', '2027-01-01T17:00:00.000Z']);
  assert.deepEqual(range('month'), range('today'));
});

test('marketplace reporting uses only recorded merchandise and seller-funded discounts', () => {
  assert.equal(partnerRevenueNet(80000, 7000), 73000);
  assert.equal(partnerRevenueNet(80000, null), 80000);
  assert.equal(partnerRevenueNet(null, null), 0);
});
