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

// All browser tabs share the guest basket. A short write lock covers only the
// local read/modify/write; network work is fenced by a durable request marker.
let guestLockDb:Promise<IDBDatabase>|undefined;
function guestLockDatabase(){
  guestLockDb??=new Promise<IDBDatabase>((resolve,reject)=>{
    const open=indexedDB.open('dopmart-guest-basket-v1',1);
    open.onupgradeneeded=()=>open.result.createObjectStore('lock');
    open.onsuccess=()=>resolve(open.result);
    open.onerror=()=>reject(open.error);
    open.onblocked=()=>reject(Error('Không thể đồng bộ giỏ khách.'));
  }).catch(e=>{guestLockDb=undefined;throw e;});
  return guestLockDb;
}
export async function withGuestBasketLock<T>(work:()=>T):Promise<Awaited<T>>{
  if(typeof navigator!=='undefined'&&navigator.locks)return await navigator.locks.request('dopmart-guest-basket-v1',work);
  // Web Locks require a secure context; IndexedDB readwrite transactions also
  // serialize short synchronous local edits on the office HTTP/LAN origin.
  const db=await guestLockDatabase();
  return await new Promise<Awaited<T>>((resolve,reject)=>{
    const tx=db.transaction('lock','readwrite'),request=tx.objectStore('lock').get(0);
    let output:T;
    request.onsuccess=()=>{try{output=work();}catch(e){reject(e);tx.abort();}};
    tx.oncomplete=()=>{Promise.resolve(output).then(resolve,reject);};
    tx.onerror=()=>reject(tx.error);
    tx.onabort=()=>reject(tx.error??Error('Không thể đồng bộ giỏ khách.'));
  });
}

export const GUEST_CLAIM_KEY='dop_guest_cart_claim_v1';
export type GuestClaimRequest={requestId:string;productId:string;unitId:string;quantity:number;unitMultiplier?:number};
export type GuestClaim={owner:string;id:string;request:GuestClaimRequest;restoreUnchecked:boolean;before?:string;after?:string};
export const guestRequestId=()=>{
  const bytes=crypto.getRandomValues(new Uint8Array(16));bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;
  const hex=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
  return hex.slice(0,8)+'-'+hex.slice(8,12)+'-'+hex.slice(12,16)+'-'+hex.slice(16,20)+'-'+hex.slice(20);
};
export function readGuestClaim(storage:Pick<Storage,'getItem'>):GuestClaim|null{
  try{
    const op=JSON.parse(storage.getItem(GUEST_CLAIM_KEY)??'null'),r=op?.request;
    return op&&typeof op.owner==='string'&&op.owner&&typeof op.id==='string'&&r&&
      typeof r.requestId==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(r.requestId)&&
      typeof r.productId==='string'&&typeof r.unitId==='string'&&Number.isInteger(r.quantity)&&r.quantity>0&&r.quantity<=99?op:null;
  }catch{return null;}
}
export function saveGuestClaim(storage:Pick<Storage,'setItem'|'getItem'>,op:GuestClaim){
  storage.setItem(GUEST_CLAIM_KEY,JSON.stringify(op));
  if(readGuestClaim(storage)?.request.requestId!==op.request.requestId)throw Error('Chưa lưu được yêu cầu chuyển giỏ.');
}
