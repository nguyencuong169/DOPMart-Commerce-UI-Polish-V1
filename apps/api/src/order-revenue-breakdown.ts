export type SavedOrderAmounts = {
  total: number;
  subtotal: number;
  merchandiseDiscount: number;
  shippingFee: number;
  shippingDiscount: number;
};

/** Keep the saved total authoritative. Do not invent a voucher allocation. */
export function orderRevenueBreakdown(order: SavedOrderAmounts) {
  const merchandise = order.subtotal - order.merchandiseDiscount;
  const shipping = order.shippingFee - order.shippingDiscount;
  const residual = merchandise + shipping - order.total;
  const reconciled = merchandise >= 0 && shipping >= 0 && residual === 0;
  // If no delivery charge remains, a positive missing discount can only
  // affect merchandise. Leave its promotion classification unchanged.
  const reconciledWithoutShipping = shipping === 0 && residual > 0 && residual <= merchandise;
  return {
    netMerchandiseRevenue: reconciled ? merchandise : reconciledWithoutShipping ? order.total : null,
    shippingCollected: reconciled || reconciledWithoutShipping ? shipping : null,
    unclassifiedDiscount: Math.max(0, residual),
    needsReconciliation: !reconciled && !reconciledWithoutShipping,
  };
}
