import type { AdminProduct } from "../domain";
import { stockSignals } from "./stockSignals";

export function dashboardStockAlerts(products: AdminProduct[]) {
  return products.flatMap(product => {
    const { active, available, shortage, needsRestock, saleState } = stockSignals(product);
    if (!active || (saleState !== 'unavailable' && !needsRestock)) return [];
    const unit = product.units?.find(u => u.multiplier === 1)?.name?.trim()
      || product.baseUnit?.trim() || product.unit?.trim() || "đơn vị";
    return [{ product, available, shortage, unit }];
  }).sort((a, b) => Number(a.available > 0) - Number(b.available > 0)
    || b.shortage - a.shortage || a.product.name.localeCompare(b.product.name, "vi")
    || a.product.id.localeCompare(b.product.id));
}
