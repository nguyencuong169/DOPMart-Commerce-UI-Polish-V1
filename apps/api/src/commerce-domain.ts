import { createHash } from 'node:crypto';
import { lineIdentity } from './sale-unit.ts';
export const RETAIL_MARKUP_PCT = 115;

/** Compute listed retail price = 115% of weighted-average costPrice, rounded half-up to nearest 100 VND. */
export function retailPriceFromCost(costPrice: number): number {
  if (!Number.isSafeInteger(costPrice) || costPrice < 0 || costPrice > 1_800_000_000) throw Error('costPrice');
  if (costPrice === 0) return 0;
  const rounded = Number(((BigInt(costPrice) * 115n + 5000n) / 10000n) * 100n);
  return rounded > 0 ? rounded : Math.ceil((costPrice * 115) / 100);
}

/** A product counts as "new" for this many days after it is created in the catalog. */
export const NEW_PRODUCT_DAYS = 14;

/** "New" is automatic: it follows the creation date, never a hand-set flag. */
export function isNewProduct(createdAt: Date | string | null | undefined, now = new Date()): boolean {
  if (!createdAt) return false;
  const created = +new Date(createdAt);
  return Number.isFinite(created) && created <= +now && +now - created < NEW_PRODUCT_DAYS * 86_400_000;
}

/**
 * Strip internal cost fields before returning products to public or customer endpoints.
 * `isNew` is derived from `createdAt`; `isFeatured` needs sales ranking, so it is false
 * here and set by the catalog endpoints that load the ranking (see catalog-shelves.ts).
 */
export function sanitizePublicProduct<T extends Record<string, any>>(product: T): Omit<T, 'costPrice' | 'costKnown' | 'isNew' | 'isFeatured'> & { isNew: boolean; isFeatured: boolean } {
  const { costPrice: _costPrice, costKnown: _costKnown, isNew: _isNew, isFeatured: _isFeatured, ...rest } = product;
  return { ...rest, isNew: isNewProduct(rest.createdAt as Date | string | undefined), isFeatured: false };
}

/** Keep internal provenance and cost snapshots out of customer-facing payloads. */
export function sanitizeCustomerOrder<T extends { sourceChannel?: string | null; items?: Record<string, any>[] }>(order: T): Omit<T, 'sourceChannel'> {
  const { sourceChannel: _source, ...publicOrder } = order;
  if (!Array.isArray(publicOrder.items)) return publicOrder;
  return {
    ...publicOrder,
    items: publicOrder.items.map(({ unitCostAtSale: _unitCostAtSale, ...item }) => item),
  };
}

export class NoBenefitVoucherError extends Error {}
export class VoucherMinimumError extends Error {
 readonly minimum: number
 readonly subtotal: number
 constructor(minimum: number, subtotal: number) {
  super('Voucher minimum not reached')
  this.minimum = minimum
  this.subtotal = subtotal
 }
 get shortfall(){return this.minimum-this.subtotal}
}

type ReviewLine = { productId:string; unitId?:string|null; unitMultiplier?:number; sourceComboId?:string|null; quantity:number; unitPrice:number };
type ReviewCombo = { comboId:string; quantity:number; unitPrice:number };
/** Compare the customer-visible basket and totals, not volatile stock or internal cost prices. */
export function checkoutReviewToken(scope:string, plan:{lines:ReviewLine[]; snapshots:ReviewCombo[]}, promotionCode:string|null, totals:ReturnType<typeof quote>) {
 const lines=plan.lines.map(l=>JSON.stringify([l.productId,l.unitId||null,l.unitMultiplier??1,l.sourceComboId||null,l.quantity,l.unitPrice])).sort();
 const combos=plan.snapshots.map(c=>JSON.stringify([c.comboId,c.quantity,c.unitPrice])).sort();
 return createHash('sha256').update(JSON.stringify([scope,lines,combos,promotionCode,totals.subtotal,totals.merchandiseDiscount,totals.shippingFee,totals.shippingDiscount,totals.total])).digest('hex');
}

export function quote(subtotal:number,p:{kind:string;value:number;minimum:number;active:boolean;startsAt:Date|null;endsAt:Date|null}|null,now=new Date()){
 if(!Number.isSafeInteger(subtotal)||subtotal<0||subtotal>2000000000)throw Error('subtotal');
 const shippingFee=0;let merchandiseDiscount=0,shippingDiscount=0;
 if(p){
  if(!p.active||(p.startsAt&&p.startsAt>now)||(p.endsAt&&p.endsAt<=now)||!Number.isInteger(p.value)||p.value<=0)throw Error('voucher');
  switch(p.kind){
   case 'fixed':merchandiseDiscount=Math.min(subtotal,p.value);break;
   case 'percent':if(p.value>100)throw Error('percent');merchandiseDiscount=Math.floor(subtotal*p.value/100);break;
   case 'shipping':shippingDiscount=Math.min(shippingFee,p.value);break;
   default:throw Error('kind');
  }
  if(subtotal<p.minimum){
   // A shipping code has no benefit for free internal delivery; don't tell customers to buy more.
   if(p.kind==='shipping')throw new NoBenefitVoucherError();
   throw new VoucherMinimumError(p.minimum,subtotal);
  }
 }
 const discount=merchandiseDiscount+shippingDiscount;
 if(p&&discount===0)throw new NoBenefitVoucherError();
 return {subtotal,shippingFee,discount,merchandiseDiscount,shippingDiscount,total:subtotal+shippingFee-discount};
}
/** Evaluate the same single-code quote used for checkout, without mutating a basket. */
export function bestVoucherRecommendation(
 subtotal: number,
 candidates: readonly (NonNullable<Parameters<typeof quote>[1]> & { code: string; quantityLimit: number; used: number })[],
 now = new Date(),
) {
 let best: { code: string; discount: number; total: number } | null = null;
 for(const p of candidates){
  if(p.kind==='shipping'||!promotionQuotaAvailable(p.quantityLimit,p.used))continue;
  try{
   const {discount,total}=quote(subtotal,p,now);
   if(!best||total<best.total||(total===best.total&&p.code<best.code))best={code:p.code,discount,total};
  }catch{
   // Not eligible for this exact basket (time, minimum, invalid rule, or no benefit).
  }
 }
 return best;
}

export function transition(from:string,to:string){return ({pending:['confirmed','cancelled'],confirmed:['shipping','cancelled'],shipping:['completed']} as Record<string,string[]>)[from]?.includes(to)??false;}


/** Subtract only the owner's copied-and-purchased quantity, and only if their personal cart line was not edited since group creation. */
export function groupOwnerCartCleanupPlan(
 snapshot:unknown,
 currentCart:{productId:string;unitId?:string;quantity:number}[],
 ownerGroupItems:{productId:string;unitId?:string;quantity:number}[],
){
 if(!Array.isArray(snapshot)||!currentCart.length||!ownerGroupItems.length)return [];
 const current=new Map(currentCart.map(item=>[lineIdentity(item.productId,item.unitId),item.quantity]));
 const purchased=new Map<string,number>();
 for(const item of ownerGroupItems){
  if(typeof item.productId==='string'&&item.productId&&Number.isSafeInteger(item.quantity)&&item.quantity>0){
   const key=lineIdentity(item.productId,item.unitId);
   purchased.set(key,(purchased.get(key)??0)+item.quantity);
  }
 }
 const changes=new Map<string,{productId:string;unitId:string;remainingQuantity:number}>();
 for(const entry of snapshot){
  if(!entry||typeof entry!=='object')continue;
  const row=entry as {productId?:unknown;unitId?:unknown;groupUnitId?:unknown;quantity?:unknown;copiedQuantity?:unknown};
  // Old group snapshots omitted unit identity. Preserve those personal carts instead of guessing.
  if(typeof row.productId!=='string'||!row.productId||typeof row.unitId!=='string'||typeof row.groupUnitId!=='string'||
   !Number.isSafeInteger(row.quantity)||Number(row.quantity)<1||!Number.isSafeInteger(row.copiedQuantity)||Number(row.copiedQuantity)<1)continue;
  const key=lineIdentity(row.productId,row.unitId), groupKey=lineIdentity(row.productId,row.groupUnitId);
  if(changes.has(key)||current.get(key)!==row.quantity)continue;
  const bought=Math.min(Number(row.quantity),Number(row.copiedQuantity),purchased.get(groupKey)??0);
  if(bought<=0)continue;
  purchased.set(groupKey,(purchased.get(groupKey)??0)-bought);
  changes.set(key,{productId:row.productId,unitId:row.unitId,remainingQuantity:Number(row.quantity)-bought});
 }
 return [...changes.values()];
}

export function groupIsOpen(status:string,expiresAt:Date,now=new Date()){
 return status==='OPEN'&&expiresAt.getTime()>now.getTime();
}
export function groupCanEditOwnItems(status:string,expiresAt:Date,isMember:boolean,now=new Date()){
 return isMember&&groupIsOpen(status,expiresAt,now);
}
export function groupCanCheckout(status:string,isOwner:boolean){
 return status==='LOCKED'&&isOwner;
}
/** Only the owner cancels, and only before an order exists or while checkout is not running. */
export function groupCanCancel(status:string,isOwner:boolean,checkoutInProgress=false){
 return isOwner&&!checkoutInProgress&&(status==='OPEN'||status==='LOCKED');
}
/** Members (never the owner) may leave while the group is still open for edits. */
export function groupCanLeave(status:string,expiresAt:Date,isOwner:boolean,now=new Date()){
 return !isOwner&&groupIsOpen(status,expiresAt,now);
}
/**
 * After a member leaves: lock when everyone left is ready and items remain (an idle
 * member no longer blocks the group); clear ready marks when the group became empty.
 */
export function groupAfterLeave(remaining:{ready:boolean}[],itemCount:number):'open'|'lock'|'reset'{
 if(!itemCount)return remaining.some(m=>m.ready)?'reset':'open';
 return remaining.length>0&&remaining.every(m=>m.ready)?'lock':'open';
}


/** A zero limit means unlimited; cancelled orders do not consume a voucher use. */
export function promotionQuotaAvailable(quantityLimit:number,usedCount:number){
 if(!Number.isSafeInteger(quantityLimit)||quantityLimit<0||!Number.isSafeInteger(usedCount)||usedCount<0) return false;
 return quantityLimit===0||usedCount<quantityLimit;
}
