export type SellerSource = 'all' | 'dop' | 'partner'
export interface SellerSummary { id:string; name:string; isOpenNow?:boolean; selfFulfilled?:boolean; logo?:string }
export const DOP_MART = 'DOP Mart'
export const sellerSourceChoices = [
 ['all','Tất cả'],['dop',DOP_MART],['partner','Gian hàng liên kết'],
] as const

export const parseSellerSource=(value:unknown):SellerSource=>value==='dop'||value==='partner'?value:'all'
export const validSellerId=(value:unknown):value is string=>typeof value==='string'
 &&value.length>=2&&value.length<=64&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)

export function readSellerSummary(value:unknown):SellerSummary|undefined {
 if(!value||typeof value!=='object'||Array.isArray(value))return
 const raw=value as Record<string,unknown>
 if(!validSellerId(raw.id)||typeof raw.name!=='string'||!raw.name.trim())return
 return {id:raw.id,name:raw.name.trim(),
  ...(typeof raw.isOpenNow==='boolean'?{isOpenNow:raw.isOpenNow}:{}),
  ...(typeof raw.selfFulfilled==='boolean'?{selfFulfilled:raw.selfFulfilled}:{})}
}
export const sellerHref=(id:string)=>'#gian-hang?quay='+encodeURIComponent(id)
export const sellerSourceMatches=(source:SellerSource|undefined,seller?:SellerSummary|null)=>
 source==='dop'?!seller:source==='partner'?!!seller:true

type SellerGroup<T>={id:string|null;name:string;rows:T[]}
export function groupSellerRows<T>(rows:readonly T[],sellerOf:(row:T)=>SellerSummary|undefined):SellerGroup<T>[] {
 const groups=new Map<string|null,SellerGroup<T>>()
 for(const row of rows){
  const seller=sellerOf(row),id=seller?.id??null
  let group=groups.get(id)
  if(!group){group={id,name:seller?.name??DOP_MART,rows:[]};groups.set(id,group)}
  group.rows.push(row)
 }
 return [...groups.values()]
}

/** Restrict applied seller codes to the reviewed basket and trim empty fields. */
export function scopedSellerCodes<T>(groups:readonly SellerGroup<T>[],values:Readonly<Record<string,string>>){
 return Object.fromEntries(groups.flatMap(({id})=>{
  const code=id&&Object.hasOwn(values,id)?values[id]?.trim().toUpperCase().slice(0,50):''
  return id&&code?[[id,code]]:[]
 }))
}

export interface SellerOrderSummary {
 partnerStoreId:string|null; sellerName:string; subtotal:number; shippingFee:number; discount:number;
 total:number; voucherCode:string|null; voucherEligible?:boolean; id?:string; status?:string;
}
export function readSellerOrders(value:unknown):SellerOrderSummary[] {
 if(!Array.isArray(value))return []
 const amounts=['subtotal','shippingFee','discount','total'] as const
 const nonnegative=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0
 const seen=new Set<string|null>()
 const result:SellerOrderSummary[]=[]
 for(const row of value){
  if(!row||typeof row!=='object'||(row.partnerStoreId!==null&&!validSellerId(row.partnerStoreId))
   ||seen.has(row.partnerStoreId)||typeof row.sellerName!=='string'||!row.sellerName.trim()
   ||!amounts.every(key=>nonnegative(row[key]))||row.subtotal+row.shippingFee-row.discount!==row.total)return []
  seen.add(row.partnerStoreId)
  result.push({partnerStoreId:row.partnerStoreId,sellerName:row.sellerName.trim(),subtotal:row.subtotal,
   shippingFee:row.shippingFee,discount:row.discount,total:row.total,voucherCode:typeof row.voucherCode==='string'?row.voucherCode:null,
   voucherEligible:row.voucherEligible===true,id:typeof row.id==='string'?row.id:undefined,status:typeof row.status==='string'?row.status:undefined})
 }
 return result
}
