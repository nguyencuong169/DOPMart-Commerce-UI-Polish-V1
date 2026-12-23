import { describe, expect, it } from 'vitest';
import { receiptFootStatusText, receiptDiscountReconciliation, receiptTender } from '../src/utils/orderReceiptPresentation';

describe('receipt labels use saved status and monetary split', () => {
  it('shows shipping and COD accurately without mislabelling cancelled orders', () => {
    expect(receiptFootStatusText('shipping', 'cod')).toBe('Đơn đang giao. Thanh toán COD khi nhận hàng.');
    expect(receiptFootStatusText('shipping', 'cash')).toBe('Đơn đang giao.');
    expect(receiptFootStatusText('confirmed')).toBe('Đơn đã xác nhận.');
    expect(receiptFootStatusText('cancelled', 'cod')).toBe('Đã hủy. Không cần thanh toán.');
    expect(receiptFootStatusText('completed')).toBe('Đã giao · Đơn đã hoàn tất.');
  });
  it('separates prepaid tender from the saved sale total and never prints COD for a fully funded order', () => {
    expect(receiptTender({ status: 'shipping', total: 85000, prepaidAmount: 70000, amountDue: 15000 })).toEqual({ prepaid: 70000, due: 15000 });
    expect(receiptTender({ status: 'shipping', total: 85000, prepaidAmount: 85000, amountDue: 0 })).toEqual({ prepaid: 85000, due: 0 });
    expect(receiptTender({ status: 'cancelled', total: 85000, prepaidAmount: 70000 })).toEqual({ prepaid: 70000, due: 0 });
    expect(receiptTender({ status: 'shipping', total: 85000, prepaidAmount: 100000 })).toEqual({ prepaid: null, due: null });
    expect(receiptTender({ status: 'shipping', total: 85000, prepaidAmount: 70000, amountDue: 85000 })).toEqual({ prepaid: 70000, due: null });
    expect(receiptTender({ status: 'pending', total: 85000 })).toBeNull();
    expect(receiptFootStatusText('shipping', 'cod', 0)).toBe('Đơn đang giao. Không cần thu thêm khi giao.');
    expect(receiptFootStatusText('shipping', 'cod', null)).not.toContain('COD');
  });

  it('shows only the unsplit discount as legacy and avoids double subtraction', () => {
    expect(receiptDiscountReconciliation({ discount: 10000 }).unclassifiedDiscount).toBe(10000);
    expect(receiptDiscountReconciliation({ discount: 10000, merchandiseDiscount: 7000, shippingDiscount: 3000 }).unclassifiedDiscount).toBe(0);
    expect(receiptDiscountReconciliation({ discount: 10000, merchandiseDiscount: 3000 }).unclassifiedDiscount).toBe(7000);
    expect(receiptDiscountReconciliation({ discount: 4000, merchandiseDiscount: 6000 }).unclassifiedDiscount).toBe(0);
  });
  it('reconciles to the saved total even when the historic aggregate is missing or stale', () => {
    const line = { subtotal: 10000, total: 8000, shippingFee: 0 };
    expect(receiptDiscountReconciliation(line)).toEqual({ unclassifiedDiscount: 2000, needsReconciliation: false });
    expect(receiptDiscountReconciliation({ ...line, discount: 4000 })).toEqual({ unclassifiedDiscount: 2000, needsReconciliation: false });
    expect(receiptDiscountReconciliation({ ...line, shippingFee: 3000, total: 11000 })).toEqual({ unclassifiedDiscount: 2000, needsReconciliation: true });
    expect(receiptDiscountReconciliation({ ...line, total: 11000 })).toEqual({ unclassifiedDiscount: 0, needsReconciliation: true });
  });

});
