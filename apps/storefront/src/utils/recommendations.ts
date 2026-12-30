import type { CartItem, Product } from '../types';
import { smallestHomeUnit } from './homeSaleUnit';
import { purchasePlan } from './productPurchase';

const pairings:Record<string,string[]>={
  drinks:['snacks','noodles','candy','dry'],snacks:['drinks','candy','dry'],noodles:['drinks','snacks','dry'],
  candy:['drinks','snacks'],dry:['drinks','snacks','noodles'],combo:['drinks','candy','snacks']
};
// Product ids (including "combo:...") are opaque. Never split an id at ":".
// A legacy line without productId can only be matched by its known sale-unit key.
function productIdentity(item: CartItem, products: ReadonlyMap<string, Product>): string {
  if (item.productId) return item.productId;
  if (item.product?.id) return item.product.id;
  if (products.has(item.id)) return item.id;
  for (const p of products.values()) {
    if (p.units?.some(unit => item.id === p.id + ':' + unit.id)) return p.id;
  }
  return item.id;
}

export function availableQuantity(product:Product,cart:readonly CartItem[]){
  const smallest = smallestHomeUnit(product);
  if (product.units?.length && !smallest && product.category !== 'combo') return 0;
  // Recommendations with legacy snapshots still use the historical 99-unit
  // display fallback, but known inventory and all cart-unit accounting share
  // the exact planner that guards actual mutations.
  const current = product.inventory === undefined ? {...product,inventory:{quantity:99}} : product;
  return purchasePlan(current,cart,99,smallest).maxAdd;
}
export function resolveRecent(products:readonly Product[],ids:readonly string[],excludeId='',limit=5){
  const lookup=new Map(products.map(p=>[p.id,p]));
  return [...new Set(ids)].filter(id=>id!==excludeId).map(id=>lookup.get(id)).filter((p):p is Product=>!!p).slice(0,limit);
}
export function recommendations(products:readonly Product[],context:{viewed?:readonly string[];wishlist?:readonly string[];cart?:readonly CartItem[];anchor?:readonly Product[];exclude?:readonly string[];mode:'personal'|'pair'|'related';limit?:number}){
  const cart=context.cart??[], anchor=context.anchor??[], viewed=context.viewed??[], wishlist=context.wishlist??[];
  const byId=new Map(products.map(p=>[p.id,p]));
  const preferences=new Map<string,number>();
  function add(id:string,weight:number){const p=byId.get(id);if(p)preferences.set(p.category,(preferences.get(p.category)??0)+weight);}
  viewed.slice(0,8).forEach((id,index)=>add(id,Math.max(1,5-index)));
  wishlist.forEach(id=>add(id,5));
  const cartIds = [...new Set(cart.map(item=>productIdentity(item,byId)))];
  cartIds.forEach(id=>add(id,7));
  const excluded=new Set([...(context.exclude??[]),...anchor.map(p=>p.id),...cartIds]);
  if(context.mode==='personal')for(const id of wishlist)excluded.add(id);
  if(context.mode==='personal')for(const id of viewed)excluded.add(id);
  const candidates=products.filter(p=>{
    if(excluded.has(p.id)||availableQuantity(p,cart)<=0)return false;
    if(context.mode==='related')return anchor.some(a=>a.category===p.category);
    if(context.mode==='pair'&&anchor.length)return anchor.some(a=>pairings[a.category]?.includes(p.category));
    return true;
  });
  const score=(p:Product)=>{
    let value=Number(p.isFeatured)*3+Number(p.isNew)+Number(p.oldPrice!=null&&p.oldPrice>p.price);
    if(context.mode==='personal')value+=(preferences.get(p.category)??0)*4+(pairings[anchor[0]?.category]?.includes(p.category)?4:0);
    else if(context.mode==='related')value+=anchor.some(a=>a.category===p.category)?40:0;
    else for(const a of anchor){const index=pairings[a.category]?.indexOf(p.category)??-1;if(index>=0)value+=32-index*5;}
    return value;
  };
  const ranked=candidates.sort((a,b)=>score(b)-score(a)||a.name.localeCompare(b.name,'vi'));
  const limit=context.limit??4;
  // Diversify complementary items instead of showing four versions of the same snack.
  if(context.mode==='pair'){
    const picked:Product[]=[],seen=new Set<string>();
    for(const p of ranked)if(!seen.has(p.category)){picked.push(p);seen.add(p.category);if(picked.length>=limit)return picked;}
    return [...picked,...ranked.filter(p=>!picked.includes(p))].slice(0,limit);
  }
  return ranked.slice(0,limit);
}
