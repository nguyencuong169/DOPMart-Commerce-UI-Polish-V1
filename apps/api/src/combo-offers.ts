import { ConflictException, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { comboAvailable, comboIsVisible, comboProduct, managedComboId } from './combo-domain';

type Db=Prisma.TransactionClient;
export const comboInclude={items:{include:{product:{include:{inventory:true,partnerStore:true,units:{orderBy:[{sortOrder:"asc"},{id:"asc"}]}}}}}} satisfies Prisma.ComboInclude;
export async function findCombo(db:Db,id:string){
 return db.combo.findUnique({where:{id},include:comboInclude});
}
export async function listComboProducts(db:Db){
 const rows=await db.combo.findMany({where:{isActive:true,status:'active'},include:comboInclude,orderBy:{createdAt:'desc'}});
 const now=new Date();
 return rows.filter(c=>comboIsVisible(c,now)).map(c=>comboProduct(c,now));
}
/** Cart and wishlist use existing product foreign keys. A hidden reference row
 * carries identity only; current price and stock always come from Combo. */
export async function ensureComboReference(db:Db,id:string,quantity?:number){
 const rawId=managedComboId(id);
 if(rawId===null)return false;
 const combo=await findCombo(db,rawId);
 if(!combo||!comboIsVisible(combo))throw new NotFoundException('Combo unavailable');
 if(quantity!==undefined&&quantity>comboAvailable(combo))throw new ConflictException('Insufficient combo stock');
 const {inventory,comboItems,...view}=comboProduct(combo);
 const data={...view,active:false};
 await db.category.upsert({where:{id:'combo'},create:{id:'combo',name:'Combo'},update:{}});
 await db.product.upsert({where:{id},create:data,update:data});
 return true;
}
