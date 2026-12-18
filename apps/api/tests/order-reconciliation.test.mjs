import test from 'node:test';
import assert from 'node:assert/strict';
import { orderRevenueBreakdown } from '../src/order-revenue-breakdown.ts';
import { orderItemImage } from '../src/order-item-image.ts';

test('saved amounts: normal, legacy without freight, and ambiguous freight', () => {
  const order = { subtotal: 10000, merchandiseDiscount: 0, shippingFee: 0, shippingDiscount: 0, total: 8000 };
  assert.deepEqual(orderRevenueBreakdown(order), {
    netMerchandiseRevenue: 8000, shippingCollected: 0, unclassifiedDiscount: 2000, needsReconciliation: false,
  });
  assert.deepEqual(orderRevenueBreakdown({ ...order, total: 11000, shippingFee: 3000 }), {
    netMerchandiseRevenue: null, shippingCollected: null, unclassifiedDiscount: 2000, needsReconciliation: true,
  });
  assert.deepEqual(orderRevenueBreakdown({ ...order, total: 11000, shippingFee: 3000, merchandiseDiscount: 2000 }), {
    netMerchandiseRevenue: 8000, shippingCollected: 3000, unclassifiedDiscount: 0, needsReconciliation: false,
  });
  assert.equal(orderRevenueBreakdown({ ...order, total: 11000 }).netMerchandiseRevenue, null);
  assert.equal(orderRevenueBreakdown({ ...order, total: 0, merchandiseDiscount: 10000 }).netMerchandiseRevenue, 0);
});

test('order art follows unit ID and multiplier; unsafe defaults do not substitute', () => {
  const unit = { id: 'box', name: 'Hộp', multiplier: 1, imagePath: 'box.webp' };
  const product = { imagePath: 'pack.webp', units: [unit] };
  assert.equal(orderItemImage({ product, unitId: 'box', unitName: 'Hộp', unitMultiplier: 1 }), 'box.webp');
  assert.equal(orderItemImage({ product, unitId: null, unitName: 'Hộp', unitMultiplier: 1 }), 'box.webp');
  assert.equal(orderItemImage({ product, unitId: 'box', unitName: 'Hộp', unitMultiplier: 4 }), null);
  assert.equal(orderItemImage({ product: { ...product, units: [{ ...unit, imagePath: null }] }, unitId: 'box', unitName: 'Hộp', unitMultiplier: 1 }), null);
  assert.equal(orderItemImage({ product, unitId: null, unitName: 'Hộp 110ml', unitMultiplier: 1 }), null);
  assert.equal(orderItemImage({ product: { imagePath: 'legacy.webp', units: [] }, unitId: null, unitName: null, unitMultiplier: 1 }), 'legacy.webp');
});
