import type { AdminProduct } from '../domain';
import type { TicketTone } from '../types/admin';

type StockSnapshot = Pick<AdminProduct, 'stock' | 'reservedQuantity' | 'availableStock' | 'target' | 'active'>;

export function stockSignals(product: StockSnapshot) {
  const physical = Math.max(0, product.stock);
  const reserved = Math.max(0, product.reservedQuantity ?? 0);
  const available = Math.max(0, product.availableStock ?? (physical - reserved));
  const target = Math.max(0, product.target);
  const active = product.active;
  // Replenishment compares the physical count, not the number currently for sale.
  const shortage = active ? Math.max(0, target - physical) : 0;
  const needsRestock = shortage > 0;
  const saleState = !active ? 'archived' : available === 0 ? 'unavailable' : 'available';
  const saleLabel = saleState === 'archived' ? 'Ngừng bán'
    : saleState === 'unavailable' ? 'Hết khả dụng' : 'Còn khả dụng';
  const saleTone: TicketTone = saleState === 'archived' ? 'sky' : saleState === 'unavailable' ? 'coral' : 'neon';
  const stockLabel = saleState === 'available' && needsRestock ? 'Dưới định mức' : saleLabel;
  const stockTone: TicketTone = saleState === 'available' && needsRestock ? 'amber' : saleTone;

  return { physical, reserved, available, target, active, shortage, needsRestock,
    saleState, saleLabel, saleTone, stockLabel, stockTone } as const;
}
