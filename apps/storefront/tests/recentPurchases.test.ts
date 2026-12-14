import { expect, it } from 'vitest';
import { recentPurchases } from '../src/utils/recentPurchases';
import type { Product } from '../src/types';

it('uses delivered orders newest first and excludes duplicate, missing, out-of-stock and combo components', () => {
  const products = ['a', 'b', 'c', 'd', 'e'].map((id) => ({
    id,
    inventory: { quantity: id === 'c' ? 0 : 1 },
  })) as Product[];
  const orders = [
    { statusKey: 'delivered', isoDate: '2026-06-01', items: [{ id: 'a' }, { id: 'b' }] },
    { statusKey: 'cancelled', isoDate: '2026-06-03', items: [{ id: 'e' }] },
    {
      statusKey: 'delivered',
      isoDate: '2026-06-02',
      items: [{ id: 'x' }, { id: 'b' }, { id: 'c' }, { id: 'd', sourceComboId: 'box' }],
    },
  ];
  expect(recentPurchases(products, orders, 4).map((p) => p.id)).toEqual(['b', 'a']);
  expect(recentPurchases(products, orders, 1).map((p) => p.id)).toEqual(['b']);
  expect(recentPurchases(products, [], 4)).toEqual([]);
});
