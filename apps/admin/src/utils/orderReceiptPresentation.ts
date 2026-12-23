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

export function receiptTender(order: {
  total: number; status: string; prepaidAmount?: number | null; amountDue?: number | null;
}): { prepaid: number | null; due: number | null } | null {
  // Keep older receipts intact. A malformed new tender must not default to collecting the full total.
  if ((order.prepaidAmount == null || order.prepaidAmount === 0)
      && (order.amountDue == null || order.amountDue === order.total)) return null;
  const prepaid = order.prepaidAmount;
  if (prepaid == null || !Number.isSafeInteger(prepaid) || prepaid < 0
      || !Number.isSafeInteger(order.total) || prepaid > order.total) {
    return { prepaid: null, due: order.status === 'cancelled' ? 0 : null };
  }
  if (order.status === 'cancelled') return { prepaid, due: 0 };
  const due = order.total - prepaid;
  if (order.amountDue != null && order.amountDue !== due) return { prepaid, due: null };
  return { prepaid, due };
}
export function receiptFootStatusText(status: string, payment?: string | null, amountDue?: number | null) {
  if (status === 'completed') return 'Đã giao · Đơn đã hoàn tất.';
  if (status === 'cancelled') return 'Đã hủy. Không cần thanh toán.';
  const labels: Record<string, string> = {
    pending: 'Đơn đang chờ duyệt.',
    confirmed: 'Đơn đã xác nhận.',
    shipping: 'Đơn đang giao.',
  };
  const label = labels[status] ?? 'Chưa xác định trạng thái đơn.';
  if (amountDue === null) return label + ' Chưa xác nhận số tiền cần thu; đối soát trước khi thu.';
  if (amountDue === 0 && labels[status]) return label + ' Không cần thu thêm khi giao.';
  return payment?.toLowerCase() === 'cod' && labels[status] ? label + ' Thanh toán COD khi nhận hàng.' : label;
}
