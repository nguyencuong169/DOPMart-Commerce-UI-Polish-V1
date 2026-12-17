import type { CartItem, Product } from '../types';
export const GUEST_CART_KEY = 'dop_remote_guest_cart';
export function stockLimit(product: Pick<Product,'inventory'>, multiplier=1) {
  return Math.max(0,Math.min(99,Math.floor((product.inventory?.availableQuantity??product.inventory?.quantity??0)/multiplier)));
}
export function readGuestCart(storage: Pick<Storage,'getItem'>): CartItem[] {
  try {
    const rows:unknown=JSON.parse(storage.getItem(GUEST_CART_KEY)??'[]');
    if(!Array.isArray(rows))return [];
    const unique=new Map<string,CartItem>();
    for(const row of rows){
      if(typeof row?.id!=='string'||!row.id||!Number.isInteger(row.qty)||row.qty<1||!Number.isInteger(row.stock)||row.stock<1)continue;
      const item: CartItem = {
        id: row.id,
        qty: Math.min(99, row.qty, row.stock),
        stock: Math.min(99, row.stock),
        checked: row.checked !== false
      };
      if (row.productId) item.productId = row.productId;
      if (row.unitId) item.unitId = row.unitId;
      if (row.unitName) item.unitName = row.unitName;
      if (row.unitMultiplier) item.unitMultiplier = row.unitMultiplier;
      if (row.unitPrice !== undefined) item.unitPrice = row.unitPrice;
      unique.set(row.id, item);
    }
    return [...unique.values()];
  }catch{return [];}
}
export function writeGuestCart(storage:Pick<Storage,'setItem'>,items:CartItem[]){
  try{storage.setItem(GUEST_CART_KEY,JSON.stringify(items.map(({id,productId,unitId,unitName,unitMultiplier,unitPrice,qty,stock,checked})=>({id,productId,unitId,unitName,unitMultiplier,unitPrice,qty,stock,checked}))));}catch{}
}
export function mergeQuantity(current:number,guest:number,stock:number){
  return Math.min(Math.max(0,stock),99,Math.max(0,current)+Math.max(0,guest));
}
