import { describe, expect, it } from 'vitest';
import { receiptFootStatusText, unclassifiedReceiptDiscount } from '../src/utils/orderReceiptPresentation';

describe('receipt labels use saved status and monetary split', () => {
  it('shows shipping and COD accurately without mislabelling cancelled orders', () => {
    expect(receiptFootStatusText('shipping', 'cod')).toBe('Đơn đang giao. Thanh toán COD khi nhận hàng.');
    expect(receiptFootStatusText('shipping', 'cash')).toBe('Đơn đang giao.');
    expect(receiptFootStatusText('confirmed')).toBe('Đơn đã xác nhận.');
    expect(receiptFootStatusText('cancelled', 'cod')).toBe('Đã hủy. Không cần thanh toán.');
    expect(receiptFootStatusText('completed')).toBe('Đã giao · Đơn đã hoàn tất.');
  });
  it('shows only the unsplit discount as legacy and avoids double subtraction', () => {
    expect(unclassifiedReceiptDiscount({ discount: 10000 })).toBe(10000);
    expect(unclassifiedReceiptDiscount({ discount: 10000, merchandiseDiscount: 7000, shippingDiscount: 3000 })).toBe(0);
    expect(unclassifiedReceiptDiscount({ discount: 10000, merchandiseDiscount: 3000 })).toBe(7000);
    expect(unclassifiedReceiptDiscount({ discount: 4000, merchandiseDiscount: 6000 })).toBe(0);
  });
});
