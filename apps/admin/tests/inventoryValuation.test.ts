import { describe, expect, it } from 'vitest';
import type { AdminProduct } from '../src/domain';
import { baseSaleUnit, stockUnitName } from '../src/utils/baseSaleUnit';
import { inventoryValuation } from '../src/utils/inventoryValuation';

const bottle = { id: 'single', name: 'Lon', multiplier: 1, price: 12500, sortOrder: 0 };
const pack = { id: 'pack', name: 'Lốc', multiplier: 6, price: 70700, isDefault: true, sortOrder: 1 };
const product: AdminProduct = {
  id: 'sku', sku: 'sku', name: 'Nước tăng lực', category: 'drinks', unit: pack.name, price: pack.price,
  units: [pack, bottle], stock: 106, reservedQuantity: 18, availableStock: 88, target: 6,
  active: true, selling: true, costKnown: true, costPrice: 10250,
};

describe('physical stock valuation', () => {
  it('multiplies physical units by the base unit price, including reserved stock exactly once', () => {
    expect(baseSaleUnit(product)).toMatchObject({ id: 'single', price: 12500 });
    expect(stockUnitName(product)).toBe('Lon');
    expect(inventoryValuation([product])).toEqual({
      count: 1, unknownCostCount: 0, unknownBasePriceCount: 0,
      value: 1086500n, retailValue: 1325000n, potentialProfit: 238500n,
    });
  });

  it('does not silently value each individual unit at a pack price', () => {
    expect(baseSaleUnit({ ...product, units: [pack] })).toBeNull();
    expect(inventoryValuation([{ ...product, units: [pack] }])).toMatchObject({
      unknownBasePriceCount: 1, retailValue: null, potentialProfit: null,
    });
  });

  it('uses the stored price on legacy SKUs with no units and preserves an intentional zero price', () => {
    expect(baseSaleUnit({ ...product, unit: 'Lon', price: 0, units: [] })).toMatchObject({ price: 0, name: 'Lon' });
  });

  it('ignores zero stock and archived records for missing valuations', () => {
    expect(inventoryValuation([
      { ...product, stock: 0, costKnown: false, units: [pack] },
      { ...product, active: false, costKnown: false, units: [pack] },
    ])).toMatchObject({ count: 1, unknownCostCount: 0, unknownBasePriceCount: 0, value: 0n, retailValue: 0n });
  });

  it('does not turn an unknown cost into zero or lose precision for large stock', () => {
    const quantity = 2147483647;
    expect(inventoryValuation([{ ...product, stock: quantity, costKnown: false, units: [{ ...bottle, price: quantity }] }]))
      .toMatchObject({ unknownCostCount: 1, retailValue: BigInt(quantity) ** 2n, potentialProfit: null });
  });
});
