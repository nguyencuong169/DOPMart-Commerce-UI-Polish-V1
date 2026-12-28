import type { CartItem } from '../types';
import { readGuestCart, guestCartFingerprint, verifyGuestCartWrite } from './guestCart';
import { withTimeoutSignal } from '../../../request-timeout';
export type GuestLine = {productId:string;unitId:string;quantity:number};
export type GuestDisplayLine = GuestLine & {name:string;unitName?:string;unitPrice:number;partner?:boolean;image?:string;imagePath?:string|null};
export type GuestDelivery = {method:'pickup'} | {method:'delivery';name:string;phone:string;floor:'14'|'20';note:string};
export type GuestQuote = {subtotal:number;shippingFee:number;total:number;reviewToken:string;items:GuestDisplayLine[]};
export type GuestReceipt = {id:string;total:number;status:string;method:'pickup'|'delivery';expiresAt?:string|null;statusKey?:string};
export type GuestAttempt = {key:string;lines:GuestLine[];delivery:GuestDelivery;reviewToken:string;expectedTotal:number};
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
  try { const r=JSON.parse(storage.getItem(guestReceiptKey)??'null');return r&&typeof r.id==='string'&&Number.isSafeInteger(r.total)&&['pickup','delivery'].includes(r.method)?r:null; }catch{return null;}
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
export async function guestRequest<T>(base:string,path:'quote'|'checkout'|'status',body:unknown):Promise<T>{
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
