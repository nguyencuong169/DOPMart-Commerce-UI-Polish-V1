import { createHmac, timingSafeEqual } from 'node:crypto';
import { BadRequestException } from '@nestjs/common';
import { digest } from './security';

// One opaque, non-login identity per guest order; no shared guest history or wallet.
export const GUEST_CUSTOMER_PREFIX = 'dop-guest-order-';
export const isGuestCustomer=(id:string)=>id.startsWith(GUEST_CUSTOMER_PREFIX);
export const isGuestEmail=(email:string)=>email.endsWith('@dopmart.invalid');
export function guestIdentity(key:string) {
  const id=GUEST_CUSTOMER_PREFIX+digest(key);
  return {id,email:id+'@dopmart.invalid',name:'Khách đặt nhanh'};
}

export function guestKey(value: unknown) {
  if (typeof value !== 'string' || !/^[0-9a-f]{64}$/.test(value))
    throw new BadRequestException('Mã phiên đặt nhanh không hợp lệ.');
  return 'GUEST:' + digest(value);
}
export type GuestLine = {productId:string;unitId:string;quantity:number};
export function guestLines(value: unknown): GuestLine[] {
  if(!Array.isArray(value)||!value.length||value.length>100) throw new BadRequestException('Giỏ hàng không hợp lệ.');
  const seen=new Set<string>();
  let count=0;
  return value.map(raw=>{
    if(!raw||typeof raw!=='object'||typeof raw.productId!=='string'||!raw.productId.trim()||raw.productId.length>200||
       typeof raw.unitId!=='string'||raw.unitId.length>200||!Number.isInteger(raw.quantity)||raw.quantity<1||raw.quantity>99)
      throw new BadRequestException('Sản phẩm hoặc quy cách không hợp lệ.');
    const line={productId:raw.productId,unitId:raw.unitId,quantity:raw.quantity};
    const key=JSON.stringify([line.productId,line.unitId]);
    count+=line.quantity;
    if(seen.has(key)||count>200)throw new BadRequestException('Số lượng đặt nhanh không hợp lệ.');
    seen.add(key);return line;
  });
}
function text(value:unknown,max:number,required=false) {
  if(value===undefined&&!required)return '';
  if(typeof value!=='string'||value.length>max||required&&!value.trim())throw new BadRequestException('Thông tin nhận hàng không hợp lệ.');
  return value.trim();
}
export function guestDelivery(body: any) {
  if(body?.method==='pickup')return {method:'pickup' as const,recipient:'Khách đến lấy',phone:'',address:GUEST_PICKUP_ADDRESS};
  if(body?.method!=='delivery'||!['14','20'].includes(body.floor))throw new BadRequestException('Chọn điểm nhận hàng tầng 14 hoặc 20.');
  const recipient=text(body.name,120,true), phone=text(body.phone,30), note=text(body.note,200);
  if(phone && (!/^[+0-9(). -]+$/.test(phone)||phone.replace(/\D/g,'').length<8||phone.replace(/\D/g,'').length>15))
    throw new BadRequestException('Số điện thoại không hợp lệ.');
  return {method:'delivery' as const,recipient,phone,address:'DOP giao hàng · Tầng '+body.floor+(note?' · Ghi chú: '+note:'')};
}
export const GUEST_PICKUP_ADDRESS='Tự đến lấy tại DOP Mart';
export function guestReceipt(order:{id:string;total:number;status:string;address:string}) {
  return {id:order.id,total:order.total,status:order.status,method:order.address===GUEST_PICKUP_ADDRESS?'pickup':'delivery'};
}

// Recover only the purchase outcome, not receipt/contact details or the order replay key.
export function guestRecoveryProof(id:string) {
  const secret=process.env.JWT_SECRET;
  if(!secret||secret.length<32)throw Error('JWT_SECRET required');
  return createHmac('sha256',secret).update('guest-reconcile-v1:'+id).digest('hex');
}
export function validGuestRecoveryProof(id:string,proof:unknown) {
  return typeof proof==='string'&&/^[0-9a-f]{64}$/.test(proof)&&timingSafeEqual(Buffer.from(proof,'hex'),Buffer.from(guestRecoveryProof(id),'hex'));
}
