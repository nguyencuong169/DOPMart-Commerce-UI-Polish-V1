import { describe, expect, it } from 'vitest';
import { countOrderStatuses, scopedOrderRows } from '../src/utils/orderFilter';
import { orderItemNames } from '../src/utils/orderDisplay';

const now = new Date('2026-12-18T03:00:00Z');
const style = { recipient: 'Đặng Minh', address: 'Văn phòng', phone: '0900000000' };
const row = {
  ...style,
  id: 'today-1',
  createdAt: '2026-12-18T02:00:00Z',
  status: 'shipping',
  channel: 'DOP App',
  items: [{ productId: 'sku-123', productNameAtSale: 'Bánh gạo' }],
};
const orders = [
  row,
  { ...row, id: 'today-2', recipient: 'Hà Linh', status: 'completed', channel: 'POS Quầy' },
  { ...row, id: 'yesterday-1', createdAt: '2026-12-17T16:59:00Z', status: 'pending' },
  { ...row, id: 'today-vn', createdAt: '2026-12-17T17:01:00Z', status: 'completed', channel: null },
];
const scope = {
  period: 'today' as const, channel: 'DOP App', query: 'banh gao',
  statusLabel: (status: string) => status === 'shipping' ? 'Đang giao' : undefined,
};

describe('Admin order list criteria', () => {
  it('derives status counts from the same rows as the list before applying status', () => {
    const scoped = scopedOrderRows(orders, scope, now);
    expect(scoped.map((order) => order.id)).toEqual(['today-1']);
    const counts = countOrderStatuses(scoped);
    expect(counts.get('shipping')).toBe(1);
    expect(counts.get('pending') ?? 0).toBe(0);
    expect(scopedOrderRows(orders, { ...scope, channel: 'all' }, now).map((order) => order.id))
      .toEqual(['today-1', 'today-2', 'today-vn']);
  });

  it('finds order names and legacy product codes without accents', () => {
    expect(scopedOrderRows(orders, { ...scope, query: 'dang minh' }, now)).toEqual([row]);
    expect(scopedOrderRows(orders, { ...scope, query: 'sku-123' }, now)).toEqual([row]);
  });

  it('treats an absent channel as explicitly unknown', () => {
    expect(scopedOrderRows(orders, { ...scope, channel: 'Chưa xác định' }, now).map((o) => o.id))
      .toEqual(['today-vn']);
  });
});

it('summarizes bought combos as single entries without losing unmatched historical lines', () => {
  expect(orderItemNames({
    combos: [{ comboId: 'combo-1', name: 'Giờ nghỉ' }],
    items: [
      { productId: 'sku-123', productNameAtSale: 'Bánh gạo', sourceComboId: 'combo-1' },
      { productId: 'sku-456', productNameAtSale: '  Soda  ' },
      { productId: 'sku-789', sourceComboId: 'old-combo' },
    ],
  })).toEqual(['Giờ nghỉ', 'Soda', 'sku-789']);
});
