import { inPeriod, type PeriodKey } from '../composables/periodFilter';
import { matchesAdminSearch } from './adminSearch';
import { orderChannel, orderItemName } from './orderDisplay';

export type OrderFilterRow = {
  id: string;
  status: string;
  createdAt: string;
  recipient: string;
  phone: string;
  address: string;
  channel?: string | null;
  promotionCode?: string | null;
  items: { productId: string; productNameAtSale?: string | null }[];
  combos?: { name: string }[];
};

/** Scope the entire status strip and list to the same time, query, and channel. */
export function scopedOrderRows<T extends OrderFilterRow>(
  orders: readonly T[],
  filters: {
    period: PeriodKey;
    channel: string;
    query: string;
    statusLabel: (status: string) => string | undefined;
  },
  now = new Date(),
): T[] {
  return orders.filter((order) => {
    if (!inPeriod(order.createdAt, filters.period, now)) return false;
    const channel = orderChannel(order.channel);
    if (filters.channel !== 'all' && channel !== filters.channel) return false;
    return matchesAdminSearch(
      filters.query,
      order.id,
      order.recipient,
      order.phone,
      order.address,
      channel,
      order.promotionCode,
      filters.statusLabel(order.status),
      order.items.map((item) => `${item.productId} ${orderItemName(item)}`),
      order.combos?.map((combo) => combo.name),
    );
  });
}

export function countOrderStatuses(orders: readonly { status: string }[]) {
  const totals = new Map<string, number>();
  for (const { status } of orders) totals.set(status, (totals.get(status) ?? 0) + 1);
  return totals;
}
