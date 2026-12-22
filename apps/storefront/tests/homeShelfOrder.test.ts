import { describe, expect, it } from 'vitest';
import { deepestDiscountFirst, newestFirst } from '../src/utils/homeShelfOrder';

describe('home shelf order', () => {
  it('puts the newest product first and falls back to SKU order', () => {
    const rows = [
      { id: 'b', createdAt: '2026-12-01T00:00:00.000Z' },
      { id: 'a', createdAt: '2026-12-20T00:00:00.000Z' },
      { id: 'c' },
      { id: 'd', createdAt: '2026-12-20T00:00:00.000Z' },
    ];
    expect([...rows].sort(newestFirst).map(p => p.id)).toEqual(['a', 'd', 'b', 'c']);
  });

  it('puts the deepest markdown first', () => {
    const rows = [
      { id: 'small', price: 9000, oldPrice: 10000 },
      { id: 'deep', price: 6000, oldPrice: 10000 },
      { id: 'none', price: 5000, oldPrice: null },
    ];
    expect([...rows].sort(deepestDiscountFirst).map(p => p.id)).toEqual(['deep', 'small', 'none']);
  });
});
