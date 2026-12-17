import { describe, it, expect } from 'vitest';
import {
  resolveCardBadge,
  resolveCardPriceUnit,
  formatUnitsSummary,
  resolveStockDisplay,
  resolveCardSpec,
  resolveComboContents,
  withCardSpec,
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

  it('shows one spec line without repeating the unit already next to the price', () => {
    const milk = (unit: string, boxName: string) => ({
      category: 'drinks',
      unit,
      price: 43700,
      units: [
        makeUnit({ id: 'box', name: boxName, multiplier: 1, price: 11500, isDefault: false }),
        makeUnit({ id: 'pack', name: 'Lốc 4 hộp', multiplier: 4, price: 43700, isDefault: true }),
      ],
    });
    expect(resolveCardSpec(milk('Lốc 4 hộp 180ml', 'Hộp 180ml'))).toBe('Hộp 180ml');
    expect(resolveCardSpec(milk('Lốc 4 hộp 110ml', 'Hộp 110ml'))).toBe('Hộp 110ml');
    expect(resolveCardSpec({ category: 'candy', unit: 'Gói 100g', price: 20000, units: [makeUnit({ name: 'Gói 100g' })] })).toBe('Gói 100g');
    expect(resolveCardSpec({ category: 'candy', unit: ' ', price: 20000, units: [] })).toBe('');
  });

  it('leaves combos without a spec line', () => {
    expect(resolveCardSpec({ category: 'combo', unit: 'gói', price: 53400, units: [] })).toBe('');
    expect(withCardSpec('Combo Pantry Nhóm Đủ Vị', { category: 'combo', unit: 'gói' })).toBe('Combo Pantry Nhóm Đủ Vị');
  });

  it('lists combo contents on one line, with a count only where it is more than one', () => {
    const line = (name: string, quantity: number) => ({ product: { name }, quantity });
    expect(resolveComboContents([line('Red Bull Extra', 2), line('Xúc xích heo Ponnie', 1)]))
      .toBe('2× Red Bull Extra + Xúc xích heo Ponnie');
    // A product named like a number is not misread as a count: only real quantities get the ×.
    expect(resolveComboContents([line('7Up', 1), line('Poca', 3)])).toBe('7Up + 3× Poca');
    expect(resolveComboContents([line('  ', 1), line(' Snack A ', 1)])).toBe('Snack A');
    expect(resolveComboContents([])).toBe('');
  });

  it('keeps the visible name first and adds the spec to accessible names', () => {
    const a = { category: 'drinks', unit: 'Lốc 4 hộp 180ml' };
    const b = { category: 'drinks', unit: 'Lốc 4 hộp 110ml' };
    expect(withCardSpec('TH true MILK ít đường', a)).toBe('TH true MILK ít đường, Lốc 4 hộp 180ml');
    expect(withCardSpec('TH true MILK ít đường', b)).not.toBe(withCardSpec('TH true MILK ít đường', a));
    expect(withCardSpec('Thêm Red Bull vào giỏ', { category: 'drinks', unit: 'Lốc 6 lon 250ml' })).toMatch(/^Thêm Red Bull vào giỏ, /);
    // Already in the name: no repetition.
    expect(withCardSpec('Sữa 180ml', { category: 'drinks', unit: '180ml' })).toBe('Sữa 180ml');
    expect(withCardSpec('Kẹo dẻo Zoo Jelly', { category: 'candy', unit: '' })).toBe('Kẹo dẻo Zoo Jelly');
  });

  it('distinguishes out-of-stock, low-stock, and in-stock states', () => {
    expect(resolveStockDisplay(0)).toEqual({ caption: 'Hết hàng', isLow: false, isOut: true });
    expect(resolveStockDisplay(4)).toEqual({ caption: 'Sắp hết · còn 4', isLow: true, isOut: false });
    expect(resolveStockDisplay(12)).toEqual({ caption: 'Còn hàng', isLow: false, isOut: false });
  });
});
