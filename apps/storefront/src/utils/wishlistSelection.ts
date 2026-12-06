import type { CartItem, Product } from '../types';
import { purchasePlan } from './productPurchase';
export type WishlistFilter='all'|'available'|'sale';
export function filterWishProducts(products:readonly Product[],filter:WishlistFilter,cart:readonly CartItem[]){
  if(filter==='available')return products.filter(p=>purchasePlan(p,cart,1).canAdd);
  if(filter==='sale')return products.filter(p=>p.oldPrice!=null&&p.oldPrice>p.price);
  return [...products];
}
export function planWishlistSelection(ids:readonly string[],products:readonly Product[],cart:readonly CartItem[]){
  const lookup=new Map(products.map(p=>[p.id,p]));
  const unique=[...new Set(ids)];
  const eligible=unique.map(id=>lookup.get(id)).filter((p):p is Product=>!!p&&purchasePlan(p,cart,1).canAdd);
  return {eligible,total:eligible.reduce((sum,p)=>sum+p.price,0),skipped:unique.length-eligible.length};
}
