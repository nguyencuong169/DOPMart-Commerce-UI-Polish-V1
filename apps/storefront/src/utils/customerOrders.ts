import type { Product, CartItem } from '../types';
import { stockLimit } from './guestCart';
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
    const available=p?Math.max(0,stockLimit(p)-(cart.find(x=>x.id===id)?.qty??0)):0;
    return {id,name:p?.name??'Sản phẩm không còn bán',requested:qty,quantity:Math.min(qty,available),unitPrice:p?.price??null};
  });
}

export function summarizeRebuy(plan:ReturnType<typeof planRebuy>,excluded:readonly string[]=[]){
  const selected=plan.filter(row=>row.quantity>0&&!excluded.includes(row.id));
  return {selected,quantity:selected.reduce((sum,row)=>sum+row.quantity,0),
    subtotal:selected.reduce((sum,row)=>sum+row.quantity*(row.unitPrice??0),0)};
}

export function isActiveOrder(status:string){
  return ['pending','confirmed','shipping'].includes(normalizeOrderStatus(status).key);
}
export function matchesOrderStatus(status:string,filter:string){
  return filter==='all'||(filter==='active'?isActiveOrder(status):normalizeOrderStatus(status).key===filter);
}
export function orderStatusMessage(status:string){
  switch(normalizeOrderStatus(status).key){
    case 'pending':return 'Đơn hàng đã được tiếp nhận, đang chờ cửa hàng xác nhận.';
    case 'confirmed':return 'Cửa hàng đã xác nhận đơn hàng.';
    case 'shipping':return 'Đơn hàng đang trên đường giao đến bạn.';
    case 'delivered':return 'Đơn hàng đã được giao.';
    case 'cancelled':return 'Đơn hàng đã được hủy.';
    default:return 'Chưa có thông tin trạng thái mới.';
  }
}
