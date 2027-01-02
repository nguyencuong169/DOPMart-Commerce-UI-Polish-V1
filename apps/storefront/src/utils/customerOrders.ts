import type { Product, CartItem, ProductUnit } from '../types';
import type { Order } from '../stores/orders';
import { recordedUnitArtwork } from './productArtwork';

export const orderStatuses = [
  ['pending','Chờ xác nhận'], ['confirmed','Đã xác nhận'], ['shipping','Đang giao'],
  ['delivered','Đã giao'], ['cancelled','Đã hủy']
] as const;
export function normalizeOrderStatus(status:string) {
  const key=status==='completed'?'delivered':status;
  return {key,label:orderStatuses.find(([k])=>k===key)?.[1]??'Trạng thái chưa xác định'};
}
const shortOrderDate = new Intl.DateTimeFormat('vi-VN',{
  timeZone:'Asia/Ho_Chi_Minh',hour:'2-digit',minute:'2-digit',
  day:'2-digit',month:'2-digit',year:'numeric',hourCycle:'h23',
});
export function compactOrderDate(isoDate:string, fallback:string){
  const date=new Date(isoDate);
  return Number.isFinite(date.valueOf()) ? shortOrderDate.format(date) : fallback;
}
// Use the same reference on the account overview, history and receipt. Long
// generated IDs keep their distinctive suffix; this is presentation only.
export function compactOrderReference(id:string){
  return id.length <= 20 ? id : `…${id.slice(-8)}`;
}
export function orderReferenceSearch(input:string){
  const query=input.trim();
  // The display prefix does not belong to the original ID. Accept a pasted
  // reference, but preserve ordinary product and group-name search text.
  return query.match(/^#?(?:…|\.\.\.)([\w-]{8})$/)?.[1]
    ?? query.match(/^#([\w-]+)$/)?.[1]
    ?? query;
}
export function orderProgress(status:string) {
  return ['pending','confirmed','shipping','delivered'].indexOf(normalizeOrderStatus(status).key);
}
export type RebuyItem = {id:string;qty:number;unitId?:string|null;unitName?:string|null;unitMultiplier?:number|null;nameAtSale?:string|null;comboSignature?:string|null};
export type RebuySummaryRow = {orderId:string;createdAt:string;purchases:number;item:RebuyItem};
function componentSignature(rows:{productId:string;unitId?:string|null;unitName?:string|null;unitMultiplier:number;quantity:number}[],sets=1):string|null {
  if(!rows.length||!Number.isSafeInteger(sets)||sets<1)return null;
  const totals=new Map<string,number>();
  for(const r of rows){
    if(!Number.isSafeInteger(r.quantity)||r.quantity<1||!Number.isSafeInteger(r.unitMultiplier)||r.unitMultiplier<1)return null;
    const k=JSON.stringify([r.productId,r.unitId??'',r.unitName??'',r.unitMultiplier]);
    totals.set(k,(totals.get(k)??0)+r.quantity);
  }
  if([...totals.values()].some(q=>q%sets!==0))return null;
  return JSON.stringify([...totals].sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,q])=>[...JSON.parse(k),q/sets]));
}
const defaultUnit=(p:Product)=>p.units?.find(u=>u.isDefault)??p.units?.find(u=>u.multiplier===1);
function comboComponents(p:Product,byProduct:Map<string,Product>){
  return (p.comboItems??[]).flatMap(row=>{
    const item=byProduct.get(row.productId);if(!item)return [];
    const u=defaultUnit(item);
    return [{productId:item.id,unitId:u?.id??'',unitName:u?.name??item.unit,unitMultiplier:u?.multiplier??1,quantity:row.qty}];
  });
}
export function orderRebuyItems(order:Pick<Order,'items'|'combos'|'sellerOrders'>, receivedOnly = false, strict=false):RebuyItem[] {
  const parts = receivedOnly ? order.sellerOrders ?? [] : [];
  const delivered = new Set(parts.filter(p => normalizeOrderStatus(p.status).key === 'delivered').map(p => p.id));
  const received = (item: Order['items'][number]) => !parts.length || !!item.sellerOrderId && delivered.has(item.sellerOrderId);
  if(!order.combos?.length)return order.items.filter(received);
  const provenance = order.items.some(i => i.sourceComboId);
  const offers=order.combos.filter(c => {
    if (!parts.length) return true;
    const lines = order.items.filter(i => i.sourceComboId === c.comboId);
    if (lines.length) return lines.every(received);
    return !provenance && parts.some(p => p.partnerStoreId === null && delivered.has(p.id));
  }).map(c=>({id:'combo:'+c.comboId,qty:c.quantity,...(strict?{
    comboSignature:componentSignature(order.items.filter(i=>i.sourceComboId===c.comboId).map(i=>({productId:i.id,unitId:i.unitId,unitName:i.unitName,unitMultiplier:i.unitMultiplier??1,quantity:i.qty})),c.quantity)
  }:{})}));
  // Transitional snapshots without provenance cannot distinguish standalone lines safely.
  return [...offers,...(order.items.some(i=>i.sourceComboId)?order.items.filter(i=>!i.sourceComboId && received(i)):[])];
}

export function recordedOrderUnit(item:Pick<RebuyItem,"unitId"|"unitName"|"unitMultiplier">, product:Product, strict=false) {
  const units=product.units??[];
  const sameSize=(u:ProductUnit)=>item.unitMultiplier==null||u.multiplier===item.unitMultiplier;
  if(item.unitId)return units.find(u=>u.id===item.unitId&&sameSize(u))??null;
  if(item.unitName&&units.length){
    const matches=units.filter(u=>u.name===item.unitName&&sameSize(u));
    return matches.length===1?matches[0]:null;
  }
  if(units.length===1)return sameSize(units[0]!)?units[0]:null;
  if(units.length>1||(item.unitMultiplier??1)>1)return null; // Never guess a historical pack.
  if(strict&&product.category!=='combo'&&item.unitName&&item.unitName!==product.unit)return null;
  return undefined; // Product without sale-unit records, e.g. a combo.
}

// Keep each historical sale unit separate and draw down the same base stock across units.
export function planRebuy(items:RebuyItem[], products:Product[], cart:CartItem[], excluded:readonly string[]=[], options?:{strict:boolean;otherCart?:readonly CartItem[]}) {
  const byProduct=new Map(products.map(p=>[p.id,p]));
  const requested=new Map<string,{key:string;item:RebuyItem;unit:ProductUnit|null|undefined;requested:number}>();
  for(const item of items){
    if(!Number.isInteger(item.qty)||item.qty<=0)continue;
    const product=byProduct.get(item.id);
    const unit=product?recordedOrderUnit(item,product,options?.strict):null;
    const key=unit?.id?`${item.id}:${unit.id}`:unit===null&&(item.unitId||item.unitName)?JSON.stringify([item.id,item.unitId,item.unitName,item.unitMultiplier]):item.id;
    const previous=requested.get(key);
    if(previous)previous.requested+=item.qty;
    else requested.set(key,{key,item,unit,requested:item.qty});
  }
  const allocated=new Map<string,number>();
  const strict=options?.strict===true, allCart=[...cart,...(options?.otherCart??[])];
  const physical=new Map<string,number>(), offerCounts=new Map<string,number>();
  const stockOf=(id:string)=>Math.floor(byProduct.get(id)?.inventory?.availableQuantity??byProduct.get(id)?.inventory?.quantity??0);
  const rowProduct=(row:CartItem)=>row.productId??(byProduct.has(row.id)?row.id:[...byProduct.keys()].find(id=>row.id.startsWith(id+':'))??row.id);
  const rawUnit=(row:CartItem,id:string)=>row.unitId??(row.id===id?'':row.id.slice(id.length+1));
  const canonicalUnit=(p:Product,raw:string)=>raw||defaultUnit(p)?.id||'';
  const addPhysical=(id:string,q:number)=>physical.set(id,(physical.get(id)??0)+q);
  if(strict)for(const row of allCart){
    const id=rowProduct(row),p=byProduct.get(id);if(!p)continue;
    if(p.category==='combo'){
      offerCounts.set(id,(offerCounts.get(id)??0)+row.qty);
      for(const c of comboComponents(p,byProduct))addPhysical(c.productId,row.qty*c.quantity*c.unitMultiplier);
    }else{
      const u=p.units?.find(candidate=>candidate.id===canonicalUnit(p,rawUnit(row,id)));
      addPhysical(id,row.qty*(u?.multiplier??row.unitMultiplier??1));
    }
  }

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
    let quantity=p&&unit!==null?Math.max(0,Math.min(requested,99-inCart,Math.floor(availableBase/multiplier))):0;
    let comboChanged=false, liveSignature:string|null|undefined;
    if(strict&&p&&unit!==null){
      const ownCount=cart.filter(row=>rowProduct(row)===item.id&&canonicalUnit(p,rawUnit(row,item.id))===unitId).reduce((n,row)=>n+row.qty,0);
      if(p.category==='combo'){
        const c=comboComponents(p,byProduct);
        liveSignature=c.length===(p.comboItems??[]).length?componentSignature(c):null;
        comboChanged=item.comboSignature!==undefined&&(!item.comboSignature||item.comboSignature!==liveSignature);
        const physicalRoom=c.length?Math.min(...c.map(line=>Math.floor((stockOf(line.productId)-(physical.get(line.productId)??0))/(line.quantity*line.unitMultiplier)))):0;
        quantity=comboChanged?0:Math.max(0,Math.min(requested,99-ownCount,stockOf(p.id)-(offerCounts.get(p.id)??0),physicalRoom));
        if(quantity&&!excluded.includes(key)){
          offerCounts.set(p.id,(offerCounts.get(p.id)??0)+quantity);
          for(const line of c)addPhysical(line.productId,quantity*line.quantity*line.unitMultiplier);
        }
      }else{
        quantity=Math.max(0,Math.min(requested,99-ownCount,Math.floor((stockOf(p.id)-(physical.get(p.id)??0))/multiplier)));
        if(quantity&&!excluded.includes(key))addPhysical(p.id,quantity*multiplier);
      }
    }
    if(quantity&&!excluded.includes(key))allocated.set(item.id,(allocated.get(item.id)??0)+quantity*multiplier);
    return {id:item.id,key,unitId,unitName:unit?.name??item.unitName,unitMultiplier:multiplier,
      name:p?.name??item.nameAtSale??'Sản phẩm không còn bán',requested,quantity,unitPrice:unit===null?null:unit?.price??p?.price??null,
      unavailableUnit:!!p&&unit===null,...(strict?{comboChanged,comboSignature:liveSignature??undefined}:{})};
  });
}

export function summarizeRebuy(plan:ReturnType<typeof planRebuy>,excluded:readonly string[]=[]){
  const selected=plan.filter(row=>row.quantity>0&&!excluded.includes(row.key));
  return {selected,quantity:selected.reduce((sum,row)=>sum+row.quantity,0),
    subtotal:selected.reduce((sum,row)=>sum+row.quantity*(row.unitPrice??0),0)};
}

export function accountRebuyCards(orders:readonly Order[], products:Product[], cart:CartItem[], limit=4, options?:{strict:boolean;otherCart?:readonly CartItem[]}) {
  const catalog=new Map(products.map(product=>[product.id,product]));
  const seen=new Map<string, {orderId:string;row:ReturnType<typeof planRebuy>[number];purchases:number}>();
  const delivered=orders.filter(o=>normalizeOrderStatus(o.statusKey).key==='delivered')
    .sort((a,b)=>b.isoDate.localeCompare(a.isoDate));
  for(const order of delivered){
    const lines=orderRebuyItems(order, true);
    const candidates=planRebuy(lines,products,cart,[],options);
    const keys=candidates.map(row=>row.key);
    for(const candidate of candidates){
      if(!catalog.has(candidate.id))continue;
      const existing=seen.get(candidate.key);
      if(existing){existing.purchases++;continue;}
      // Each card proposes a single exact sale unit; other historical variants do
      // not consume that item's availability unless the customer selects them.
      const row=planRebuy(lines,products,cart,keys.filter(key=>key!==candidate.key),options)
        .find(item=>item.key===candidate.key)!;
      seen.set(candidate.key,{orderId:order.id,row,purchases:1});
    }
  }
  return [...seen.values()].sort((a,b)=>Number(b.row.quantity>0)-Number(a.row.quantity>0)||b.purchases-a.purchases)
    .slice(0,limit).map(card=>{
      const product=catalog.get(card.row.id)!;
      return {...card,artwork:recordedUnitArtwork(product,card.row)};
    });
}

// A server summary contains one candidate per resolved historical key, all
// delivered purchase counts, and the newest order's requested sale-unit quantity.
// Availability, exact current unit, price and imagery remain client-authoritative
// from the live catalog/cart, just as in the original accountRebuyCards.
export function accountRebuyCardsFromSummary(summary:readonly RebuySummaryRow[],products:Product[],cart:CartItem[],limit=4,options?:{strict:boolean;otherCart?:readonly CartItem[]}){
  const catalog=new Map(products.map(product=>[product.id,product]));
  const seen=new Map<string,{orderId:string;row:ReturnType<typeof planRebuy>[number];purchases:number}>();
  for(const candidate of summary){
    const product=catalog.get(candidate.item.id);
    if(!product)continue;
    const row=planRebuy([candidate.item],options?.strict?products:[product],cart,[],options)[0];
    if(!row)continue;
    // The summary uses current sale-unit identity at query time. If catalog
    // changes before rendering, avoid duplicate cards; newest remains first.
    const previous=seen.get(row.key);
    if(previous){previous.purchases+=candidate.purchases;continue;}
    seen.set(row.key,{orderId:candidate.orderId,row,purchases:candidate.purchases});
  }
  return [...seen.values()].sort((a,b)=>Number(b.row.quantity>0)-Number(a.row.quantity>0)||b.purchases-a.purchases)
    .slice(0,limit).map(card=>{
      const product=catalog.get(card.row.id)!;
      return {...card,artwork:recordedUnitArtwork(product,card.row)};
    });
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
