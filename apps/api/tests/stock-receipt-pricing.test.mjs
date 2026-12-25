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

test('receipt correction retains exact pre-post basis and does not accumulate rounding', async () => {
  const { receiptCostBasis, correctedReceiptCost } = await import('../src/stock-receipt-pricing.ts');
  const basis = receiptCostBasis(112, 10250, 1, 60099, 6);
  assert.equal(correctedReceiptCost(basis, 1, 60099), receiptWeightedCost(112, 10250, 1, 60099, 6));
  for (const price of [50000, 70003, 60099, 0]) {
    assert.equal(correctedReceiptCost(basis, 1, price), receiptWeightedCost(112, 10250, 1, price, 6));
  }
  assert.equal(correctedReceiptCost(receiptCostBasis(0, 0, 3, 60099, 6), 3, 60000), 10000);
  assert.throws(() => correctedReceiptCost({quantity:2,value:'100',originalUnitCost:99},2,0), RangeError);
});
