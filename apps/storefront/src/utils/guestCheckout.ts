import type { CartItem } from '../types';
import { readGuestCart, guestCartFingerprint, verifyGuestCartWrite } from './guestCart';
import { withTimeoutSignal } from '../../../request-timeout';
export type GuestLine = {productId:string;unitId:string;quantity:number};
export type GuestDisplayLine = GuestLine & {name:string;unitName?:string;unitPrice:number;partner?:boolean;image?:string;imagePath?:string|null};
export type GuestDelivery = {method:'pickup'} | {method:'delivery';name:string;phone:string;floor:'14'|'20';note:string};
export type GuestQuote = {subtotal:number;shippingFee:number;total:number;reviewToken:string;items:GuestDisplayLine[];recoveryId?:string;recoveryProof?:string};
export type GuestReceipt = {id:string;total:number;status:string;method:'pickup'|'delivery';expiresAt?:string|null;statusKey?:string};
export type GuestAttempt = {key:string;lines:GuestLine[];delivery:GuestDelivery;reviewToken:string;expectedTotal:number};
const isMoney=(value:unknown): value is number => typeof value==='number' && Number.isSafeInteger(value) && value>=0;
const record=(value:unknown): value is Record<string,unknown> => !!value && typeof value==='object' && !Array.isArray(value);

/** A 2xx response is not a quote unless its complete basket and payable amount agree. */
export function isGuestQuote(value:unknown, expected:readonly GuestLine[]): value is GuestQuote {
  if(!expected.length||!record(value)||!isMoney(value.subtotal)||value.shippingFee!==0||value.total!==value.subtotal||
    typeof value.reviewToken!=='string'||!value.reviewToken.trim()||!Array.isArray(value.items)||value.items.length!==expected.length)return false;
  const remaining=new Map(expected.map(line=>[JSON.stringify([line.productId,line.unitId]),line.quantity]));
  if(remaining.size!==expected.length)return false;
  let subtotal=0;
  for(const item of value.items){
    if(!record(item)||typeof item.productId!=='string'||typeof item.unitId!=='string'||
      typeof item.name!=='string'||!item.name.trim()||!isMoney(item.unitPrice)||
      typeof item.quantity!=='number'||!Number.isSafeInteger(item.quantity)||item.quantity<1)return false;
    const id=JSON.stringify([item.productId,item.unitId]);
    if(remaining.get(id)!==item.quantity)return false;
    remaining.delete(id);
    subtotal+=item.unitPrice*item.quantity;
  }
  return remaining.size===0&&Number.isSafeInteger(subtotal)&&subtotal===value.subtotal;
}
export function isGuestReceipt(value:unknown): value is GuestReceipt {
  return record(value)&&typeof value.id==='string'&&!!value.id.trim()&&isMoney(value.total)&&
    (value.method==='pickup'||value.method==='delivery')&&
    typeof value.status==='string'&&['pending','confirmed','shipping','completed','cancelled'].includes(value.status)&&
    (value.expiresAt===undefined||value.expiresAt===null||
      (typeof value.expiresAt==='string'&&Number.isFinite(Date.parse(value.expiresAt))));
}
export const pendingGuestKey='dop_guest_checkout_pending_v1';
export const guestReceiptKey='dop_guest_checkout_receipt_v1';
// Keep only the recovery outcome in this tab so reloading a signed-in recovery
// cannot silently switch to the account's checkout or lose the transfer choice.
export const guestHandoffKey='dop_guest_checkout_handoff_v1';
export type GuestHandoff = ({kind:'receipt'} | {kind:'review';message:string}) & {deferred?:boolean};
export function readGuestHandoff(storage:Pick<Storage,'getItem'>):GuestHandoff|null {
  try {
    const row=JSON.parse(storage.getItem(guestHandoffKey)??'null');
    if(row?.kind==='receipt')return {kind:'receipt',deferred:row.deferred===true};
    if(row?.kind==='review'&&typeof row.message==='string')return {kind:'review',message:row.message,deferred:row.deferred===true};
  }catch{}
  return null;
}
export function saveGuestHandoff(storage:Pick<Storage,'setItem'>,outcome:GuestHandoff){
  storage.setItem(guestHandoffKey,JSON.stringify(outcome));
}
export function readGuestReceipt(storage:Pick<Storage,'getItem'>):GuestReceipt|null {
  try { const r=JSON.parse(storage.getItem(guestReceiptKey)??'null');return isGuestReceipt(r)?r:null; }catch{return null;}
}
export const newGuestKey=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
export const plainGuestLines=(rows:GuestDisplayLine[])=>rows.map(({productId,unitId,quantity})=>({productId,unitId,quantity}));
export function readGuestAttempt(storage:Pick<Storage,'getItem'>):GuestAttempt|null {
  try {
    const a=JSON.parse(storage.getItem(pendingGuestKey)??'null');
    return a&&/^[0-9a-f]{64}$/.test(a.key)&&Array.isArray(a.lines)&&a.lines.length&&a.delivery&&typeof a.reviewToken==='string'&&Number.isSafeInteger(a.expectedTotal)?a:null;
  }catch{return null;}
}
export function subtractGuestOrder(cart:CartItem[],lines:GuestLine[]):CartItem[]{
  return cart.flatMap(row=>{
    const purchased=lines.find(l=>l.productId===(row.productId||row.id.split(':')[0])&&l.unitId===(row.unitId||''));
    if(!purchased)return [row];
    const qty=row.qty-purchased.quantity;
    return qty>0?[{...row,qty}]:[];
  });
}
// A confirmed receipt can be interrupted between persisting the guest cart and
// clearing the capability. Keep before/after fingerprints in this same tab, so
// re-entering never consumes the same quantities twice. No capability or contact
// details leave sessionStorage.
export const guestConsumptionKey='dop_guest_checkout_consumption_v1';
export function consumeGuestPurchase(storage:Pick<Storage,'getItem'|'setItem'>,cart:Pick<Storage,'getItem'|'setItem'>,attempt:GuestAttempt):CartItem[]{
  const current=readGuestCart(cart);
  const before=guestCartFingerprint(current);
  let marker:{key:string;before:string;after:string}|null=null;
  try{marker=JSON.parse(storage.getItem(guestConsumptionKey)??'null');}catch{}
  if(marker?.key===attempt.key){
    if(before===marker.after)return current;
    if(before!==marker.before)throw Error('Giỏ khách đã thay đổi trong lúc xác nhận đơn. Hãy kiểm tra lại trước khi chuyển giỏ.');
  }
  const remaining=subtractGuestOrder(current,attempt.lines);
  const after=guestCartFingerprint(remaining);
  if(marker?.key===attempt.key&&after!==marker.after)throw Error('Chưa xác nhận được số lượng còn lại trong giỏ khách.');
  storage.setItem(guestConsumptionKey,JSON.stringify({key:attempt.key,before,after}));
  verifyGuestCartWrite(cart,remaining);
  return remaining;
}
// A cancellation can be discovered after a receipt consumed the basket but
// before the pending marker was released. Restore the exact pre-write basket
// only when the saved fingerprints still match, never merge guessed quantities.
export function restoreGuestPurchase(storage:Pick<Storage,'getItem'>,cart:Pick<Storage,'getItem'|'setItem'>,attempt:GuestAttempt):CartItem[]{
  const current=readGuestCart(cart),fingerprint=guestCartFingerprint(current);
  let marker:{key:string;before:string;after:string}|null=null;
  try{marker=JSON.parse(storage.getItem(guestConsumptionKey)??'null');}catch{}
  if(marker?.key!==attempt.key||fingerprint===marker.before)return current;
  if(fingerprint!==marker.after)throw Error('Đơn đã thay đổi và giỏ khách cũng đã thay đổi. Hãy kiểm tra lại trước khi chuyển giỏ.');
  const before=readGuestCart({getItem:()=>marker!.before});
  if(guestCartFingerprint(before)!==marker.before)throw Error('Chưa xác nhận được giỏ khách trước đó.');
  verifyGuestCartWrite(cart,before);
  return before;
}
export async function guestRequest<T>(base:string,path:'quote'|'checkout'|'status'|'reconcile',body:unknown):Promise<T>{
  const deadline=withTimeoutSignal(undefined,30000);
  try{
    const response=await fetch(base.replace(/\/$/,'')+'/commerce/guest/'+path,{
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:deadline.signal,cache:'no-store',credentials:'omit',
    });
    const json=await response.json().catch(()=>null);
    if(!response.ok)throw Object.assign(new Error(typeof json?.message==='string'?json.message:'Chưa kết nối được DOP Mart.'),{status:response.status,code:json?.code});
    if(!json)throw new Error('Chưa nhận được phản hồi.');
    return json as T;
  }finally{deadline.cleanup();}
}

// Only a signed, outcome-only recovery proof and product quantities are shared.
// The actual order capability, delivery details and full payload stay in the tab.
export const sharedGuestCheckoutKey='dop_guest_checkout_fence_v1';
export const sharedGuestTabKey='dop_guest_checkout_fence_tab_v1';
export type SharedGuestCheckout={id:string;proof?:string;lines:GuestLine[]};
export function readSharedGuestCheckout(storage:Pick<Storage,'getItem'>):SharedGuestCheckout|null{
  try{
    const f=JSON.parse(storage.getItem(sharedGuestCheckoutKey)??'null');
    return f&&typeof f.id==='string'&&/^[0-9a-f]{64}$/.test(f.id)&&Array.isArray(f.lines)&&f.lines.length&&
      f.lines.every((l:GuestLine)=>typeof l.productId==='string'&&typeof l.unitId==='string'&&Number.isInteger(l.quantity)&&l.quantity>0)?f:null;
  }catch{return null;}
}
export function saveSharedGuestCheckout(storage:Pick<Storage,'getItem'|'setItem'>,fence:SharedGuestCheckout){
  storage.setItem(sharedGuestCheckoutKey,JSON.stringify(fence));
  if(readSharedGuestCheckout(storage)?.id!==fence.id)throw Error('Chưa lưu được phiên đặt hàng.');
}
/** Caller holds the browser basket lock. A missing/replaced fence means another tab
 * already resolved it; never subtract again. Retain the marker on storage failure. */
export function finishSharedGuestCheckout(storage:Storage,id:string,consumed:boolean):CartItem[]{
  const fence=readSharedGuestCheckout(storage);
  if(!fence||fence.id!==id)return readGuestCart(storage);
  const attempt:GuestAttempt={key:id,lines:fence.lines,delivery:{method:'pickup'},reviewToken:'',expectedTotal:0};
  const rows=consumed?consumeGuestPurchase(storage,storage,attempt):restoreGuestPurchase(storage,storage,attempt);
  storage.removeItem(sharedGuestCheckoutKey);
  storage.removeItem(guestConsumptionKey);
  return rows;
}
