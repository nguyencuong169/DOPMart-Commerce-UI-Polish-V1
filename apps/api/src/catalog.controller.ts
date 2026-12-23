import { Controller, Get, Param, Query, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { PrismaService } from './prisma.service';
import { COMBO_PREFIX, comboIsVisible, comboProduct, managedComboId } from './combo-domain';
import { sanitizePublicProduct } from './commerce-domain';
import { assignCatalogShelves, catalogShelf, rankCatalogSales } from './catalog-shelves';
import { findCombo, listComboProducts } from './combo-offers';
import { partnerStoreIsOpen, publicPartnerStoreSummary, type PartnerStoreStateLike } from './partner-store';
import { resolveSaleUnit, type SellableProduct } from './sale-unit';
@ApiTags('Catalog')
@Controller()
export class CatalogController {
 constructor(private readonly db: PrismaService) {}
 @Get('products') @ApiOperation({summary:'List active products and managed combos; availableOnly=1 limits listings to sellable stock'})
 async list(@Query('availableOnly') availableOnly?:string){
  if(availableOnly==='1')return this.availableListings();
  const now=new Date();
  const [products,combos,ranks]=await Promise.all([
   this.db.product.findMany({where:{active:true,category:{not:'combo'},NOT:{id:{startsWith:COMBO_PREFIX}},OR:[{partnerStoreId:null},{partnerStore:{status:{in:['ACTIVE','PAUSED']}}}]},include:{inventory:true,partnerStore:true,units:{orderBy:{sortOrder:'asc'}}},orderBy:{id:'asc'}}),
   listComboProducts(this.db),
   rankCatalogSales(this.db),
  ]);
  // Keep closed partner products browsable, but do not let them occupy a home slot.
  const openProducts=products.filter(p=>!p.partnerStore||partnerStoreIsOpen(p.partnerStore,now));
  const shelves=assignCatalogShelves(openProducts,ranks,now);
  return [...combos,...products.map(p=>({
   ...publicListing(p,now),
   ...(shelves.get(p.id)??{...catalogShelf(p,ranks,now),homeShelf:null,bestSellerRank:null,isFeatured:false}),
  }))];
 }
 private availableListings(){
  // Keep the public default and Admin inventory unchanged. Stock and pack sizes
  // are read in one snapshot so combo artwork and listing availability agree.
  return this.db.$transaction(async tx=>{
   const now=new Date();
   const [listed,combos,ranks]=await Promise.all([
    tx.$queryRaw<{id:string}[]>`
     SELECT p.id
     FROM "Product" p
     JOIN "Inventory" i ON i."productId" = p.id
     LEFT JOIN "PartnerStore" ps ON ps.id = p."partnerStoreId"
     LEFT JOIN LATERAL (
      SELECT u.multiplier
      FROM "ProductUnit" u
      WHERE u."productId" = p.id AND u.multiplier > 0 AND u.price >= 0
      ORDER BY u.multiplier, u."isDefault" DESC, u."sortOrder", u.id
      LIMIT 1
     ) sale ON true
     WHERE p.active AND p.category <> 'combo'
       AND p.id NOT LIKE ${COMBO_PREFIX+'%'}
       AND (ps.id IS NULL OR (ps.status = 'ACTIVE' AND NOT ps."ownerPaused"))
       AND i.quantity - i."reservedQuantity" >= COALESCE(sale.multiplier, 1)
    `,
    listComboProducts(tx),
    rankCatalogSales(tx),
   ]);
   const candidateSellable=new Set(listed.map(p=>p.id));
   const availableCombos=combos.filter(c=>c.inventory.quantity>0);
   const componentIds=availableCombos.flatMap(c=>c.comboItems.map(p=>p.productId));
   const products=await tx.product.findMany({
    where:{id:{in:[...new Set([...candidateSellable,...componentIds])]}},
    include:{inventory:true,partnerStore:true,units:{orderBy:[{sortOrder:'asc'},{id:'asc'}]}},
    orderBy:{id:'asc'},
   });
   const sellable=new Set(
    products
     .filter(p=>candidateSellable.has(p.id)&&(!p.partnerStore||partnerStoreIsOpen(p.partnerStore,now)))
     .map(p=>p.id),
   );
   const parts=new Map(products.map(p=>[p.id,publicListing(p,now)]));
   const sellableProducts=products.filter(p=>sellable.has(p.id));
   const shelves=assignCatalogShelves(sellableProducts,ranks,now);
   return [
    ...availableCombos.map(c=>({...c,comboComponents:c.comboItems
     .filter(p=>!sellable.has(p.productId)).map(p=>parts.get(p.productId)!)})),
    ...sellableProducts.map(p=>({...publicListing(p,now),...shelves.get(p.id)!})),
   ];
  },{isolationLevel:Prisma.TransactionIsolationLevel.RepeatableRead});
 }
 @Get('products/:id') @ApiOperation({summary:'Get active product or combo'})
 async detail(@Param('id') id:string){
  const comboId=managedComboId(id);
  if(comboId!==null){const c=await findCombo(this.db,comboId);if(c&&comboIsVisible(c))return comboProduct(c);throw new NotFoundException('Combo not found');}
  const p=await this.db.product.findFirst({where:{id,active:true,category:{not:'combo'},OR:[{partnerStoreId:null},{partnerStore:{status:{in:['ACTIVE','PAUSED']}}}]},include:{inventory:true,partnerStore:true,units:{orderBy:{sortOrder:'asc'}}}});
  if(!p)throw new NotFoundException('Product not found');const ranks=await rankCatalogSales(this.db);return {...publicListing(p),...catalogShelf(p,ranks)};
 }
 @Get('categories') async categories(){
  const rows=await this.db.category.findMany({orderBy:[{sortOrder:'asc'},{name:'asc'}]});
  if(!rows.some(c=>c.id==='combo'))return [...rows,{id:'combo',name:'Combo',icon:'uploads/categories/combo.webp',sortOrder:rows.length}];
  return rows;
 }
}

function publicListing<T extends SellableProduct & {inventory:{quantity:number;reservedQuantity:number}|null; partnerStore?:PartnerStoreStateLike|null}>(p:T, now=new Date()){
 // Use the same sale unit as pricing and combos. A missing unit photo is not a different pack.
 const sale=resolveSaleUnit(p);
 const storeOpen=!p.partnerStore||partnerStoreIsOpen(p.partnerStore,now);
 const rawAvail=p.inventory?Math.max(0,p.inventory.quantity-p.inventory.reservedQuantity):0;
 return {...sanitizePublicProduct(p),
  partnerStore:p.partnerStore?publicPartnerStoreSummary(p.partnerStore,now):null,
  ...(sale?.id?{unit:sale.name,price:sale.price,oldPrice:sale.oldPrice??null}:{}),
  imagePath:sale?.imagePath ?? null,inventory:p.inventory
  ?{quantity:p.inventory.quantity,availableQuantity:storeOpen?rawAvail:0,...(p.partnerStore&&!storeOpen?{stockedQuantity:rawAvail}:{})}:null};
}
