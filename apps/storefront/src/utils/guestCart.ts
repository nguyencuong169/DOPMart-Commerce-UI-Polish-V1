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
  try{storage.setItem(GUEST_CART_KEY,JSON.stringify(items.map(({id,productId,unitId,unitName,unitMultiplier,unitPrice,qty,stock,checked})=>({id,productId,unitId,unitName,unitMultiplier,unitPrice,qty,stock,checked}))));return true;}catch{return false;}
}
export const guestCartFingerprint=(rows:CartItem[])=>JSON.stringify(rows);
export function verifyGuestCartWrite(storage:Pick<Storage,'setItem'|'getItem'>,rows:CartItem[]){
  if(!writeGuestCart(storage,rows)||guestCartFingerprint(readGuestCart(storage))!==guestCartFingerprint(rows))
    throw Error('Chưa lưu được giỏ khách. Hãy kiểm tra lại trước khi tiếp tục.');
}
export function mergeQuantity(current:number,guest:number,stock:number){
  return Math.min(Math.max(0,stock),99,Math.max(0,current)+Math.max(0,guest));
}

// A transfer is an absolute cart PUT, not an increment. Keep its intended
// quantity in the current tab to reconcile a lost response without adding twice.
export const GUEST_TRANSFER_KEY='dop_guest_cart_transfer_v1';
export type GuestTransfer={owner:string;id:string;quantity:number;target:number;lineKey?:string;before?:string;after?:string;restoreUnchecked?:boolean};
export function readGuestTransfer(storage:Pick<Storage,'getItem'>):GuestTransfer|null {
  try {
    const row=JSON.parse(storage.getItem(GUEST_TRANSFER_KEY)??'null');
    return row&&typeof row.owner==='string'&&row.owner&&typeof row.id==='string'&&row.id&&
      Number.isInteger(row.quantity)&&row.quantity>0&&Number.isInteger(row.target)&&row.target>=row.quantity?row:null;
  }catch{return null;}
}
export function subtractGuestQuantity(cart:CartItem[],id:string,quantity:number):CartItem[]{
  return cart.flatMap(row=>row.id!==id?[row]:row.qty>quantity?[{...row,qty:row.qty-quantity}]:[]);
}
