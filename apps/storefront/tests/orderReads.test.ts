import { afterEach, expect, it, vi } from 'vitest';
import * as customer from '../src/services/customer';
import { loadOrders, orderState } from '../src/stores/orders';

afterEach(() => {
  customer.connected.value = false;
  vi.restoreAllMocks();
});

it('returns the same order history to the home shelf and checkout recovery', async () => {
  customer.connected.value = true;
  const rows = [{ id: 'A', status: 'delivered', checkoutKey: 'attempt', items: [] }];
  const request = vi.spyOn(customer, 'request').mockResolvedValue(rows);
  const [home, recovery] = await Promise.all([loadOrders(), loadOrders()]);
  expect(request).toHaveBeenCalledTimes(1);
  expect(home).toEqual(rows);
  expect(recovery).toEqual(rows);
});

it('discards an in-flight order response across sign-out', async () => {
  customer.connected.value = true;
  vi.spyOn(customer, 'request')
    .mockResolvedValueOnce([{ id: 'A', items: [] }])
    .mockResolvedValueOnce([{ id: 'B', items: [] }]);
  const old = loadOrders();
  customer.connected.value = false;
  customer.connected.value = true;
  await loadOrders();
  expect(await old).toBeUndefined();
  expect(orderState.orders.map((o) => o.id)).toEqual(['B']);
});
