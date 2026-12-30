import { ConflictException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { comboComponentUnit, comboIsVisible, managedComboId } from './combo-domain';
import { findCombosByIds } from './combo-offers';
import { partnerStoreIsOpen } from './partner-store';
import { resolveSaleUnit } from './sale-unit';

/** Validate the increase in the same Serializable transaction as the cart PUT.
 * Only affected physical SKUs are considered; unrelated stale lines can stay
 * in the basket, and no stock is reserved by browsing. */
export async function assertReviewedCartCapacity(db:Prisma.TransactionClient,customerId:string,productId:string,unitId:string,quantity:number) {
  const rows=await db.cartItem.findMany({where:{customerId},select:{productId:true,unitId:true,quantity:true}});
  const next=[...rows.filter(r=>r.productId!==productId||r.unitId!==unitId),{productId,unitId,quantity}];
  const comboIds=next.flatMap(r=>{const id=managedComboId(r.productId);return id===null?[]:[id];});
  const combos=await findCombosByIds(db,comboIds);
  const ordinary=await db.product.findMany({where:{id:{in:[...new Set(next.filter(r=>managedComboId(r.productId)===null).map(r=>r.productId))]}},include:{units:true,partnerStore:true}});
  const byId=new Map(ordinary.map(p=>[p.id,p]));
  const now=new Date();
  const conflict=()=>new ConflictException({code:'INSUFFICIENT_STOCK',message:'Không đủ tồn kho cho món lẻ và combo trong giỏ.'});
  const demand=(row:{productId:string;unitId:string;quantity:number})=>{
    const id=managedComboId(row.productId);
    if(id!==null){
      const combo=combos.get(id);
      return combo&&comboIsVisible(combo,now)?combo.items.map(item=>({id:item.productId,amount:item.qty*comboComponentUnit(item).multiplier*row.quantity})):null;
    }
    const p=byId.get(row.productId);
    if(!p||!p.active||p.category==='combo'||(p.partnerStore&&!partnerStoreIsOpen(p.partnerStore,now)))return null;
    const sale=resolveSaleUnit(p,row.unitId);
    return sale?[{id:p.id,amount:sale.multiplier*row.quantity}]:null;
  };
  const target=demand({productId,unitId,quantity});
  if(!target?.length)throw conflict();
  const required=new Map(target.map(d=>[d.id,0]));
  for(const row of next){
    const parts=demand(row);
    if(!parts){if(required.has(row.productId)&&byId.get(row.productId)?.active)throw conflict();continue;}
    for(const part of parts)if(required.has(part.id)){
      const total=required.get(part.id)!+part.amount;
      if(!Number.isSafeInteger(total)||total<0)throw conflict();
      required.set(part.id,total);
    }
  }
  const inventory=await db.inventory.findMany({where:{productId:{in:[...required.keys()]}},select:{productId:true,quantity:true,reservedQuantity:true}});
  const available=new Map(inventory.map(i=>[i.productId,Math.max(0,i.quantity-i.reservedQuantity)]));
  if([...required].some(([id,n])=>n>(available.get(id)??0)))throw conflict();
}
