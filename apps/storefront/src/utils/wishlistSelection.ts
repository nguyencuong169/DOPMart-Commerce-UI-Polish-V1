import type { CartItem, Product } from '../types';
import { purchasePlan } from './productPurchase';
export type WishlistFilter='all'|'available'|'sale';
export const wishlistDefaultUnit = (product: Product) => product.units?.find(unit => unit.isDefault) ?? product.units?.[0];
const canAddDefault = (product: Product, cart: readonly CartItem[]) => purchasePlan(product, cart, 1, wishlistDefaultUnit(product)).canAdd;

export function filterWishProducts(products:readonly Product[],filter:WishlistFilter,cart:readonly CartItem[]){
  if(filter==='available')return products.filter(p=>canAddDefault(p,cart));
  if(filter==='sale')return products.filter(p=>p.oldPrice!=null&&p.oldPrice>p.price);
  return [...products];
}
export function planWishlistSelection(ids:readonly string[],products:readonly Product[],cart:readonly CartItem[]){
  const lookup=new Map(products.map(p=>[p.id,p]));
  const unique=[...new Set(ids)];
  const eligible=unique.map(id=>lookup.get(id)).filter((p):p is Product=>!!p&&canAddDefault(p,cart));
  return {eligible,total:eligible.reduce((sum,p)=>sum+(wishlistDefaultUnit(p)?.price ?? p.price),0),skipped:unique.length-eligible.length};
}
