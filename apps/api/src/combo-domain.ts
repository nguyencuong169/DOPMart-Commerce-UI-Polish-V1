import { createHash } from 'node:crypto';
import { partnerStoreIsOpen, type PartnerStoreStateLike } from './partner-store.ts';
import { resolveSaleUnit, type SaleUnit } from './sale-unit.ts';
/** A managed combo is a purchasable offer, not an independent inventory SKU. */
export const COMBO_PREFIX='combo:';
export const comboProductId=(id:string)=>COMBO_PREFIX+id;
export const managedComboId=(id:string)=>id.startsWith(COMBO_PREFIX)?id.slice(COMBO_PREFIX.length):null;
/** A regular line may append a sale-unit suffix; a managed combo ID already contains a colon. */
export const cartProductIdFromSelectionKey=(key:string)=>managedComboId(key)!==null?key:key.split(':',1)[0];


type Component={productId:string;qty:number;discountPct?:number|null;product:{id:string;name:string;price:number;unit?:string;units?:SaleUnit[];active:boolean;category:string;partnerStore?:Pick<PartnerStoreStateLike,'status'|'dailyHours'|'ownerCustomerId'|'ownerPaused'>|null;inventory?:{quantity:number;reservedQuantity?:number}|null}};
export type ComboOffer={id:string;name:string;desc:string|null;comboPrice:number;isActive:boolean;status:string;startDate:Date|null;endDate:Date|null;quantityLimit:number;quantitySold:number;dailyHours?:string|null;items:Component[]};

export function comboComponentUnit(c:Component){return resolveSaleUnit(c.product)!;}
const baseNeeded=(c:Component)=>c.qty*comboComponentUnit(c).multiplier;

export function comboHoursValid(hours:string){
 return /^([01]\d|2[0-3]):[0-5]\d\s*[-–—]\s*([01]\d|2[0-3]):[0-5]\d$/.test(hours.trim());
}
function withinDailyHours(hours:string|null|undefined,now:Date){
 if(!hours?.trim())return true;
 if(!comboHoursValid(hours))return false;
 const [start,end]=hours.trim().split(/\s*[-–—]\s*/).map(t=>{const [h,m]=t.split(':').map(Number);return h*60+m;});
 const local=new Date(now.getTime()+7*3600000),minute=local.getUTCHours()*60+local.getUTCMinutes();
 return start<=end?minute>=start&&minute<=end:minute>=start||minute<=end;
}
export function comboIsVisible(c:ComboOffer,now=new Date()){
 return c.isActive&&c.status==='active'&&withinDailyHours(c.dailyHours,now)&&(!c.startDate||c.startDate<=now)&&(!c.endDate||c.endDate>=now)&&
  Number.isSafeInteger(c.comboPrice)&&c.comboPrice>0&&c.items.length>=2&&
  new Set(c.items.map(i=>i.productId)).size===c.items.length&&
  c.items.every(i=>i.product.active&&i.product.category!=='combo'&&!i.product.partnerStore?.ownerCustomerId&&(!i.product.partnerStore||partnerStoreIsOpen(i.product.partnerStore,now))&&Number.isSafeInteger(i.qty)&&i.qty>0&&Number.isSafeInteger(comboComponentUnit(i).price)&&comboComponentUnit(i).price>=0&&Number.isSafeInteger(baseNeeded(i))&&baseNeeded(i)>0);
}
export function comboAvailabilityReason(c:ComboOffer,now=new Date()){
 if(!c.isActive||c.status!=='active')return 'paused';
 if((c.startDate&&c.startDate>now)||(c.endDate&&c.endDate<now)||!withinDailyHours(c.dailyHours,now))return 'scheduled';
 if(!comboIsVisible(c,now))return 'invalid';
 if(c.quantityLimit>0&&c.quantitySold>=c.quantityLimit)return 'limit';
 if(c.items.some(i=>((i.product.inventory?.quantity??0)-(i.product.inventory?.reservedQuantity??0))<baseNeeded(i)))return 'stock';
 return 'available';
}
export function comboAvailable(c:ComboOffer,now=new Date(),cap=99){
 if(!comboIsVisible(c,now))return 0;
 return Math.max(0,Math.min(cap,c.quantityLimit>0?c.quantityLimit-c.quantitySold:cap,...c.items.map(i=>Math.floor(((i.product.inventory?.quantity??0)-(i.product.inventory?.reservedQuantity??0))/baseNeeded(i)))));
}
/** Per-component amounts at the published price. Percentages determine
 * weights only. Round the net (as in the editor), then keep the last đồng
 * on the last component, including when all current prices are zero. */
export function comboLineTotals(c:ComboOffer,quantity=1){
 const total=c.comboPrice*quantity;
 const hasExplicitDiscounts=c.items.every(i=>i.discountPct!==null&&i.discountPct!==undefined);
 const weights=c.items.map(i=>{const gross=comboComponentUnit(i).price*i.qty;return hasExplicitDiscounts?Math.round(gross*(100-i.discountPct!)/100):gross;});
 const allocationBase=weights.reduce((n,w)=>n+w,0);
 if(!Number.isSafeInteger(allocationBase))throw Error('Combo allocation');
 let allocated=0;
 return weights.map((weight,index)=>{
  const amount=index===weights.length-1 ? total-allocated :
   Number(BigInt(total)*BigInt(allocationBase?weight:1)/BigInt(allocationBase||weights.length));
  allocated+=amount;
  return amount;
 });
}

/** Current physical demand and an opaque, stable purchase-terms token.
 * Stock is deliberately not signed: a concurrent stock-only change is allowed
 * if the authoritative whole-group plan still fits. Names, selected units,
 * pack factors, retail and allocated prices are part of the reviewed offer. */
export function comboPurchaseTerms(c:ComboOffer) {
 const amounts=comboLineTotals(c);
 const components=c.items.map((item,index)=>{
  const sale=comboComponentUnit(item);
  return {productId:item.productId,qty:item.qty,unitId:sale.id,multiplier:sale.multiplier,
   name:item.product.name,unitName:sale.name,unitPrice:sale.price,lineNet:amounts[index],
   availableBase:Math.max(0,(item.product.inventory?.quantity??0)-(item.product.inventory?.reservedQuantity??0))};
 }).sort((a,b)=>a.productId<b.productId?-1:a.productId>b.productId?1:0);
 const terms=[c.id,c.name,c.comboPrice,components.map(({availableBase,...part})=>part)];
 return {signature:createHash('sha256').update(JSON.stringify(terms)).digest('hex'),components};
}

export function comboSummary(c:ComboOffer,now=new Date()){
 const amounts=comboLineTotals(c);
 const lines=c.items.map((item,index)=>{
  const {product,qty,discountPct}=item;
  const sale=comboComponentUnit(item);
  const lineGross=sale.price*qty;
  const lineNet=amounts[index];
  const stock=Math.max(0,(product.inventory?.quantity??0)-(product.inventory?.reservedQuantity??0));
  return {productId:product.id,sku:product.id,name:product.name,unit:sale.name,
   unitMultiplier:sale.multiplier,qty,retailPrice:sale.price,lineGross,discountPct,
   lineNet,lineDiscount:lineGross-lineNet,imagePath:sale.imagePath??null,
   maxBundlesBySku:qty>0?Math.floor(stock/(qty*sale.multiplier)):0};
 });
 const totalRetail=lines.reduce((sum,line)=>sum+line.lineGross,0);
 const totalDiscount=Math.max(0,totalRetail-c.comboPrice);
 // Never advertise a larger percentage than the actual saving (V1/V3).
 const savePct=totalRetail?Math.floor(totalDiscount*100/totalRetail):0;
 const availableSets=comboAvailable(c,now,Number.MAX_SAFE_INTEGER);
 return {offerSignature:comboPurchaseTerms(c).signature,itemsResolved:lines,totalRetail,totalDiscount,savePct,availableSets,
  availabilityReason:comboAvailabilityReason(c,now),
  quantityRemaining:c.quantityLimit>0?Math.max(0,c.quantityLimit-c.quantitySold):availableSets};
}

export function comboProduct(c:ComboOffer,now=new Date()){
 const amounts=comboLineTotals(c);
 const retail=c.items.reduce((n,i)=>n+comboComponentUnit(i).price*i.qty,0);
 return {id:comboProductId(c.id),name:c.name,price:c.comboPrice,oldPrice:retail>c.comboPrice?retail:null,
  category:'combo',badge:'',isNew:false,isFeatured:false,desc:c.desc??'',unit:'gói',
  brand:'',origin:'',shelfLife:'',calories:'',sugar:'',sodium:'',protein:'',
  active:comboIsVisible(c,now),inventory:{quantity:comboAvailable(c,now)},comboPurchase:comboPurchaseTerms(c),
  comboItems:c.items.map((i,index)=>({productId:i.productId,qty:i.qty,lineNet:amounts[index]}))};
}

/** Expand an offer into physical stock/order lines, preserving its exact sale price.
 * Whole-VND rounding can require two unit prices for the same component. */
export function comboOrderLines(c:ComboOffer,quantity:number,now=new Date()){
 if(!Number.isSafeInteger(quantity)||quantity<1||quantity>comboAvailable(c,now))throw Error('Combo unavailable');
 const total=c.comboPrice*quantity;
 if(!Number.isSafeInteger(total)||total>2_000_000_000)throw Error('Combo total');

 const amounts=comboLineTotals(c,quantity);
 return c.items.flatMap((i,index)=>{
  const sale=comboComponentUnit(i);
  const fields={productId:i.productId,unitId:sale.id||null,unitName:sale.name||null,unitMultiplier:sale.multiplier};
  const count=i.qty*quantity;
  if(!Number.isSafeInteger(count)||count>2147483647)throw Error('Combo quantity');
  const lineTotal=amounts[index];
  const unit=Math.floor(lineTotal/count), remainder=lineTotal%count;
  return [
   ...(count>remainder?[{...fields,quantity:count-remainder,unitPrice:unit}]:[]),
   ...(remainder?[{...fields,quantity:remainder,unitPrice:unit+1}]:[]),
  ];
 });
}
