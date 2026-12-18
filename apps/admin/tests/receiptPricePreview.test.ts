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
