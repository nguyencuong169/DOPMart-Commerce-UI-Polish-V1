import type { CartItem, Product } from '../types';
export function needsCartQuantityReview(qty:number,stock:number):boolean {
  return !Number.isInteger(qty) || qty > Math.min(99,Math.floor(stock));
}
export function calculateCartTotals(cart: CartItem[], products: Product[], coupon: {amount:number;code?:string}|null) {
  const enriched = cart.flatMap(item => { const product = item.product ?? products.find(p => p.id === item.id); if (!product || !Number.isFinite(item.qty) || item.qty <= 0) return []; const stock = Number.isFinite(item.stock) ? Math.max(0, Math.floor(item.stock)) : 0; if (!stock) return []; const qty = Math.min(stock, Math.max(1, Math.floor(item.qty))); return [{...item, product, qty, checked:item.checked !== false, lineTotal:product.price * qty}]; });
  const selectedItems = enriched.filter(x => x.checked);
  const subtotal = selectedItems.reduce((sum,x)=>sum+x.lineTotal,0);
  const shippingFee = selectedItems.length ? 20000 : 0;
  const shippingDiscount = shippingFee; // preserve prototype shipping policy
  const couponDiscount = selectedItems.length ? Math.min(subtotal,Math.max(0,coupon?.code === 'FREESHIP' ? 0 : (Number.isFinite(coupon?.amount) ? coupon!.amount : 0))) : 0;
  return {enriched,selectedItems,subtotal,shippingFee,shippingDiscount,couponDiscount,grandTotal:Math.max(0,subtotal+shippingFee-shippingDiscount-couponDiscount)};
}
