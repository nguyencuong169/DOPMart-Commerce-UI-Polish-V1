import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { comboAvailable, comboComponentUnit, comboIsVisible, managedComboId } from './combo-domain';
import { ensureComboReference, findCombo, findCombosByIds } from './combo-offers';
import { lineIdentity, resolveSaleUnit } from './sale-unit';
import { partnerStoreIsOpen } from './partner-store';
import { groupIsOpen } from './commerce-domain';
import { digest } from './security';

type Line = { productId:string; unitId:string; quantity:number; unitMultiplier:number; unitPrice:number; comboSignature?:string };
export type RebuyRequest = { requestId:string; orderId:string; groupId:string|null; lines:Line[] };
type Component = { productId:string; unitId?:string|null; unitName?:string|null; unitMultiplier:number; quantity:number };
const bad=()=>new BadRequestException({code:'REBUY_INVALID',message:'Danh sách mua lại không hợp lệ.'});
const changed=()=>new ConflictException({code:'REBUY_REVIEW_CHANGED',message:'Món, quy cách hoặc giá đã thay đổi. Kiểm tra lại trước khi thêm.'});
const stock=()=>new ConflictException({code:'REBUY_STOCK_CHANGED',message:'Giỏ hàng hoặc tồn kho vừa thay đổi. Kiểm tra lại số lượng trước khi thêm.'});
const groupClosed=()=>new ConflictException({code:'REBUY_GROUP_CLOSED',message:'Nhóm không còn nhận thêm món. Không có món nào được chuyển sang giỏ cá nhân.'});

function signature(rows:Component[],sets=1):string|null{
  if(!rows.length||!Number.isSafeInteger(sets)||sets<1)return null;
  const totals=new Map<string,number>();
  for(const r of rows){
    if(!Number.isSafeInteger(r.quantity)||r.quantity<1||!Number.isSafeInteger(r.unitMultiplier)||r.unitMultiplier<1)return null;
    const key=JSON.stringify([r.productId,r.unitId??'',r.unitName??'',r.unitMultiplier]);
    totals.set(key,(totals.get(key)??0)+r.quantity);
  }
  if([...totals.values()].some(q=>q%sets!==0))return null;
  return JSON.stringify([...totals].sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,q])=>[...JSON.parse(k),q/sets]));
}
type Combo=NonNullable<Awaited<ReturnType<typeof findCombo>>>;
const currentSignature=(c:Combo)=>signature(c.items.map(i=>{const u=comboComponentUnit(i);return {productId:i.productId,unitId:u.id,unitName:u.name,unitMultiplier:u.multiplier,quantity:i.qty};}));
const productInclude={inventory:true,partnerStore:true,units:{orderBy:[{sortOrder:'asc'},{id:'asc'}]}} satisfies Prisma.ProductInclude;
type Product=Prisma.ProductGetPayload<{include:typeof productInclude}>;
type CartRow={productId:string;unitId:string;quantity:number;memberId?:string};
function normalizedUnit(product:Product|undefined,raw:string){return product?resolveSaleUnit(product,raw)?.id:null;}

export function readRebuyRequest(body:unknown):RebuyRequest{
  if(!body||typeof body!=='object')throw bad();
  const b=body as Record<string,unknown>;
  if(typeof b.requestId!=='string'||!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(b.requestId)||
     typeof b.orderId!=='string'||!b.orderId||b.orderId.length>256||
     (b.groupId!==null&&(typeof b.groupId!=='string'||!b.groupId||b.groupId.length>256))||
     !Array.isArray(b.lines)||!b.lines.length||b.lines.length>100)throw bad();
  const lines:Line[]=b.lines.map((l:unknown)=>{
    if(!l||typeof l!=='object')throw bad();
    const r=l as Record<string,unknown>;
    if(typeof r.productId!=='string'||!r.productId||r.productId.length>256||typeof r.unitId!=='string'||r.unitId.length>200||
       !Number.isSafeInteger(r.quantity)||Number(r.quantity)<1||Number(r.quantity)>99||
       !Number.isSafeInteger(r.unitMultiplier)||Number(r.unitMultiplier)<1||
       !Number.isSafeInteger(r.unitPrice)||Number(r.unitPrice)<0||
       (r.comboSignature!==undefined&&(typeof r.comboSignature!=='string'||r.comboSignature.length>8192)))throw bad();
    return {productId:r.productId,unitId:r.unitId,quantity:Number(r.quantity),unitMultiplier:Number(r.unitMultiplier),unitPrice:Number(r.unitPrice),...(r.comboSignature!==undefined?{comboSignature:r.comboSignature as string}:{})};
  });
  if(new Set(lines.map(l=>lineIdentity(l.productId,l.unitId))).size!==lines.length)throw bad();
  lines.sort((a,b)=>lineIdentity(a.productId,a.unitId)<lineIdentity(b.productId,b.unitId)?-1:1);
  return {requestId:b.requestId.toLowerCase(),orderId:b.orderId,groupId:b.groupId as string|null,lines};
}

/** One atomic, additive operation; a committed key never adds again, even after checkout.
 * The receipt contains no prices/addresses; the exact request is bound by its hash. */
export async function applyCartRebuy(tx:Prisma.TransactionClient,customerId:string,request:RebuyRequest){
  const {requestId,orderId,groupId,lines}=request;
  const hash=digest(JSON.stringify([orderId,groupId,lines]));
  const key={customerId_requestId:{customerId,requestId}};
  const added=lines.reduce((n,l)=>n+l.quantity,0);
  const replay=await tx.cartRebuy.findUnique({where:key});
  if(replay){if(replay.requestHash!==hash)throw new ConflictException({code:'REBUY_KEY_CONFLICT',message:'Yêu cầu mua lại đã được sử dụng cho lựa chọn khác.'});return {added,groupId,replayed:true};}
  const historical=await tx.order.findFirst({where:{id:orderId,customerId},select:{items:true,combos:true}});
  if(!historical)throw new NotFoundException();
  let memberId:string|undefined;
  let existing:CartRow[];
  if(groupId){
    const group=await tx.groupOrder.findUnique({where:{id:groupId},include:{members:true}});
    if(!group||!groupIsOpen(group.status,group.expiresAt))throw groupClosed();
    const member=group.members.find(m=>m.customerId===customerId);
    if(!member)throw groupClosed();
    if(member.readyAt)throw groupClosed();
    memberId=member.id;
    // A concurrent ready/lock/write conflicts with this revision under Serializable.
    await tx.groupOrder.update({where:{id:groupId},data:{revision:{increment:1}}});
    existing=await tx.groupOrderItem.findMany({where:{groupId},select:{productId:true,unitId:true,quantity:true,memberId:true}});
  }else existing=await tx.cartItem.findMany({where:{customerId},select:{productId:true,unitId:true,quantity:true}});
  const ids=[...new Set([...existing,...lines].map(r=>r.productId))];
  const combos=await findCombosByIds(tx,ids.map(managedComboId).filter((v):v is string=>v!==null));
  const physicalIds=[...new Set([...ids.filter(id=>managedComboId(id)===null),...[...combos.values()].flatMap(c=>c.items.map(i=>i.productId))])];
  const prods=new Map((await tx.product.findMany({where:{id:{in:physicalIds}},include:productInclude})).map(p=>[p.id,p]));
  const now=new Date();
  const touched=new Set<string>(), touchedCombos=new Set<string>();
  const canonical=(id:string,u:string)=>managedComboId(id)!==null?'':normalizedUnit(prods.get(id),u);
  const own=(r:CartRow)=>!groupId||r.memberId===memberId;
  const updates:{line:Line;quantity:number;old:CartRow[]}[]=[];
  for(const line of lines){
    const id=managedComboId(line.productId);
    if(id!==null){
      const combo=combos.get(id),past=historical.combos.find(c=>c.comboId===id);
      if(!combo||!past||line.quantity>past.quantity||!comboIsVisible(combo,now)||line.unitId||line.unitMultiplier!==1||line.unitPrice!==combo.comboPrice)throw changed();
      const pastSig=signature(historical.items.filter(i=>i.sourceComboId===id).map(i=>({...i,unitMultiplier:i.unitMultiplier??1})),past.quantity);
      const liveSig=currentSignature(combo);
      if(!pastSig||pastSig!==liveSig||line.comboSignature!==liveSig)throw changed();
      for(const i of combo.items)touched.add(i.productId);
      touchedCombos.add(id);
    }else{
      const p=prods.get(line.productId),u=p?resolveSaleUnit(p,line.unitId):null;
      if(!p?.active||p.category==='combo'||(p.partnerStore&&!partnerStoreIsOpen(p.partnerStore,now))||!u||u.id!==line.unitId||u.multiplier!==line.unitMultiplier||u.price!==line.unitPrice)throw changed();
      // Check the recorded sale unit as well as today's unit. A legacy
      // identity can be inferred only when the exact name/size is unambiguous.
      const mayUseStandalone=!historical.combos.length||historical.items.some(i=>i.sourceComboId);
      const matching=mayUseStandalone?historical.items.filter(i=>{
        if(i.productId!==line.productId||i.sourceComboId||i.unitMultiplier!==u.multiplier)return false;
        if(i.unitId)return i.unitId===u.id;
        if(i.unitName&&p.units.length){
          const candidates=p.units.filter(v=>v.name===i.unitName&&v.multiplier===i.unitMultiplier);
          return candidates.length===1&&candidates[0].id===u.id;
        }
        return p.units.length===0?u.id===''&&(!i.unitName||i.unitName===u.name):p.units.length===1&&p.units[0].id===u.id;
      }):[];
      if(matching.reduce((n,i)=>n+i.quantity,0)<line.quantity)throw changed();
      touched.add(line.productId);
    }
    const old=existing.filter(r=>own(r)&&r.productId===line.productId&&canonical(r.productId,r.unitId)===line.unitId);
    const quantity=old.reduce((n,r)=>n+r.quantity,0)+line.quantity;
    if(quantity>99)throw stock();
    updates.push({line,quantity,old});
  }
  const removed=new Set(updates.flatMap(u=>u.old));
  const final=[...existing.filter(r=>!removed.has(r)),...updates.map(u=>({productId:u.line.productId,unitId:u.line.unitId,quantity:u.quantity,memberId}))];
  const demand=new Map<string,number>(), comboDemand=new Map<string,number>();
  const consume=(id:string,q:number)=>demand.set(id,(demand.get(id)??0)+q);
  for(const r of final){
    const id=managedComboId(r.productId);
    if(id!==null){
      const c=combos.get(id);
      if(!c||!comboIsVisible(c,now))continue; // Keep unrelated unavailable basket rows.
      comboDemand.set(id,(comboDemand.get(id)??0)+r.quantity);
      for(const i of c.items)consume(i.productId,r.quantity*i.qty*comboComponentUnit(i).multiplier);
    }else{
      const p=prods.get(r.productId),u=p?resolveSaleUnit(p,r.unitId):null;
      if(p?.active&&u&&(!p.partnerStore||partnerStoreIsOpen(p.partnerStore,now)))consume(r.productId,r.quantity*u.multiplier);
    }
  }
  for(const id of touched){const i=prods.get(id)?.inventory;if((demand.get(id)??0)>Math.max(0,(i?.quantity??0)-(i?.reservedQuantity??0)))throw stock();}
  for(const id of touchedCombos)if((comboDemand.get(id)??0)>comboAvailable(combos.get(id)!,now,Number.MAX_SAFE_INTEGER))throw stock();
  for(const {line,quantity,old} of updates){
    if(managedComboId(line.productId)!==null)await ensureComboReference(tx,line.productId,quantity);
    const same={productId:line.productId,unitId:line.unitId};
    const aliases=old.filter(r=>r.unitId!==line.unitId).map(r=>r.unitId);
    if(groupId&&memberId){
      if(aliases.length)await tx.groupOrderItem.deleteMany({where:{memberId,productId:line.productId,unitId:{in:aliases}}});
      await tx.groupOrderItem.upsert({where:{memberId_productId_unitId:{memberId,...same}},create:{groupId,memberId,...same,quantity},update:{quantity}});
    }else{
      if(aliases.length)await tx.cartItem.deleteMany({where:{customerId,productId:line.productId,unitId:{in:aliases}}});
      await tx.cartItem.upsert({where:{customerId_productId_unitId:{customerId,...same}},create:{customerId,...same,quantity},update:{quantity}});
    }
  }
  await tx.cartRebuy.create({data:{customerId,requestId,requestHash:hash}});
  return {added,groupId,replayed:false};
}
