import type { Product } from '../types';
import { stockLimit } from './guestCart';

interface PastPurchase {
  statusKey: string;
  isoDate: string;
  items: { id: string; sourceComboId?: string | null }[];
}

/** Only offer currently purchasable SKUs, using today's catalog and prices. */
export function recentPurchases(products: Product[], orders: PastPurchase[], limit: number) {
  const available = new Map(products.filter((p) => stockLimit(p) > 0).map((p) => [p.id, p]));
  const recent: Product[] = [];
  const delivered = orders
    .filter((o) => o.statusKey === 'delivered')
    .sort((a, b) => Date.parse(b.isoDate) - Date.parse(a.isoDate));
  for (const order of delivered) {
    for (const item of order.items) {
      if (recent.length >= limit) return recent;
      const product = available.get(item.id);
      if (!product || item.sourceComboId) continue;
      recent.push(product);
      available.delete(item.id);
    }
  }
  return recent;
}
