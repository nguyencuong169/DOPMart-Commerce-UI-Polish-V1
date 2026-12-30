import type { Quote, ServerOrder } from '../services/customer';

const text = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;
const money = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;

export function isCheckoutQuote(value: unknown): value is Quote {
  if (!value || typeof value !== 'object') return false;
  const q = value as Quote;
  return text(q.reviewToken) &&
    [q.subtotal,q.shippingFee,q.discount,q.merchandiseDiscount,q.shippingDiscount,q.total].every(money) &&
    q.discount === q.merchandiseDiscount + q.shippingDiscount &&
    q.total === q.subtotal + q.shippingFee - q.discount &&
    (q.appliedVoucherCode == null || typeof q.appliedVoucherCode === 'string');
}

/** Validate the receipt before releasing the durable checkout key. */
export function isCheckoutReceipt(value: unknown, key: string): value is ServerOrder {
  if (!value || typeof value !== 'object') return false;
  const o = value as ServerOrder;
  return text(o.id) && o.checkoutKey === key && text(o.createdAt) &&
    Number.isFinite(Date.parse(o.createdAt)) && text(o.status) && text(o.payment) && money(o.total) &&
    Array.isArray(o.items) && o.items.every(i => i && text(i.productId) && money(i.quantity) && i.quantity > 0 &&
      (i.unitPrice === undefined || money(i.unitPrice)));
}
