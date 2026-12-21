import type { CartItem, Product } from '../types';
import { purchasePlan } from './productPurchase';
import { homeUnitDisplay, smallestHomeUnit } from './homeSaleUnit';
export type WishlistFilter='all'|'available'|'sale';
// Saved products represent the default sellable pack across all designs,
// not the smallest homepage/catalog pack. Combos retain their own price.
export const wishlistDefaultUnit = (product: Product) => product.category === 'combo' ? undefined :
  product.units?.find(unit => unit.isDefault) ?? smallestHomeUnit(product);
export const wishlistDisplay = (product: Product) => homeUnitDisplay(product, wishlistDefaultUnit(product));
const canAddDefault = (product: Product, cart: readonly CartItem[]) => purchasePlan(product, cart, 1, wishlistDefaultUnit(product)).canAdd;

export function filterWishProducts(products:readonly Product[],filter:WishlistFilter,cart:readonly CartItem[]){
  if(filter==='available')return products.filter(p=>canAddDefault(p,cart));
  if(filter==='sale')return products.filter(p=>{
    const offer=wishlistDisplay(p);
    return offer.oldPrice!=null&&offer.oldPrice>offer.price;
  });
  return [...products];
}
export function planWishlistSelection(ids:readonly string[],products:readonly Product[],cart:readonly CartItem[]){
  const lookup=new Map(products.map(p=>[p.id,p]));
  const unique=[...new Set(ids)];
  const eligible=unique.map(id=>lookup.get(id)).filter((p):p is Product=>!!p&&canAddDefault(p,cart));
  return {eligible,total:eligible.reduce((sum,p)=>sum+(wishlistDefaultUnit(p)?.price ?? p.price),0),skipped:unique.length-eligible.length};
}
