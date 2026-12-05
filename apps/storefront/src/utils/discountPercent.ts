/** Show only discounts supported by the current and previous prices. */
export function discountPercent(price: number, oldPrice?: number | null): number {
  if (!oldPrice || !Number.isFinite(oldPrice) || !Number.isFinite(price) || price < 0 || oldPrice <= price) return 0;
  return Math.floor((oldPrice - price) / oldPrice * 100);
}
