import type { Product, CartItem, ProductUnit } from '../types';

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
type RebuyItem = {id:string;qty:number;unitId?:string|null;unitName?:string|null;unitMultiplier?:number;nameAtSale?:string|null};
function currentUnit(item:RebuyItem, product:Product) {
  const units=product.units??[];
  const sameSize=(u:ProductUnit)=>item.unitMultiplier==null||u.multiplier===item.unitMultiplier;
  if(item.unitId)return units.find(u=>u.id===item.unitId&&sameSize(u))??null;
  if(item.unitName&&units.length){
    const matches=units.filter(u=>u.name===item.unitName&&sameSize(u));
    return matches.length===1?matches[0]:null;
  }
  if(units.length===1)return sameSize(units[0]!)?units[0]:null;
  if(units.length>1||(item.unitMultiplier??1)>1)return null; // Never guess a historical pack.
  return undefined; // Product without sale-unit records, e.g. a combo.
}

// Keep each historical sale unit separate and draw down the same base stock across units.
export function planRebuy(items:RebuyItem[], products:Product[], cart:CartItem[], excluded:readonly string[]=[]) {
  const byProduct=new Map(products.map(p=>[p.id,p]));
  const requested=new Map<string,{key:string;item:RebuyItem;unit:ProductUnit|null|undefined;requested:number}>();
  for(const item of items){
    if(!Number.isInteger(item.qty)||item.qty<=0)continue;
    const product=byProduct.get(item.id);
    const unit=product?currentUnit(item,product):null;
    const key=unit?.id?`${item.id}:${unit.id}`:unit===null&&(item.unitId||item.unitName)?JSON.stringify([item.id,item.unitId,item.unitName,item.unitMultiplier]):item.id;
    const previous=requested.get(key);
    if(previous)previous.requested+=item.qty;
    else requested.set(key,{key,item,unit,requested:item.qty});
  }
  const allocated=new Map<string,number>();
  return [...requested.values()].map(({key,item,unit,requested})=>{
    const p=byProduct.get(item.id),unitId=unit?.id??'', multiplier=unit?.multiplier??1;
    let inCart=0,baseInCart=0;
    for(const row of cart){
      if(row.productId?row.productId!==item.id:row.id!==item.id&&!row.id.startsWith(item.id+':'))continue;
      const rowUnitId=row.unitId??(row.id===item.id?'':row.id.slice(item.id.length+1));
      const rowMultiplier=row.unitMultiplier??p?.units?.find(u=>u.id===rowUnitId)?.multiplier??1;
      baseInCart+=row.qty*rowMultiplier;
      if(rowUnitId===unitId)inCart+=row.qty;
    }
    const availableBase=Math.floor(p?.inventory?.availableQuantity??p?.inventory?.quantity??0)-baseInCart-(allocated.get(item.id)??0);
    const quantity=p&&unit!==null?Math.max(0,Math.min(requested,99-inCart,Math.floor(availableBase/multiplier))):0;
    if(quantity&&!excluded.includes(key))allocated.set(item.id,(allocated.get(item.id)??0)+quantity*multiplier);
    return {id:item.id,key,unitId,unitName:unit?.name??item.unitName,unitMultiplier:multiplier,
      name:p?.name??item.nameAtSale??'Sản phẩm không còn bán',requested,quantity,unitPrice:unit===null?null:unit?.price??p?.price??null,
      unavailableUnit:!!p&&unit===null};
  });
}

export function summarizeRebuy(plan:ReturnType<typeof planRebuy>,excluded:readonly string[]=[]){
  const selected=plan.filter(row=>row.quantity>0&&!excluded.includes(row.key));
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
