import type { AdminProduct } from "../domain";

export function dashboardStockAlerts(products: AdminProduct[]) {
  return products.flatMap(product => {
    if (!product.active) return [];
    const available = Math.max(0, product.availableStock ?? product.stock - (product.reservedQuantity ?? 0));
    // Restock is a physical stock decision; reservations are a separate selling signal.
    const shortage = Math.max(0, product.target - product.stock);
    if (available > 0 && shortage === 0) return [];
    const unit = product.units?.find(u => u.multiplier === 1)?.name?.trim()
      || product.baseUnit?.trim() || product.unit?.trim() || "đơn vị";
    return [{ product, available, shortage, unit }];
  }).sort((a, b) => Number(a.available > 0) - Number(b.available > 0)
    || b.shortage - a.shortage || a.product.name.localeCompare(b.product.name, "vi")
    || a.product.id.localeCompare(b.product.id));
}
