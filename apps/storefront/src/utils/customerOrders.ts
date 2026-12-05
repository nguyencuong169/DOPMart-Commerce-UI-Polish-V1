import type { Product, CartItem } from '../types';
export const orderStatuses = [
  ['pending','Chờ xác nhận'], ['confirmed','Đã xác nhận'], ['shipping','Đang giao'],
  ['delivered','Đã giao'], ['cancelled','Đã hủy']
] as const;
export function normalizeOrderStatus(status:string) {
  const key=status==='completed'?'delivered':status;
  return {key,label:orderStatuses.find(([k])=>k===key)?.[1]??'Trạng thái chưa xác định'};
}
export function orderProgress(status:string) {
  return ['pending','confirmed','shipping','delivered'].indexOf(normalizeOrderStatus(status).key);
}
// Reorder only items still sold, and never exceed current inventory or cart limit.
export function planRebuy(items:{id:string;qty:number}[], products:Product[], cart:CartItem[]) {
  const requested=new Map<string,number>();
  for(const item of items)if(Number.isInteger(item.qty)&&item.qty>0)requested.set(item.id,(requested.get(item.id)??0)+item.qty);
  return [...requested].map(([id,qty])=>{
    const p=products.find(x=>x.id===id);
    const available=p?Math.max(0,Math.min(99,p.inventory?.quantity??99)-(cart.find(x=>x.id===id)?.qty??0)):0;
    return {id,name:p?.name??'Sản phẩm không còn bán',requested:qty,quantity:Math.min(qty,available)};
  });
}
