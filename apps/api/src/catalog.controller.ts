import { Controller, Get, Param, NotFoundException } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { PrismaService } from './prisma.service';
import { COMBO_PREFIX, comboIsVisible, comboProduct, managedComboId } from './combo-domain';
import { sanitizePublicProduct } from './commerce-domain';
import { findCombo, listComboProducts } from './combo-offers';
@ApiTags('Catalog')
@Controller()
export class CatalogController {
 constructor(private readonly db: PrismaService) {}
 @Get('products') @ApiOperation({summary:'List active products and managed combos'})
 async list(){
  const [products,combos]=await Promise.all([
   this.db.product.findMany({where:{active:true,category:{not:'combo'},NOT:{id:{startsWith:COMBO_PREFIX}}},include:{inventory:true,units:{where:{active:true,isSellable:true},orderBy:[{isBaseUnit:'desc'},{conversionRate:'asc'}]}},orderBy:{id:'asc'}}),
   listComboProducts(this.db),
  ]);
  return [...combos,...products.map(p=>({ ...sanitizePublicProduct(p), inventory: p.inventory ? { quantity:p.inventory.quantity, availableQuantity:Math.max(0,p.inventory.quantity-p.inventory.reservedQuantity) } : null, units:p.units }))];
 }
 @Get('products/:id') @ApiOperation({summary:'Get active product or combo'})
 async detail(@Param('id') id:string){
  const comboId=managedComboId(id);
  if(comboId!==null){const c=await findCombo(this.db,comboId);if(c&&comboIsVisible(c))return comboProduct(c);throw new NotFoundException('Combo not found');}
  const p=await this.db.product.findFirst({where:{id,active:true,category:{not:'combo'}},include:{inventory:true}});
  if(!p)throw new NotFoundException('Product not found');return {...sanitizePublicProduct(p),inventory:p.inventory?{quantity:p.inventory.quantity,availableQuantity:Math.max(0,p.inventory.quantity-p.inventory.reservedQuantity)}:null,units:p.units};
 }
 @Get('categories') async categories(){
  const rows=await this.db.category.findMany({orderBy:[{sortOrder:'asc'},{name:'asc'}]});
  if(!rows.some(c=>c.id==='combo'))return [...rows,{id:'combo',name:'Combo',icon:'uploads/categories/combo.webp',sortOrder:rows.length}];
  return rows;
 }
}
