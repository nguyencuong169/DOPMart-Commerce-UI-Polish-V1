import { Controller, Get, Param, Query, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { PrismaService } from './prisma.service';
import { COMBO_PREFIX, comboIsVisible, comboProduct, managedComboId } from './combo-domain';
import { sanitizePublicProduct } from './commerce-domain';
import { catalogShelf, rankCatalogSales } from './catalog-shelves';
import { findCombo, listComboProducts } from './combo-offers';
import { resolveSaleUnit, type SellableProduct } from './sale-unit';
@ApiTags('Catalog')
@Controller()
export class CatalogController {
 constructor(private readonly db: PrismaService) {}
 @Get('products') @ApiOperation({summary:'List active products and managed combos; availableOnly=1 limits listings to sellable stock'})
 async list(@Query('availableOnly') availableOnly?:string){
  if(availableOnly==='1')return this.availableListings();
  const [products,combos,ranks]=await Promise.all([
   this.db.product.findMany({where:{active:true,category:{not:'combo'},NOT:{id:{startsWith:COMBO_PREFIX}}},include:{inventory:true,units:{orderBy:{sortOrder:'asc'}}},orderBy:{id:'asc'}}),
   listComboProducts(this.db),
   rankCatalogSales(this.db),
  ]);
  return [...combos,...products.map(p=>({...publicListing(p),...catalogShelf(p,ranks)}))];
 }
 private availableListings(){
  // Keep the public default and Admin inventory unchanged. Stock and pack sizes
  // are read in one snapshot so combo artwork and listing availability agree.
  return this.db.$transaction(async tx=>{
   const [listed,combos,ranks]=await Promise.all([
    tx.$queryRaw<{id:string}[]>`
     SELECT p.id
     FROM "Product" p
     JOIN "Inventory" i ON i."productId" = p.id
     LEFT JOIN LATERAL (
      SELECT u.multiplier
      FROM "ProductUnit" u
      WHERE u."productId" = p.id AND u.multiplier > 0 AND u.price >= 0
      ORDER BY u.multiplier, u."isDefault" DESC, u."sortOrder", u.id
      LIMIT 1
     ) sale ON true
     WHERE p.active AND p.category <> 'combo'
       AND p.id NOT LIKE ${COMBO_PREFIX+'%'}
       AND i.quantity - i."reservedQuantity" >= COALESCE(sale.multiplier, 1)
    `,
    listComboProducts(tx),
    rankCatalogSales(tx),
   ]);
   const sellable=new Set(listed.map(p=>p.id));
   const availableCombos=combos.filter(c=>c.inventory.quantity>0);
   const componentIds=availableCombos.flatMap(c=>c.comboItems.map(p=>p.productId));
   const products=await tx.product.findMany({
    where:{id:{in:[...new Set([...sellable,...componentIds])]}},
    include:{inventory:true,units:{orderBy:[{sortOrder:'asc'},{id:'asc'}]}},
    orderBy:{id:'asc'},
   });
   const parts=new Map(products.map(p=>[p.id,publicListing(p)]));
   return [
    ...availableCombos.map(c=>({...c,comboComponents:c.comboItems
     .filter(p=>!sellable.has(p.productId)).map(p=>parts.get(p.productId)!)})),
    ...products.filter(p=>sellable.has(p.id)).map(p=>({...publicListing(p),...catalogShelf(p,ranks)})),
   ];
  },{isolationLevel:Prisma.TransactionIsolationLevel.RepeatableRead});
 }
 @Get('products/:id') @ApiOperation({summary:'Get active product or combo'})
 async detail(@Param('id') id:string){
  const comboId=managedComboId(id);
  if(comboId!==null){const c=await findCombo(this.db,comboId);if(c&&comboIsVisible(c))return comboProduct(c);throw new NotFoundException('Combo not found');}
  const p=await this.db.product.findFirst({where:{id,active:true,category:{not:'combo'}},include:{inventory:true,units:{orderBy:{sortOrder:'asc'}}}});
  if(!p)throw new NotFoundException('Product not found');return publicListing(p);
 }
 @Get('categories') async categories(){
  const rows=await this.db.category.findMany({orderBy:[{sortOrder:'asc'},{name:'asc'}]});
  if(!rows.some(c=>c.id==='combo'))return [...rows,{id:'combo',name:'Combo',icon:'uploads/categories/combo.webp',sortOrder:rows.length}];
  return rows;
 }
}

function publicListing<T extends SellableProduct & {inventory:{quantity:number;reservedQuantity:number}|null}>(p:T){
 // Use the same sale unit as pricing and combos. A missing unit photo is not a different pack.
 const sale=resolveSaleUnit(p);
 return {...sanitizePublicProduct(p),
  ...(sale?.id?{unit:sale.name,price:sale.price,oldPrice:sale.oldPrice??null}:{}),
  imagePath:sale?.imagePath ?? null,inventory:p.inventory
  ?{quantity:p.inventory.quantity,availableQuantity:Math.max(0,p.inventory.quantity-p.inventory.reservedQuantity)}:null};
}
