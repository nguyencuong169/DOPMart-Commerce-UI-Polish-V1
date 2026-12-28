import { describe, expect, it } from 'vitest';
import {
  computeVoucherProgress,
  isDopVoucherEligible,
  normalizePromoThresholds,
} from '../src/utils/voucherProgress';

describe('voucherProgress', () => {
  const promos = normalizePromoThresholds([
    { code: 'GIAM20K', kind: 'fixed', value: 20000, minimum: 150000 },
    { code: 'ZERO', kind: 'fixed', value: 5000, minimum: 0 },
    { code: 'GIAM10', kind: 'percent', value: 10, minimum: 80000 },
  ]);

  it('filters zero-minimum promos and sorts ascending by minimum', () => {
    expect(promos.map((p) => p.code)).toEqual(['GIAM10', 'GIAM20K']);
  });

  it('returns null for empty promos or non-positive subtotal', () => {
    expect(computeVoucherProgress(0, promos)).toBeNull();
    expect(computeVoucherProgress(50000, [])).toBeNull();
  });

  it('targets the next threshold when subtotal is below minimum', () => {
    const res = computeVoucherProgress(40000, promos);
    expect(res).not.toBeNull();
    expect(res?.unlocked).toBe(false);
    expect(res?.code).toBe('GIAM10');
    expect(res?.pct).toBe(50);
    expect(res?.label).toContain('GIAM10');
    expect(res?.label).toContain('giảm 10%');
  });

  it('marks highest reached threshold as unlocked when all minimums are met', () => {
    const res = computeVoucherProgress(160000, promos);
    expect(res).not.toBeNull();
    expect(res?.unlocked).toBe(true);
    expect(res?.code).toBe('GIAM20K');
    expect(res?.pct).toBe(100);
  });
});

it('uses the actual sale unit, not combo or linked-store prices, for voucher progress', () => {
  const item = { id:'sku', category:'snacks', price:10000, oldPrice:12000,
    units:[{id:'single',price:10000,oldPrice:null,isDefault:true,multiplier:1},
      {id:'pack',price:35000,oldPrice:40000,multiplier:4}] } as unknown as import('../src/types').Product;
  expect(isDopVoucherEligible(item,'single',10000)).toBe(true);
  expect(isDopVoucherEligible(item,'pack',35000)).toBe(false);
  expect(isDopVoucherEligible({...item,id:'combo:demo'},undefined,22000)).toBe(false);
  expect(isDopVoucherEligible({...item,partnerStoreId:'s'},'single',10000)).toBe(false);
  expect(isDopVoucherEligible({...item,units:[],oldPrice:12000},undefined,10000)).toBe(false);
});
