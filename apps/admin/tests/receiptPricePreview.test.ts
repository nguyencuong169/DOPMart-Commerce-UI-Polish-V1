import { describe, expect, it } from 'vitest';
import { receiptPricePreview } from '../src/utils/receiptPricePreview';

describe('stock receipt preview agrees with confirmation', () => {
  it('shows pack conversion without promising a future product cost or price', () => {
    expect(receiptPricePreview({ stock: 10, costKnown: false, costPrice: 8000 }, 1, 40000, 4))
      .toEqual({ mult: 4, baseAddedQty: 4, baseAddedCost: 10000, nextCost: null, nextPrice: null });
  });
  it('establishes cost when the product has no old stock', () => {
    expect(receiptPricePreview({ stock: 0, costKnown: false }, 1, 40000, 4))
      .toMatchObject({ nextCost: 10000, nextPrice: 11500 });
  });
  it('uses weighted average for known old stock', () => {
    expect(receiptPricePreview({ stock: 4, costKnown: true, costPrice: 8000 }, 1, 40000, 4))
      .toMatchObject({ nextCost: 9000, nextPrice: 10400 });
  });
  it('shows a known zero cost without promising a zero list price', () => {
    expect(receiptPricePreview({ stock: 0, costKnown: false }, 1, 0, 1))
      .toMatchObject({ nextCost: 0, nextPrice: null });
  });
});

describe('base receipt precision and availability', () => {
  it('rounds after allocating the full paid price, not before weighing a pack', () => {
    expect(receiptPricePreview({ stock: 106, costKnown: true, costPrice: 10250 }, 1, 60099, 6))
      .toMatchObject({ baseAddedQty: 6, nextCost: 10237, nextPrice: 11800 });
  });
  it('does not promise a new price for stock that has no base sale unit', () => {
    expect(receiptPricePreview({ stock: 1, costKnown: true, costPrice: 9000, hasBaseSalePrice: false }, 1, 42000, 4))
      .toMatchObject({ baseAddedQty: 4, nextCost: 10200, nextPrice: null });
  });
});
