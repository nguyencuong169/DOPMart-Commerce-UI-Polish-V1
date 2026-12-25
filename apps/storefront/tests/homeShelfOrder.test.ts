import { describe, expect, it } from 'vitest';
import { bestShelfPresentation, deepestDiscountFirst, newestFirst, popularFirst } from '../src/utils/homeShelfOrder';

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

  it('labels a synthetic or mixed bestseller shelf honestly without losing its products', () => {
    const fallback = { salesRank: null, bestSellerRank: 1 };
    const ranked = { salesRank: 2, bestSellerRank: 2 };
    expect(bestShelfPresentation([fallback])).toEqual({ title: 'DOP gợi ý', kicker: 'GỢI Ý HÔM NAY', mode: 'all' });
    expect(bestShelfPresentation([ranked, fallback])).toEqual({ title: 'DOP gợi ý', kicker: 'BÁN CHẠY & GỢI Ý', mode: 'all' });
    expect(bestShelfPresentation([ranked])).toEqual({ title: 'DOP Best Seller', kicker: 'ĐƯỢC MUA NHIỀU', mode: 'best' });
    expect(bestShelfPresentation([]).mode).toBe('all');
  });

  it('orders the catalog by real sales rank, then newest, ignoring home-shelf placement', () => {
    const rows = [
      { id: 'unranked-old', salesRank: null, bestSellerRank: 1, createdAt: '2026-10-01T00:00:00.000Z' },
      { id: 'rank2', salesRank: 2, bestSellerRank: null, createdAt: '2026-10-01T00:00:00.000Z' },
      { id: 'unranked-new', createdAt: '2026-12-20T00:00:00.000Z' },
      // A new product keeps its real rank even though it sits on the "new" shelf (no bestSellerRank).
      { id: 'rank1-on-new-shelf', salesRank: 1, bestSellerRank: null, createdAt: '2026-12-21T00:00:00.000Z' },
    ];
    expect([...rows].sort(popularFirst).map(p => p.id)).toEqual(['rank1-on-new-shelf', 'rank2', 'unranked-new', 'unranked-old']);
  });
});
