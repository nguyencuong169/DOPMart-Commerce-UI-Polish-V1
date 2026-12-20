import { describe, expect, it } from 'vitest';
import type { Combo } from '../store';
import { comboDateInput, comboEditPatch, sameComboItems } from './comboEdit';

const combo: Combo = {
  id: 'legacy', code: 'C1', name: 'Combo cũ', desc: 'Mô tả', status: 'active', isActive: true,
  comboPrice: 53400, discountPct: 0, quantityLimit: 10, quantitySold: 3, quantityRemaining: 7,
  startDate: '2026-12-18T18:35:47.200Z', endDate: '2027-01-02T12:17:00Z', dailyHours: '08:00 – 17:30',
  items: [{ productId: 'sku-a', qty: 2, discountPct: null }, { productId: 'sku-b', qty: 1 }],
  itemsResolved: [], totalRetail: 60700, totalDiscount: 7300, savePct: 12, availableSets: 1, createdAt: '',
};
const draft = () => ({ ...combo, startDate: comboDateInput(combo.startDate), endDate: comboDateInput(combo.endDate) });
describe('combo editor patch', () => {
  it('uses the Vietnam calendar and does not rewrite price, items, or times on rename', () => {
    expect(comboDateInput(combo.startDate)).toBe('2026-12-19');
    expect(comboDateInput('bad date')).toBe('');
    expect(comboEditPatch(combo, { ...draft(), name: ' Combo mới ' })).toEqual({ name: 'Combo mới' });
    expect(comboEditPatch(combo, draft())).toEqual({});
  });

  it('sends only the changed schedule bound and supports clearing it', () => {
    expect(comboEditPatch(combo, { ...draft(), endDate: '2027-01-03' })).toEqual({ endDate: '2027-01-03T23:59:59+07:00' });
    expect(comboEditPatch(combo, { ...draft(), startDate: '' })).toEqual({ startDate: '' });
  });

  it('distinguishes fixed pricing from explicit zero and can reprice without replacing unchanged lines', () => {
    expect(sameComboItems([...combo.items].reverse(), combo.items)).toBe(true);
    const changed = combo.items.map(i => ({ ...i, discountPct: 0 }));
    expect(comboEditPatch(combo, { ...draft(), items: changed }, 60700)).toEqual({ comboPrice: 60700, items: changed });
    expect(comboEditPatch(combo, draft(), 60700)).toEqual({ comboPrice: 60700 });
  });
});
