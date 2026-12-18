type ReceiptDiscount = {
  discount?: number | null;
  merchandiseDiscount?: number | null;
  shippingDiscount?: number | null;
};

/** Some older rows have only an aggregate discount; don't guess what it was for. */
export function unclassifiedReceiptDiscount(order: ReceiptDiscount) {
  return Math.max(0, (order.discount ?? 0) - Math.max(0, order.merchandiseDiscount ?? 0) - Math.max(0, order.shippingDiscount ?? 0));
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
