import test from 'node:test';
import assert from 'node:assert/strict';
import { receiptBaseSaleUnit, receiptWeightedCost } from '../src/stock-receipt-pricing.ts';

const pack = { id: 'pack', name: 'Lốc', multiplier: 6, price: 70700, oldPrice: null, isDefault: true, sortOrder: 1 };
const single = { id: 'can', name: 'Lon', multiplier: 1, price: 12500, oldPrice: null, isDefault: false, sortOrder: 0 };

test('only a priced multiplier-1 unit is eligible for the base-price update', () => {
  const product = { price: pack.price, unit: pack.name, baseUnit: single.name, units: [pack, single] };
  assert.deepEqual(receiptBaseSaleUnit(product), single);
  assert.equal(receiptBaseSaleUnit({ ...product, units: [pack] }), null);
  assert.equal(receiptBaseSaleUnit({ ...product, units: [{ ...single, price: -1 }] }), null);
});

test('weights the whole invoice and rounds once, after division', () => {
  assert.equal(receiptWeightedCost(106, 10250, 1, 60099, 6), 10237);
  assert.equal(receiptWeightedCost(106, 10250, 2, 70003, 6), 10394);
  assert.equal(receiptWeightedCost(0, 999999, 3, 60099, 6), 10017);
});

test('does not lose integer precision for large persisted inventory', () => {
  assert.equal(receiptWeightedCost(2147483640, 2000000001, 1, 2147483647, 6), 1999999996);
});
