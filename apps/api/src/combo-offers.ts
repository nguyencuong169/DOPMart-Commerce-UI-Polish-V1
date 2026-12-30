import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { comboAvailable, comboIsVisible, comboProduct, comboPurchaseTerms, managedComboId } from './combo-domain';

type Db=Prisma.TransactionClient;
// Use the same order for the checkout rounding remainder and every preview.
export const comboInclude = {
  items: {
    orderBy: { id: 'asc' },
    include: { product: { include: {
      inventory: true,
      partnerStore: { select: { status: true, dailyHours: true, ownerCustomerId: true, ownerPaused: true } },
      units: { orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] },
    } } },
  },
} satisfies Prisma.ComboInclude;
export async function findCombo(db:Db,id:string){
 return db.combo.findUnique({where:{id},include:comboInclude});
}
/** Only reviewed increases opt in; older clients keep their established contract. */
export async function assertReviewedCombo(db:Db,comboId:string,supplied:unknown){
 if(supplied===undefined)return;
 if(typeof supplied!=="string"||!/^[a-f0-9]{64}$/.test(supplied))throw new BadRequestException("Invalid combo offer signature");
 const current=await findCombo(db,comboId);
 if(!current||!comboIsVisible(current)||comboPurchaseTerms(current).signature!==supplied)
  throw new ConflictException({code:"COMBO_OFFER_CHANGED",message:"Thành phần hoặc giá combo vừa thay đổi. Kiểm tra lại trước khi thêm."});
}
export async function findCombosByIds(db:Db,ids:readonly string[]){
 const unique=[...new Set(ids)];
 if(!unique.length)return new Map<string,NonNullable<Awaited<ReturnType<typeof findCombo>>>>();
 const rows=await db.combo.findMany({where:{id:{in:unique}},include:comboInclude});
 return new Map(rows.map(c=>[c.id,c]));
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
 // The public catalog projection has computed merchandising fields. Persist
 // only the Product columns needed by this cart/wishlist reference.
 const {name,price,oldPrice,desc}=comboProduct(combo);
 const data={
  id,name,price,oldPrice,desc,active:false,category:'combo',badge:'',unit:'gói',
  brand:'',origin:'',shelfLife:'',calories:'',sugar:'',sodium:'',protein:'',
 } satisfies Prisma.ProductUncheckedCreateInput;
 await db.category.upsert({where:{id:'combo'},create:{id:'combo',name:'Combo'},update:{}});
 await db.product.upsert({where:{id},create:data,update:data});
 return true;
}
