import test from 'node:test';
import assert from 'node:assert/strict';
import { purchasePlan } from './productPurchase';
import { calculateCartTotals } from './cartTotals';
import type { Product, CartItem, ProductUnit } from '../types';

const mockUnits: ProductUnit[] = [
  { id: 'unit-hop', productId: 'sku-th-milk', name: 'Hộp', multiplier: 1, price: 11000, oldPrice: 12000, imagePath: null, isDefault: false, sortOrder: 1 },
  { id: 'unit-loc', productId: 'sku-th-milk', name: 'Lốc (4 hộp)', multiplier: 4, price: 43700, oldPrice: 48000, imagePath: null, isDefault: true, sortOrder: 2 },
  { id: 'unit-thung', productId: 'sku-th-milk', name: 'Thùng (48 hộp)', multiplier: 48, price: 510000, oldPrice: 576000, imagePath: null, isDefault: false, sortOrder: 3 },
];

const mockProduct: Product = {
  id: 'sku-th-milk',
  name: 'Sữa tươi tiệt trùng TH true Milk Ít đường 180ml',
  price: 43700,
  oldPrice: 48000,
  category: 'drinks',
  badge: 'Bán chạy',
  isNew: false,
  isFeatured: true,
  desc: 'Sữa tươi sạch TH true Milk 180ml',
  unit: 'Lốc (4 hộp)',
  brand: 'TH true Milk',
  origin: 'Việt Nam',
  shelfLife: '6 tháng',
  calories: '70 kcal',
  sugar: '3.2g',
  sodium: '40mg',
  protein: '3.0g',
  inventory: { quantity: 96, availableQuantity: 96 },
  baseUnit: 'Hộp',
  units: mockUnits,
};

test('purchasePlan: calculates single box (multiplier 1) limit correctly', () => {
  const plan = purchasePlan(mockProduct, [], 1, mockUnits[0]);
  assert.equal(plan.limit, 96);
  assert.equal(plan.canAdd, true);
  assert.equal(plan.addSubtotal, 11000);
});

test('purchasePlan: calculates carton (multiplier 48) limit correctly from 96 base boxes', () => {
  const plan = purchasePlan(mockProduct, [], 1, mockUnits[2]);
  assert.equal(plan.limit, 2); // 96 / 48 = 2 cartons
  assert.equal(plan.canAdd, true);
  assert.equal(plan.addSubtotal, 510000);
});

test('purchasePlan: enforces shared physical inventory when cartons and packs are in cart', () => {
  // 1 carton already in cart (consumes 48 base boxes)
  const cartWithCarton: CartItem[] = [
    {
      id: 'sku-th-milk:unit-thung',
      productId: 'sku-th-milk',
      unitId: 'unit-thung',
      unitName: 'Thùng (48 hộp)',
      unitMultiplier: 48,
      unitPrice: 510000,
      qty: 1,
      stock: 2,
      checked: true,
    },
  ];

  // Remaining base boxes: 96 - 48 = 48 boxes.
  // When customer selects pack/Lốc (multiplier 4):
  const planForLoc = purchasePlan(mockProduct, cartWithCarton, 1, mockUnits[1]);
  assert.equal(planForLoc.limit, 12); // 48 / 4 = 12 packs available
  assert.equal(planForLoc.canAdd, true);

  // If customer already has 12 packs in cart as well:
  const cartFull: CartItem[] = [
    ...cartWithCarton,
    {
      id: 'sku-th-milk:unit-loc',
      productId: 'sku-th-milk',
      unitId: 'unit-loc',
      unitName: 'Lốc (4 hộp)',
      unitMultiplier: 4,
      unitPrice: 43700,
      qty: 12,
      stock: 12,
      checked: true,
    },
  ];

  // All 96 base boxes are consumed (1*48 + 12*4 = 96).
  // Checking additional carton:
  const planExhausted = purchasePlan(mockProduct, cartFull, 1, mockUnits[2]);
  assert.equal(planExhausted.inCart, 1);
  assert.equal(planExhausted.maxAdd, 0);
  assert.equal(planExhausted.canAdd, false);
});

test('calculateCartTotals: enriches multi-unit cart lines with accurate subtotal', () => {
  const cart: CartItem[] = [
    {
      id: 'sku-th-milk:unit-hop',
      productId: 'sku-th-milk',
      unitId: 'unit-hop',
      unitName: 'Hộp',
      unitMultiplier: 1,
      unitPrice: 11000,
      qty: 2,
      stock: 96,
      checked: true,
    },
    {
      id: 'sku-th-milk:unit-thung',
      productId: 'sku-th-milk',
      unitId: 'unit-thung',
      unitName: 'Thùng (48 hộp)',
      unitMultiplier: 48,
      unitPrice: 510000,
      qty: 1,
      stock: 2,
      checked: true,
    },
  ];

  const { enriched, subtotal } = calculateCartTotals(cart, [mockProduct], null);
  assert.equal(enriched.length, 2);
  assert.equal(enriched[0].lineTotal, 22000); // 2 * 11,000
  assert.equal(enriched[1].lineTotal, 510000); // 1 * 510,000
  assert.equal(subtotal, 532000);
});
