import type { CartItem } from '../types';
import { withTimeoutSignal } from '../../../request-timeout';
export type GuestLine = {productId:string;unitId:string;quantity:number};
export type GuestDisplayLine = GuestLine & {name:string;unitName?:string;unitPrice:number;partner?:boolean;image?:string};
export type GuestDelivery = {method:'pickup'} | {method:'delivery';name:string;phone:string;floor:'14'|'20';note:string};
export type GuestQuote = {subtotal:number;shippingFee:number;total:number;reviewToken:string;items:GuestDisplayLine[]};
export type GuestReceipt = {id:string;total:number;status:string;method:'pickup'|'delivery';expiresAt?:string|null;statusKey?:string};
export type GuestAttempt = {key:string;lines:GuestLine[];delivery:GuestDelivery;reviewToken:string;expectedTotal:number};
export const pendingGuestKey='dop_guest_checkout_pending_v1';
export const guestReceiptKey='dop_guest_checkout_receipt_v1';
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
