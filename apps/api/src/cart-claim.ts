import { BadRequestException, ConflictException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { comboAvailable, comboComponentUnit, comboIsVisible, managedComboId } from './combo-domain';
import { ensureComboReference, findCombosByIds } from './combo-offers';
import { resolveSaleUnit } from './sale-unit';
import { partnerStoreIsOpen } from './partner-store';
import { digest } from './security';

type Claim = {requestId:string;productId:string;unitId:string;quantity:number;unitMultiplier?:number};
const invalid=()=>new BadRequestException({code:'CART_CLAIM_INVALID',message:'Yêu cầu chuyển giỏ không hợp lệ.'});
export function readCartClaim(body:unknown):Claim{
  if(!body||typeof body!=='object')throw invalid();
  const b=body as Record<string,unknown>;
  if(typeof b.requestId!=='string'||!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(b.requestId)||
     typeof b.productId!=='string'||!b.productId||b.productId.length>256||typeof b.unitId!=='string'||b.unitId.length>200||
     !Number.isSafeInteger(b.quantity)||Number(b.quantity)<1||Number(b.quantity)>99||
     (b.unitMultiplier!==undefined&&(!Number.isSafeInteger(b.unitMultiplier)||Number(b.unitMultiplier)<1)))throw invalid();
  return {requestId:b.requestId.toLowerCase(),productId:b.productId,unitId:b.unitId,quantity:Number(b.quantity),...(b.unitMultiplier===undefined?{}:{unitMultiplier:Number(b.unitMultiplier)})};
}

/** CartRebuy is the existing durable additive-request ledger. Domain-separate
 * guest claims and encode only the immutable accepted count, never the basket or contact data.
 * A committed request can replay after a later cart edit, checkout or server restart. */
export async function applyCartClaim(tx:Prisma.TransactionClient,customerId:string,claim:Claim){
  const {requestId,productId,unitId,quantity,unitMultiplier}=claim;
  const hash='guest-claim-v1:'+digest(JSON.stringify([productId,unitId,quantity,unitMultiplier??null]))+':';
  const key={customerId_requestId:{customerId,requestId}};
  const prior=await tx.cartRebuy.findUnique({where:key});
  if(prior){
    if(!prior.requestHash.startsWith(hash))throw new ConflictException({code:'CART_CLAIM_KEY',message:'Mã chuyển giỏ đã được dùng cho yêu cầu khác.'});
    const added=Number(prior.requestHash.slice(hash.length));
    if(!Number.isInteger(added)||added<0||added>quantity)throw invalid();
    return {added,replayed:true};
  }
  const existing=await tx.cartItem.findMany({where:{customerId},select:{productId:true,unitId:true,quantity:true}});
  const ids=[...new Set([...existing.map(r=>r.productId),productId])];
  const combos=await findCombosByIds(tx,ids.map(managedComboId).filter((v):v is string=>v!==null));
  const physical=[...new Set([...ids.filter(id=>managedComboId(id)===null),...[...combos.values()].flatMap(c=>c.items.map(i=>i.productId))])];
  const products=new Map((await tx.product.findMany({where:{id:{in:physical}},include:{inventory:true,partnerStore:true,units:{orderBy:[{sortOrder:'asc'},{id:'asc'}]}}})).map(p=>[p.id,p]));
  const now=new Date(), comboId=managedComboId(productId);
  const combo=comboId===null?undefined:combos.get(comboId);
  const p=products.get(productId),u=p?resolveSaleUnit(p,unitId):null;
  const validProduct=!!(p?.active&&p.category!=='combo'&&(!p.partnerStore||partnerStoreIsOpen(p.partnerStore,now))&&u);
  if((comboId!==null?(!combo||!comboIsVisible(combo,now)||unitId||(unitMultiplier!==undefined&&unitMultiplier!==1)):!validProduct)||
      (comboId===null&&unitMultiplier!==undefined&&u!.multiplier!==unitMultiplier)){
    // Unavailable is also terminal for this request. A duplicate arriving
    // after the product reopens must not accept a line the browser retained.
    await tx.cartRebuy.create({data:{customerId,requestId,requestHash:hash+0}});
    return {added:0,replayed:false};
  }
  const canonical=comboId!==null?'':u!.id;
  const same=existing.filter(r=>r.productId===productId&&(comboId!==null?r.unitId==='':resolveSaleUnit(p!,r.unitId)?.id===canonical));
  const old=same.reduce((n,r)=>n+r.quantity,0);
  const demand=new Map<string,number>();
  const count=(id:string,q:number)=>demand.set(id,(demand.get(id)??0)+q);
  for(const row of existing){
    const id=managedComboId(row.productId);
    if(id!==null){
      const current=combos.get(id);
      if(current&&comboIsVisible(current,now))for(const i of current.items)count(i.productId,row.quantity*i.qty*comboComponentUnit(i).multiplier);
    }else{
      const product=products.get(row.productId),unit=product?resolveSaleUnit(product,row.unitId):null;
      if(product?.active&&unit&&(!product.partnerStore||partnerStoreIsOpen(product.partnerStore,now)))count(row.productId,row.quantity*unit.multiplier);
    }
  }
  const per=new Map<string,number>();
  if(combo)for(const i of combo.items)per.set(i.productId,(per.get(i.productId)??0)+i.qty*comboComponentUnit(i).multiplier);
  else per.set(productId,u!.multiplier);
  let room=99-old;
  for(const [id,m] of per){
    const inv=products.get(id)?.inventory;
    room=Math.min(room,Math.floor((Math.max(0,(inv?.quantity??0)-(inv?.reservedQuantity??0))-(demand.get(id)??0))/m));
  }
  if(combo)room=Math.min(room,comboAvailable(combo,now,Number.MAX_SAFE_INTEGER)-old);
  const added=Math.max(0,Math.min(quantity,room));
  if(added){
    if(combo)await ensureComboReference(tx,productId,old+added);
    const aliases=same.filter(r=>r.unitId!==canonical).map(r=>r.unitId);
    if(aliases.length)await tx.cartItem.deleteMany({where:{customerId,productId,unitId:{in:aliases}}});
    await tx.cartItem.upsert({where:{customerId_productId_unitId:{customerId,productId,unitId:canonical}},
      create:{customerId,productId,unitId:canonical,quantity:old+added},update:{quantity:old+added}});
  }
  await tx.cartRebuy.create({data:{customerId,requestId,requestHash:hash+added}});
  return {added,replayed:false};
}
