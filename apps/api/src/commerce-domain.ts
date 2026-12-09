export function quote(subtotal:number,p:{kind:string;value:number;minimum:number;active:boolean;startsAt:Date|null;endsAt:Date|null}|null,now=new Date()){
 if(!Number.isSafeInteger(subtotal)||subtotal<0||subtotal>2000000000)throw Error('subtotal');
 const shippingFee=15000;let merchandiseDiscount=0,shippingDiscount=0;
 if(p){if(!p.active||subtotal<p.minimum||(p.startsAt&&p.startsAt>now)||(p.endsAt&&p.endsAt<=now)||!Number.isInteger(p.value)||p.value<=0)throw Error('voucher');switch(p.kind){case 'fixed':merchandiseDiscount=Math.min(subtotal,p.value);break;case 'percent':if(p.value>100)throw Error('percent');merchandiseDiscount=Math.floor(subtotal*p.value/100);break;case 'shipping':shippingDiscount=Math.min(shippingFee,p.value);break;default:throw Error('kind');}}
 const discount=merchandiseDiscount+shippingDiscount;
 return {subtotal,shippingFee,discount,merchandiseDiscount,shippingDiscount,total:subtotal+shippingFee-discount};
}
export function transition(from:string,to:string){return ({pending:['confirmed','cancelled'],confirmed:['shipping','cancelled'],shipping:['completed']} as Record<string,string[]>)[from]?.includes(to)??false;}


/** Subtract only the owner's copied-and-purchased quantity, and only if their personal cart line was not edited since group creation. */
export function groupOwnerCartCleanupPlan(
 snapshot:unknown,
 currentCart:{productId:string;quantity:number}[],
 ownerGroupItems:{productId:string;quantity:number}[],
){
 if(!Array.isArray(snapshot)||!currentCart.length||!ownerGroupItems.length)return [];
 const current=new Map(currentCart.map(item=>[item.productId,item.quantity]));
 const purchased=new Map<string,number>();
 for(const item of ownerGroupItems){
  if(typeof item.productId==='string'&&item.productId&&Number.isSafeInteger(item.quantity)&&item.quantity>0)
   purchased.set(item.productId,(purchased.get(item.productId)??0)+item.quantity);
 }
 const changes:{productId:string;remainingQuantity:number}[]=[];
 for(const entry of snapshot){
  if(!entry||typeof entry!=='object')continue;
  const row=entry as {productId?:unknown;quantity?:unknown;copiedQuantity?:unknown};
  if(typeof row.productId!=='string'||!row.productId||!Number.isSafeInteger(row.quantity)||Number(row.quantity)<1||!Number.isSafeInteger(row.copiedQuantity)||Number(row.copiedQuantity)<1)continue;
  if(current.get(row.productId)!==row.quantity)continue;
  const bought=Math.min(Number(row.copiedQuantity),purchased.get(row.productId)??0);
  if(bought<=0)continue;
  changes.push({productId:row.productId,remainingQuantity:Math.max(0,Number(row.quantity)-bought)});
 }
 return [...new Map(changes.map(change=>[change.productId,change])).values()];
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


/** A zero limit means unlimited; cancelled orders do not consume a voucher use. */
export function promotionQuotaAvailable(quantityLimit:number,usedCount:number){
 if(!Number.isSafeInteger(quantityLimit)||quantityLimit<0||!Number.isSafeInteger(usedCount)||usedCount<0) return false;
 return quantityLimit===0||usedCount<quantityLimit;
}
