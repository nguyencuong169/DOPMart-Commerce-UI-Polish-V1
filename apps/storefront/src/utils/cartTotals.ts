import type { CartItem, Product } from '../types';
import { imageForSaleUnit } from './productArtwork';
export function needsCartQuantityReview(qty:number,stock:number):boolean {
  return !Number.isInteger(qty) || qty > Math.min(99,Math.floor(stock));
}
export function calculateCartTotals(cart: CartItem[], products: Product[], coupon: {amount:number;code?:string}|null, useLiveStock = false) {
  const enriched = cart.flatMap(item => {
    const prodId = item.productId || item.id.split(':')[0];
    const product = products.find(p => p.id === prodId) ?? item.product;
    if (!product || !Number.isFinite(item.qty) || item.qty <= 0) return [];
    const unit = item.unitId ? product.units?.find(u => u.id === item.unitId) : undefined;
    if (useLiveStock && item.unitId && Array.isArray(product.units) && !unit) return [];
    const multiplier = (useLiveStock && unit?.multiplier) || item.unitMultiplier || unit?.multiplier || 1;
    const unitPrice = useLiveStock ? unit?.price ?? product.price : item.unitPrice ?? unit?.price ?? product.price;
    const unitName = (useLiveStock ? unit?.name : undefined) ?? item.unitName ?? unit?.name ?? (multiplier > 1 ? product.unit : undefined);
    const baseStock = product.inventory !== undefined
      ? (product.inventory?.availableQuantity ?? product.inventory?.quantity ?? 0)
      : (Number.isFinite(item.stock) ? item.stock : 99);
    const unitStock = Math.max(0, Math.floor(baseStock / multiplier));
    const effectiveStock = Number.isFinite(item.stock) && !(useLiveStock && product.inventory !== undefined)
      ? Math.min(item.stock, unitStock) : unitStock;
    const stock = Math.max(0, Math.min(99, effectiveStock));
    if (stock <= 0) return [];
    const qty = Math.min(stock, Math.max(1, Math.floor(item.qty)));
    const lineTotal = unitPrice * qty;
    const displayProduct = unit ? { ...product, imagePath: imageForSaleUnit(product, unit) }
      : item.unitId ? { ...product, imagePath: null } : product;
    return [{
      ...item,
      productId: prodId,
      unitId: item.unitId || unit?.id || '',
      unitName,
      unitMultiplier: multiplier,
      unitPrice,
      product: displayProduct,
      qty,
      stock,
      checked: item.checked !== false,
      lineTotal
    }];
  });
  const selectedItems = enriched.filter(x => x.checked);
  // Packs and singles of the same product draw from one base-unit inventory.
  const demand = new Map<string, number>();
  const conflict = selectedItems.find(row => {
    const units = (demand.get(row.productId) ?? 0) + row.qty * row.unitMultiplier;
    demand.set(row.productId, units);
    const inventory = row.product.inventory;
    const available = inventory?.availableQuantity ?? inventory?.quantity;
    return available != null && units > available;
  });
  const subtotal = selectedItems.reduce((sum,x)=>sum+x.lineTotal,0);
  // Free internal office delivery (0 VND).
  const shippingFee = 0;
  const shippingDiscount = 0;
  const couponDiscount = selectedItems.length ? Math.min(subtotal,Math.max(0,coupon?.code === 'FREESHIP' ? 0 : (Number.isFinite(coupon?.amount) ? coupon!.amount : 0))) : 0;
  return {enriched,selectedItems,sharedStockConflict:conflict?.product.name,subtotal,shippingFee,shippingDiscount,couponDiscount,grandTotal:Math.max(0,subtotal+shippingFee-shippingDiscount-couponDiscount)};
}

/** Catalog basket preview represents all lines, not only selected checkout lines.
 * Do not display a misleading subtotal when a line or its quantity needs review. */
export function catalogBasketSummary(cart:CartItem[], products:Product[]) {
  const {enriched}=calculateCartTotals(cart,products,null);
  const reviewRequired=enriched.length!==cart.length||cart.some(row=>!enriched.some(item=>item.id===row.id&&item.qty===row.qty));
  return {subtotal:enriched.reduce((sum,row)=>sum+row.lineTotal,0),reviewRequired};
}
