import { vietnamDayKey } from "../composables/periodFilter";
import type { DashboardStats } from "../types/financialReport";

export function dashboardRevenueDays(keys: string[], orders: DashboardStats["dailyCompletedOrders"]) {
  const byDay = new Map(keys.map(key => [key, { key, total: 0 as number | null, count: 0 }]));
  for (const order of orders) {
    const date = new Date(order.createdAt);
    if (!Number.isFinite(+date)) continue;
    const day = byDay.get(vietnamDayKey(date));
    if (!day) continue;
    day.count++;
    day.total = day.total === null || order.netMerchandiseRevenue === null
      ? null : day.total + order.netMerchandiseRevenue;
  }
  return [...byDay.values()];
}
