import { describe, expect, it } from 'vitest';
import { stockSignals } from '../src/utils/stockSignals';

describe('shared physical and sellable stock signals', () => {
  it('does not treat a fully reserved, sufficiently stocked SKU as needing a receipt', () => {
    expect(stockSignals({ active: true, stock: 106, reservedQuantity: 106, target: 6 }))
      .toMatchObject({
        physical: 106, reserved: 106, available: 0, shortage: 0, needsRestock: false,
        saleState: 'unavailable', saleLabel: 'Hết khả dụng', stockTone: 'coral',
      });
  });

  it('preserves simultaneous sellable stock and physical shortage without counting reservations in the shortage', () => {
    expect(stockSignals({ active: true, stock: 4, reservedQuantity: 2, target: 6 }))
      .toMatchObject({
        available: 2, shortage: 2, saleState: 'available', saleLabel: 'Còn khả dụng',
        needsRestock: true, stockLabel: 'Dưới định mức', stockTone: 'amber',
      });
  });

  it('keeps both signals when all remaining units are held below the threshold', () => {
    expect(stockSignals({ active: true, stock: 4, reservedQuantity: 4, target: 6 }))
      .toMatchObject({ available: 0, shortage: 2, saleState: 'unavailable', needsRestock: true });
  });

  it('does not turn archived products into replenishment or sale alerts', () => {
    expect(stockSignals({ active: false, stock: 0, availableStock: 0, target: 6 }))
      .toMatchObject({
        saleState: 'archived', stockLabel: 'Ngừng bán', available: 0, shortage: 0, needsRestock: false,
      });
  });

  it('preserves explicit availability zero and treats absent reservations as zero', () => {
    expect(stockSignals({ active: true, stock: 6, availableStock: 0, target: 6 }))
      .toMatchObject({ available: 0, saleState: 'unavailable', needsRestock: false });
    expect(stockSignals({ active: true, stock: 6, target: 6 }))
      .toMatchObject({ available: 6, saleState: 'available', needsRestock: false });
  });
});
