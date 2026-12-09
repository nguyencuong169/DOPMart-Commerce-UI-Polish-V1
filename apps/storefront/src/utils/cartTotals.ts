import type { CartItem, Product } from '../types';
export function needsCartQuantityReview(qty:number,stock:number):boolean {
  return !Number.isInteger(qty) || qty > Math.min(99,Math.floor(stock));
}
export function calculateCartTotals(cart: CartItem[], products: Product[], coupon: {amount:number;code?:string}|null) {
  const enriched = cart.flatMap(item => { const product = products.find(p => p.id === item.id) ?? item.product; if (!product || !Number.isFinite(item.qty) || item.qty <= 0) return []; const stock = Number.isFinite(item.stock) ? Math.max(0, Math.min(99, Math.floor(item.stock), product.inventory?.availableQuantity??product.inventory?.quantity??99)) : 0; if (!stock) return []; const qty = Math.min(stock, Math.max(1, Math.floor(item.qty))); return [{...item, product, qty, checked:item.checked !== false, lineTotal:product.price * qty}]; });
  const selectedItems = enriched.filter(x => x.checked);
  const subtotal = selectedItems.reduce((sum,x)=>sum+x.lineTotal,0);
  // Demo mirrors the existing API shipping fee and FREESHIP campaign minimum.
  const shippingFee = selectedItems.length ? 15000 : 0;
  const shippingDiscount = coupon?.code==='FREESHIP' && subtotal>=199000 ? Math.min(shippingFee,coupon.amount) : 0;
  const couponDiscount = selectedItems.length ? Math.min(subtotal,Math.max(0,coupon?.code === 'FREESHIP' ? 0 : (Number.isFinite(coupon?.amount) ? coupon!.amount : 0))) : 0;
  return {enriched,selectedItems,subtotal,shippingFee,shippingDiscount,couponDiscount,grandTotal:Math.max(0,subtotal+shippingFee-shippingDiscount-couponDiscount)};
}

/** Catalog basket preview represents all lines, not only selected checkout lines.
 * Do not display a misleading subtotal when a line or its quantity needs review. */
export function catalogBasketSummary(cart:CartItem[], products:Product[]) {
  const {enriched}=calculateCartTotals(cart,products,null);
  const reviewRequired=enriched.length!==cart.length||cart.some(row=>!enriched.some(item=>item.id===row.id&&item.qty===row.qty));
  return {subtotal:enriched.reduce((sum,row)=>sum+row.lineTotal,0),reviewRequired};
}
