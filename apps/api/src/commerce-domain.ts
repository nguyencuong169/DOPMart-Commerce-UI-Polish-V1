export function quote(subtotal:number,p:{kind:string;value:number;minimum:number;active:boolean;startsAt:Date|null;endsAt:Date|null}|null,now=new Date()){
 if(!Number.isSafeInteger(subtotal)||subtotal<0||subtotal>2000000000)throw Error('subtotal');
 const shippingFee=15000;let discount=0;
 if(p){if(!p.active||subtotal<p.minimum||(p.startsAt&&p.startsAt>now)||(p.endsAt&&p.endsAt<=now)||!Number.isInteger(p.value)||p.value<=0)throw Error('voucher');switch(p.kind){case 'fixed':discount=Math.min(subtotal,p.value);break;case 'percent':if(p.value>100)throw Error('percent');discount=Math.floor(subtotal*p.value/100);break;case 'shipping':discount=Math.min(shippingFee,p.value);break;default:throw Error('kind');}}
 return {subtotal,shippingFee,discount,total:subtotal+shippingFee-discount};
}
export function transition(from:string,to:string){return ({pending:['confirmed','cancelled'],confirmed:['shipping','cancelled'],shipping:['completed']} as Record<string,string[]>)[from]?.includes(to)??false;}


/** Return only owner-cart rows that are unchanged since they were copied into a group. */
export function groupOwnerCartCleanupIds(snapshot:unknown,currentCart:{productId:string;quantity:number}[]){
 if(!Array.isArray(snapshot)||!currentCart.length)return [];
 const current=new Map(currentCart.map(item=>[item.productId,item.quantity]));
 const ids:string[]=[];
 for(const entry of snapshot){
  if(!entry||typeof entry!=='object')continue;
  const row=entry as {productId?:unknown;quantity?:unknown};
  if(typeof row.productId!=='string'||!row.productId||!Number.isSafeInteger(row.quantity)||Number(row.quantity)<1)continue;
  if(current.get(row.productId)===row.quantity)ids.push(row.productId);
 }
 return [...new Set(ids)];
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
