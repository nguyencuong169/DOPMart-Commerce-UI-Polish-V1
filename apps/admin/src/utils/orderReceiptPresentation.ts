type ReceiptDiscount = {
  discount?: number | null;
  subtotal?: number | null;
  shippingFee?: number | null;
  total?: number | null;
  merchandiseDiscount?: number | null;
  shippingDiscount?: number | null;
};

/** Prefer the persisted total over an obsolete or missing aggregate discount. */
export function receiptDiscountReconciliation(order: ReceiptDiscount) {
  const merchandiseDiscount = Math.max(0, order.merchandiseDiscount ?? 0);
  const shippingDiscount = Math.max(0, order.shippingDiscount ?? 0);
  if (order.subtotal != null && order.shippingFee != null && order.total != null) {
    const merchandise = order.subtotal - merchandiseDiscount;
    const shipping = order.shippingFee - shippingDiscount;
    const residual = merchandise + shipping - order.total;
    return {
      unclassifiedDiscount: Math.max(0, residual),
      needsReconciliation: merchandise < 0 || shipping < 0 || residual < 0
        || (residual > 0 && (shipping > 0 || residual > merchandise)),
    };
  }
  // If the receipt lacks individual amounts, only reproduce the recorded discount.
  return {
    unclassifiedDiscount: Math.max(0, (order.discount ?? 0) - merchandiseDiscount - shippingDiscount),
    needsReconciliation: false,
  };
}

export function receiptFootStatusText(status: string, payment?: string | null) {
  if (status === 'completed') return 'Đã giao · Đơn đã hoàn tất.';
  if (status === 'cancelled') return 'Đã hủy. Không cần thanh toán.';
  const labels: Record<string, string> = {
    pending: 'Đơn đang chờ duyệt.',
    confirmed: 'Đơn đã xác nhận.',
    shipping: 'Đơn đang giao.',
  };
  const label = labels[status] ?? 'Chưa xác định trạng thái đơn.';
  return payment?.toLowerCase() === 'cod' && labels[status] ? label + ' Thanh toán COD khi nhận hàng.' : label;
}
