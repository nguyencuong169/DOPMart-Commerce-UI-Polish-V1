import { describe, it, expect } from 'vitest';
import {
  resolveCardBadge,
  resolveCardPriceUnit,
  formatUnitsSummary,
  resolveStockDisplay,
} from '../src/utils/productCardDisplay';
import type { ProductUnit } from '../src/types';

const makeUnit = (overrides: Partial<ProductUnit>): ProductUnit => ({
  id: 'u1',
  productId: 'p1',
  name: 'Lon',
  multiplier: 1,
  price: 12000,
  oldPrice: null,
  imagePath: null,
  isDefault: false,
  sortOrder: 0,
  ...overrides,
});

describe('productCardDisplay', () => {
  it('always preserves real sale discounts on every shelf', () => {
    const discounted = { price: 15000, oldPrice: 20000, isNew: true, isFeatured: true };
    expect(resolveCardBadge(discounted, 'featured')).toEqual({ kind: 'sale', label: '−25%' });
    expect(resolveCardBadge(discounted, 'new')).toEqual({ kind: 'sale', label: '−25%' });
  });

  it('suppresses redundant shelf-echo badges', () => {
    const featuredOnly = { price: 11200, oldPrice: null, isNew: false, isFeatured: true };
    const newOnly = { price: 27400, oldPrice: null, isNew: true, isFeatured: false };

    expect(resolveCardBadge(featuredOnly, 'featured')).toBeNull();
    expect(resolveCardBadge(featuredOnly, 'default')).toEqual({ kind: 'hot', label: 'Nổi bật' });
    expect(resolveCardBadge(newOnly, 'new')).toBeNull();
    expect(resolveCardBadge(newOnly, 'featured')).toEqual({ kind: 'new', label: 'Mới' });
  });

  it('returns the default selling unit for multi-unit products', () => {
    const redBullPack = {
      price: 70700,
      units: [
        makeUnit({ id: 'u1', name: 'Lon', multiplier: 1, price: 12000, isDefault: false }),
        makeUnit({ id: 'u2', name: 'Lốc (6 lon)', multiplier: 6, price: 70700, isDefault: true }),
        makeUnit({ id: 'u3', name: 'Thùng (24 lon)', multiplier: 24, price: 275000, isDefault: false }),
      ],
    };
    expect(resolveCardPriceUnit(redBullPack)).toBe('Lốc (6 lon)');
    expect(resolveCardPriceUnit({ price: 8500, units: [] })).toBeNull();
  });

  it('formats compact dot-separated unit names', () => {
    const summary = formatUnitsSummary([
      makeUnit({ name: 'Hộp' }),
      makeUnit({ name: 'Lốc (4 hộp)' }),
      makeUnit({ name: 'Thùng (48 hộp)' }),
    ]);
    expect(summary).toBe('Hộp · Lốc (4 hộp) · Thùng (48 hộp)');
    expect(formatUnitsSummary([makeUnit({ name: 'Gói' })])).toBe('');
  });

  it('distinguishes out-of-stock, low-stock, and in-stock states', () => {
    expect(resolveStockDisplay(0)).toEqual({ caption: 'Hết hàng', isLow: false, isOut: true });
    expect(resolveStockDisplay(4)).toEqual({ caption: 'Sắp hết · còn 4', isLow: true, isOut: false });
    expect(resolveStockDisplay(12)).toEqual({ caption: 'Còn hàng', isLow: false, isOut: false });
  });
});
