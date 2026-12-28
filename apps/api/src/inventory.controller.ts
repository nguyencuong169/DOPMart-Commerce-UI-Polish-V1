import {publishDashboardChanges} from './notification-events';
import {Controller,Get,Post,Patch,Delete,Body,Param,Req,UseGuards,BadRequestException,ConflictException,NotFoundException,UploadedFile,UseInterceptors,Query} from '@nestjs/common';
import {FileInterceptor} from '@nestjs/platform-express';
import { imageUploadOptions, UploadConcurrencyInterceptor } from './upload-protection';
import {ProductImageStorage, assertCoverNotShared, isManagedProductImage} from './product-image-storage';
import {CategoryImageStorage} from './category-image-storage';
import {ApiBearerAuth,ApiTags} from '@nestjs/swagger';
import {PrismaService} from './prisma.service';
import { Prisma } from '@prisma/client';
import {StaffGuard,RequireRoles} from './auth';
import {COMBO_PREFIX} from './combo-domain';
import {adminManagedStock, requireAdminManagedStock, requireLegacyPartnerTarget} from './admin-managed-stock';
import {validatePartnerStoreId} from './partner-store';
import {loadStockMovementWorklist} from './admin-stock-movement-worklist';
import {lockProductImportReceipt, productImportReceipt, saveProductImportReceipt, type ProductImportIntent} from './product-import-receipt';
const managers=['SUPER_ADMIN','STORE_MANAGER','PRODUCT_MANAGER'];
const warehouse=['SUPER_ADMIN','STORE_MANAGER','WAREHOUSE_STAFF'];
function str(v:unknown,max=200){if(typeof v!=='string'||!v.trim()||v.length>max)throw new BadRequestException('Invalid text');return v.trim();}
function integer(v:unknown,min=0,max=2147483647){if(typeof v!=='number'||!Number.isInteger(v)||v<min||v>max)throw new BadRequestException('Invalid integer');return v;}
function product(b:any){if(!b||typeof b.active!=='boolean')throw new BadRequestException();const data:any={name:str(b.name),category:str(b.category),price:integer(b.price),active:b.active};if(data.category==='combo')throw new BadRequestException('Combo category is reserved for managed combos');if(b.costPrice!==undefined)data.costPrice=integer(b.costPrice);const extra:Record<string,string|number|boolean|null>={};for(const k of ['unit','brand','origin','shelfLife','calories','sugar','sodium','protein','badge','desc'])if(b[k]!==undefined){if(typeof b[k]!=='string'||b[k].length>(k==='desc'?5000:500))throw new BadRequestException('Invalid '+k);extra[k]=b[k];}if(b.target!==undefined)extra.target=integer(b.target,1,1000000);if(b.imagePath!==undefined)throw new BadRequestException('Use the product image upload endpoint');if(b.oldPrice!==undefined)extra.oldPrice=b.oldPrice===null?null:integer(b.oldPrice);if(b.partnerStoreId!==undefined)extra.partnerStoreId=b.partnerStoreId===null||b.partnerStoreId===''?null:validatePartnerStoreId(b.partnerStoreId);return {...data,...extra};}
function categoryMeta(b:any){const data:{icon?:string,sortOrder?:number}={};if(b.icon!==undefined){if(typeof b.icon!=='string'||b.icon.length>255)throw new BadRequestException('Invalid icon');const trimmed=b.icon.trim();if(trimmed.startsWith('uploads/')&&(trimmed.includes('\\')||trimmed.split('/').includes('..')||!trimmed.startsWith('uploads/categories/')))throw new BadRequestException('Invalid icon path');data.icon=trimmed;}if(b.sortOrder!==undefined)data.sortOrder=integer(b.sortOrder,0,100000);return data;}

type NormalizedProductUnit = {
 id?: string;
 name: string;
 multiplier: number;
 price: number;
 oldPrice: number | null;
 imagePath?: string | null;
 isDefault: boolean;
 sortOrder: number;
};

function normalizeProductUnits(raw: unknown): NormalizedProductUnit[] {
 if (!Array.isArray(raw) || !raw.length || raw.length > 20)
  throw new BadRequestException('Invalid product units');
 const seen = new Set<string>();
 const list: NormalizedProductUnit[] = raw.map((item: any, index: number) => {
  if (!item || typeof item !== 'object') throw new BadRequestException('Invalid product unit');
  const name = str(item.name, 80);
  const key = name.toLowerCase();
  if (seen.has(key)) throw new BadRequestException('Duplicate unit name: ' + name);
  seen.add(key);
  const multiplier = integer(item.multiplier, 1, 100000);
  const price = integer(item.price, 0, 2147483647);
  // A markdown only exists while the original price is above the selling price.
  const rawOldPrice = item.oldPrice === undefined || item.oldPrice === null || item.oldPrice === ''
   ? null
   : integer(item.oldPrice, 0, 2147483647);
  const oldPrice = rawOldPrice !== null && rawOldPrice > price ? rawOldPrice : null;
  const isDefault = Boolean(item.isDefault);
  const sortOrder = item.sortOrder === undefined ? index : integer(item.sortOrder, 0, 1000);
  const id = typeof item.id === 'string' && item.id.trim() ? item.id.trim() : undefined;
  const imagePath = item.imagePath === undefined ? undefined : (item.imagePath === null || item.imagePath === '' ? null : str(item.imagePath, 500));
  return { id, name, multiplier, price, oldPrice, imagePath, isDefault, sortOrder };
 });
 const baseUnit = list.find((u) => u.multiplier === 1);
 if (!baseUnit) throw new BadRequestException('Product must include a base unit with multiplier 1');
 if (!list.some((u) => u.isDefault)) baseUnit.isDefault = true;
 return list;
}

async function syncProductUnits(tx: any, productId: string, units: NormalizedProductUnit[]) {
 const existing: { id: string; name: string }[] = await tx.productUnit.findMany({ where: { productId } });
 const byId = new Map(existing.map((u) => [u.id, u]));
 const byName = new Map(existing.map((u) => [u.name.toLowerCase(), u]));
 const matchedIds = new Set<string>();
 const plan = units.map((u) => {
  const match = (u.id && byId.get(u.id)) || byName.get(u.name.toLowerCase()) || null;
  if (match) matchedIds.add(match.id);
  return { incoming: u, existingId: match?.id ?? null };
 });
 const toDelete = existing.filter((u) => !matchedIds.has(u.id)).map((u) => u.id);
 if (toDelete.length) {
  await tx.productUnit.deleteMany({ where: { productId, id: { in: toDelete } } });
 }
 for (const { incoming, existingId } of plan) {
  const fields: Record<string, unknown> = {
   name: incoming.name,
   multiplier: incoming.multiplier,
   price: incoming.price,
   oldPrice: incoming.oldPrice,
   isDefault: incoming.isDefault,
   sortOrder: incoming.sortOrder,
  };
  if (incoming.imagePath !== undefined) fields.imagePath = incoming.imagePath;
  if (existingId) {
   await tx.productUnit.update({ where: { id: existingId }, data: fields });
  } else {
   await tx.productUnit.create({ data: { productId, ...fields } });
  }
 }
}

@ApiTags('Admin catalog') @ApiBearerAuth() @Controller('admin') @UseGuards(StaffGuard)
export class InventoryController {
 private imageStorage=new ProductImageStorage();
 private categoryImageStorage=new CategoryImageStorage();
 constructor(private db:PrismaService){}
 @Post('products/:id/images')
 @UseInterceptors(UploadConcurrencyInterceptor,FileInterceptor('file',imageUploadOptions(5*1024*1024)))
 @RequireRoles(...managers)
 async uploadProductImage(@Param('id') id:string,@UploadedFile() file?:{buffer:Buffer},@Req() req?:any){
  if(id.startsWith(COMBO_PREFIX))throw new BadRequestException('Combo images are derived from component products');
  if(!file?.buffer)throw new BadRequestException('Image file is required');
  await requireAdminManagedStock(this.db,id);
  return this.imageStorage.replaceProduct(id,file.buffer,async (nextPath,publish)=>{
   const previous=await this.setDefaultProductImage(id,nextPath,publish);
   await this.db.auditLog.create({data:{staffId:req?.staff?.id,action:'PRODUCT_IMAGE_UPLOAD:'+id}})
    .catch(error=>console.warn('[product-image] upload audit log deferred',id,error));
   await this.cleanPreviousProductImages(previous,nextPath);
   return {id,imagePath:nextPath};
  });
 }
 @Delete('products/:id/images')
 @RequireRoles(...managers)
 async deleteProductImage(@Param('id') id:string,@Req() req:any){
  if(id.startsWith(COMBO_PREFIX))throw new BadRequestException('Combo images are derived from component products');
  return this.imageStorage.withProductLock(id,async ()=>{
   const previous=await this.setDefaultProductImage(id,null);
   await this.db.auditLog.create({data:{staffId:req?.staff?.id,action:'PRODUCT_IMAGE_DELETE:'+id}})
    .catch(error=>console.warn('[product-image] delete audit log deferred',id,error));
   await this.cleanPreviousProductImages(previous,null);
   return {ok:true};
  });
 }

 private setDefaultProductImage(id:string,imagePath:string|null,publish?:()=>Promise<void>){
  return this.db.$transaction(async tx=>{
   // Serialize uploads/removals per product. Keep the default unit and the
   // Product cover in the same commit; other sale units are separate packshots.
   const [product]=await tx.$queryRaw<{category:string;imagePath:string|null}[]>`
    SELECT "category","imagePath" FROM "Product" WHERE "id"=${id} FOR UPDATE
   `;
   if(!product||product.category==='combo')throw new NotFoundException('Product not found');
   await requireAdminManagedStock(tx,id);
   const defaults=await tx.productUnit.findMany({where:{productId:id,isDefault:true},select:{imagePath:true}});
   if(imagePath&&publish){
    await assertCoverNotShared(tx,id,imagePath);
    await publish();
   }
   await tx.product.update({where:{id},data:{imagePath}});
   await tx.productUnit.updateMany({where:{productId:id,isDefault:true},data:{imagePath}});
   return [product.imagePath,...defaults.map(unit=>unit.imagePath)];
  });
 }

 private async cleanPreviousProductImages(paths:(string|null)[], keep:string|null){
  for(const previous of new Set(paths)){
   // Only delete managed upload paths, never a tracked seed/studio asset.
   if(!previous||previous===keep||!isManagedProductImage(previous))continue;
   try{
    const [products,units,logos]=await this.db.$transaction([
     this.db.product.count({where:{imagePath:{in:[previous,'/'+ previous]}}}),
     this.db.productUnit.count({where:{imagePath:{in:[previous,'/'+ previous]}}}),
     this.db.partnerStore.count({where:{logoPath:{in:[previous,'/'+ previous]}}}),
    ]);
    if(!products&&!units&&!logos)await this.imageStorage.remove(previous);
   }catch(error){console.warn('[product-image] old image cleanup deferred',previous,error);}
  }
 }
 @Get('products') @RequireRoles(...managers, 'WAREHOUSE_STAFF') async list(){const rows=await this.db.product.findMany({where:{NOT:{id:{startsWith:COMBO_PREFIX}}, ...adminManagedStock},include:{inventory:true,partnerStore:{select:{id:true,name:true,status:true,dailyHours:true,themeTone:true}},units:{orderBy:[{sortOrder:'asc'},{multiplier:'asc'}]}},orderBy:{id:'asc'}});return rows;}
 @Get('categories') @RequireRoles(...managers, 'WAREHOUSE_STAFF') categories(){return this.db.category.findMany({orderBy:[{sortOrder:'asc'},{name:'asc'}]});}
 @Post('products/import-row') @RequireRoles(...managers)
 async importRow(@Body() b:any,@Req() req:any){
  if(typeof b?.fileHash!=='string'||!/^[0-9a-f]{64}$/.test(b.fileHash))
   throw new BadRequestException('Mã tệp Excel không hợp lệ.');
  const intent={fileHash:b.fileHash,row:integer(b.row,1,1048576)};
  if(!b.product||typeof b.product!=='object'||Array.isArray(b.product)||b.product.units!==undefined)
   throw new BadRequestException('Dữ liệu dòng Excel không hợp lệ.');
  if(b.mode==='create'){
   if(b.product.id!==undefined&&b.product.id!=='')
    throw new BadRequestException('Để trống SKU khi nhập sản phẩm mới.');
   return this.createProduct({...b.product,active:true},req,intent);
  }
  if(b.mode==='update')
   return this.updateProduct(str(b.product.id),{...b.product,saleUnitWrite:'base-only'},req,intent);
  throw new BadRequestException('Hành động nhập Excel không hợp lệ.');
 }

 @Post('products') @RequireRoles(...managers)
 async create(@Body() b:any,@Req() req:any){return this.createProduct(b,req);}
 private async createProduct(b:any,req:any,intent?:ProductImportIntent){
  const data=product(b);
  const units=b.units===undefined?null:normalizeProductUnits(b.units);
  if(units){
   const baseUnit=units.find(u=>u.multiplier===1)!;
   data.unit=baseUnit.name;
   data.price=baseUnit.price;
   data.oldPrice=baseUnit.oldPrice;
  }
  const initialStock=b.initialStock===undefined?0:integer(b.initialStock,0,1000000);
  const requestedId=b.id===undefined||b.id===''?null:str(b.id);
  if(requestedId?.startsWith(COMBO_PREFIX))throw new BadRequestException('Reserved combo ID');
  const receipt=intent&&productImportReceipt(intent,['create',data,initialStock]);
  return this.db.$transaction(async tx=>{
   if(receipt){
    const saved=await lockProductImportReceipt(tx,receipt);
    if(saved)return saved;
   }
   await tx.$queryRaw`SELECT 1::int AS locked FROM pg_advisory_xact_lock(742019, 1)`;
   let id=requestedId;
   if(!id){
    const existing=await tx.product.findMany({where:{id:{startsWith:'SKU-ID'}},select:{id:true}});
    let max=0n;
    for(const row of existing){
     const match=/^SKU-ID(\d+)$/.exec(row.id);
     if(match){const n=BigInt(match[1]);if(n>max)max=n;}
    }
    id='SKU-ID'+String(max+1n).padStart(2,'0');
   }
   if(!await tx.category.findUnique({where:{id:data.category}}))throw new BadRequestException('Unknown category');
   if(data.partnerStoreId)await requireLegacyPartnerTarget(tx,data.partnerStoreId);
   if(await tx.product.findUnique({where:{id}}))throw new ConflictException('Duplicate ID');
   const p=await tx.product.create({data:{id,unit:'',brand:'',origin:'',shelfLife:'',calories:'',sugar:'',sodium:'',protein:'',badge:'',desc:'',...data,costKnown:data.costPrice!==undefined&&data.costPrice>0,inventory:{create:{quantity:initialStock}}}});
   if(units)await syncProductUnits(tx,id,units);
   if(initialStock>0)await tx.stockMovement.create({data:{productId:id,delta:initialStock,reason:'Tồn kho ban đầu khi tạo sản phẩm',staffId:req.staff.id}});
   await tx.auditLog.create({data:{staffId:req.staff.id,action:'PRODUCT_CREATE:'+id}});
   await publishDashboardChanges(tx,'stock');
   return receipt ? saveProductImportReceipt(tx,receipt,req.staff.id,id) : p;
  });
 }
 @Patch('products/:id') @RequireRoles(...managers)
 async update(@Param('id') id:string,@Body() b:any,@Req() req:any){return this.updateProduct(id,b,req);}
 private async updateProduct(id:string,b:any,req:any,intent?:ProductImportIntent){
  if(id.startsWith(COMBO_PREFIX))throw new BadRequestException('Managed combo');
  // A metadata form must never replay a stale stock snapshot.
  if(b && (Object.hasOwn(b,'stock') || Object.hasOwn(b,'initialStock'))){
   throw new BadRequestException('Không đổi tồn kho khi sửa sản phẩm. Hãy dùng Điều chỉnh tồn kho hoặc Phiếu nhập kho.');
  }
  const writeMode=b?.saleUnitWrite;
  if(writeMode!==undefined && writeMode!=='base-only' && writeMode!=='preserve'){
   throw new BadRequestException('Invalid sale unit write mode');
  }
  if(writeMode && b.units!==undefined)throw new BadRequestException('Conflicting sale unit update');
  const data=product(writeMode==='base-only'?{...b,active:true}:b);
  delete data.costPrice;
  if(writeMode==='base-only'){
   // Only explicit bulk-import fields are writable. Do not replay status, markdown or flags
   // from the preview snapshot; import is not an activation or inventory operation.
   delete data.active;
   for(const key of ['oldPrice','shelfLife','calories','sugar','sodium','protein','badge']) delete data[key];
   if(data.unit!==undefined) data.unit=str(data.unit,80);
  }else if(writeMode==='preserve'){
   delete data.unit;
   delete data.price;
   delete data.oldPrice;
  }
  const units=b.units===undefined?null:normalizeProductUnits(b.units);
  if(units){
   const baseUnit=units.find(u=>u.multiplier===1)!;
   data.unit=baseUnit.name;
   data.price=baseUnit.price;
   data.oldPrice=baseUnit.oldPrice;
  }
  const receipt=intent&&productImportReceipt(intent,['update',id,data]);
  return this.db.$transaction(async tx=>{
   if(receipt){
    const saved=await lockProductImportReceipt(tx,receipt);
    if(saved)return saved;
   }
   if(!await tx.category.findUnique({where:{id:data.category}}))throw new BadRequestException('Unknown category');
   if(data.partnerStoreId)await requireLegacyPartnerTarget(tx,data.partnerStoreId);
   // Both explicit unit edits and image writes serialize on the product row.
   const [current]=await tx.$queryRaw<{category:string}[]>`
    SELECT "category" FROM "Product" WHERE "id"=${id} FOR UPDATE
   `;
   if(!current)throw new NotFoundException();
   await requireAdminManagedStock(tx,id);
   if(current.category==='combo')throw new BadRequestException('Managed combo');
   if(writeMode==='base-only'){
    const currentUnits=await tx.productUnit.findMany({where:{productId:id},select:{id:true,name:true,multiplier:true}});
    const baseUnits=currentUnits.filter(unit=>unit.multiplier===1);
    if(currentUnits.length && baseUnits.length!==1){
     throw new ConflictException('SKU cần đúng một quy cách cơ sở trước khi nhập hàng loạt. Hãy kiểm tra trong màn hình Sửa.');
    }
    const base=baseUnits[0];
    if(base){
     const name=data.unit??base.name;
     if(currentUnits.some(unit=>unit.id!==base.id&&unit.name.toLowerCase()===name.toLowerCase())){
      throw new ConflictException('Tên đơn vị cơ sở trùng với quy cách khác.');
     }
     await tx.productUnit.update({where:{id:base.id},data:{price:data.price,...(data.unit!==undefined?{name}: {})}});
     data.unit=name;
    }
   }
   const p=await tx.product.update({where:{id},data});
   if(units)await syncProductUnits(tx,id,units);
   await tx.auditLog.create({data:{staffId:req.staff.id,action:'PRODUCT_UPDATE:'+id}});
   await publishDashboardChanges(tx,'stock');
   return receipt ? saveProductImportReceipt(tx,receipt,req.staff.id,id) : p;
  });
 }
 @Delete('products/:id') @RequireRoles(...managers) async archive(@Param('id') id:string,@Req() req:any){if(id.startsWith(COMBO_PREFIX))throw new BadRequestException('Managed combo');return this.db.$transaction(async tx=>{if(!await tx.product.findUnique({where:{id}}))throw new NotFoundException();await requireAdminManagedStock(tx,id);await tx.product.update({where:{id},data:{active:false}});await tx.auditLog.create({data:{staffId:req.staff.id,action:'PRODUCT_ARCHIVE:'+id}});await publishDashboardChanges(tx,'stock');return {ok:true};});}
 // Protect the reference check and unlink from a concurrent category linking
 // the same managed path. Always reclaim after the row change has committed.
 private async lockCategoryImages(tx: Prisma.TransactionClient) {
  await tx.$queryRaw`SELECT 1::int AS locked FROM pg_advisory_xact_lock(742019, 3)`;
 }
 private async requireUploadedCategoryImage(path?: string) {
  const uploaded = this.categoryImageStorage.uploadedPath(path);
  if (uploaded && !await this.categoryImageStorage.exists(uploaded)) {
   throw new BadRequestException('Ảnh tải lên không còn tồn tại. Hãy chọn ảnh khác.');
  }
 }
 private async releaseCategoryImage(icon?: string | null) {
  const path = this.categoryImageStorage.uploadedPath(icon);
  if (!path) return;
  try {
   await this.db.$transaction(async tx => {
    await this.lockCategoryImages(tx);
    const icons = await tx.category.findMany({ where: { icon: { not: '' } }, select: { icon: true } });
    const referenced = icons.some(row => this.categoryImageStorage.uploadedPath(row.icon)?.toLowerCase() === path.toLowerCase());
    if (!referenced) await this.categoryImageStorage.removeUploaded(path);
   });
  } catch (error) {
   // A cleanup failure must not misreport a committed edit as a failed write.
   // Retain the file if the database cannot verify it is unreferenced.
   console.warn('[category-image] cleanup incomplete', path, error);
  }
 }
 private async writeCategoryImage(id: string, icon: string, action: string, staffId: string) {
  return this.db.$transaction(async tx => {
   await this.lockCategoryImages(tx);
   const current = await tx.category.findUnique({ where: { id }, select: { icon: true } });
   if (!current) throw new NotFoundException('Category not found');
   if ((current.icon ?? '') === icon) return null;
   await this.requireUploadedCategoryImage(icon);
   await tx.category.update({ where: { id }, data: { icon } });
   await tx.auditLog.create({ data: { staffId, action: action + ':' + id } });
   return current.icon;
  });
 }

 @Post('categories/:id/images')
 @UseInterceptors(UploadConcurrencyInterceptor,FileInterceptor('file',imageUploadOptions(5*1024*1024)))
 @RequireRoles(...managers)
 async uploadCategoryImage(@Param('id') id:string,@UploadedFile() file?:{buffer:Buffer},@Req() req?:any) {
  if (!file?.buffer) throw new BadRequestException('Image file is required');
  if (!await this.db.category.findUnique({ where: { id }, select: { id: true } })) throw new NotFoundException('Category not found');
  const nextPath = await this.categoryImageStorage.save(id, file.buffer);
  try {
   const previous = await this.writeCategoryImage(id, nextPath, 'CATEGORY_IMAGE_UPLOAD', req.staff.id);
   await this.releaseCategoryImage(previous);
  } catch (error) {
   // A transaction error may be ambiguous. Verify references before unlinking.
   await this.releaseCategoryImage(nextPath);
   throw error;
  }
  return { id, icon: nextPath };
 }

 @Delete('categories/:id/images')
 @RequireRoles(...managers)
 async deleteCategoryImage(@Param('id') id:string,@Req() req:any) {
  const previous = await this.writeCategoryImage(id, '', 'CATEGORY_IMAGE_DELETE', req.staff.id);
  await this.releaseCategoryImage(previous);
  return { ok: true };
 }

 @Post('categories')
 @RequireRoles(...managers)
 async createCategory(@Body() b:any,@Req() req:any) {
  const id = str(b?.id), name = str(b?.name), meta = categoryMeta(b);
  if (id === 'all') throw new BadRequestException('Mã “all” dành cho bộ lọc Tất cả sản phẩm. Vui lòng chọn mã khác.');
  return this.db.$transaction(async tx => {
   await this.lockCategoryImages(tx);
   if (await tx.category.findUnique({ where: { id } })) throw new ConflictException();
   await this.requireUploadedCategoryImage(meta.icon);
   const category = await tx.category.create({ data: { id, name, ...meta } });
   await tx.auditLog.create({ data: { staffId: req.staff.id, action: 'CATEGORY_CREATE:' + id } });
   await publishDashboardChanges(tx,'stock');
   return category;
  });
 }

 @Patch('categories/:id')
 @RequireRoles(...managers)
 async rename(@Param('id') id:string,@Body() b:any,@Req() req:any) {
  const name = str(b?.name), meta = categoryMeta(b);
  const { category, previous } = await this.db.$transaction(async tx => {
   await this.lockCategoryImages(tx);
   const current = await tx.category.findUnique({ where: { id }, select: { icon: true } });
   if (!current) throw new NotFoundException();
   const iconChanged = meta.icon !== undefined && meta.icon !== current.icon;
   if (iconChanged) await this.requireUploadedCategoryImage(meta.icon);
   const category = await tx.category.update({ where: { id }, data: { name, ...meta } });
   await tx.auditLog.create({ data: { staffId: req.staff.id, action: 'CATEGORY_UPDATE:' + id } });
   await publishDashboardChanges(tx,'stock');
   return { category, previous: iconChanged ? current.icon : null };
  });
  await this.releaseCategoryImage(previous);
  return category;
 }

 @Delete('categories/:id')
 @RequireRoles(...managers)
 async removeCategory(@Param('id') id:string,@Req() req:any) {
  let previous: string | null;
  try {
   previous = await this.db.$transaction(async tx => {
    await this.lockCategoryImages(tx);
    if (await tx.product.count({ where: { category: id } })) throw new ConflictException('Category in use');
    const current = await tx.category.findUnique({ where: { id }, select: { icon: true } });
    if (!current) throw new NotFoundException();
    await tx.category.delete({ where: { id } });
    await tx.auditLog.create({ data: { staffId: req.staff.id, action: 'CATEGORY_DELETE:' + id } });
    await publishDashboardChanges(tx,'stock');
    return current.icon;
   });
  } catch (error) {
   if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') {
    throw new ConflictException('Category in use');
   }
   throw error;
  }
  await this.releaseCategoryImage(previous);
  return { ok: true };
 }
 @Post('inventory/:id/movements')
 @RequireRoles(...warehouse)
 async adjust(@Param('id') id:string,@Body() b:any,@Req() req:any) {
  const delta = integer(b?.delta,-1000000,1000000), reason = str(b?.reason,500);
  if (!delta) throw new BadRequestException('Zero movement');
  const operationId: unknown = b?.operationId;
  if (operationId !== undefined && (typeof operationId !== 'string' || !/^[a-f0-9]{32}$/.test(operationId))) {
   throw new BadRequestException('Mã điều chỉnh tồn kho không hợp lệ');
  }
  const movementId = operationId === undefined ? undefined : 'inv-adjust:' + operationId;
  const expected = b.expected === undefined ? undefined : {
   quantity: integer(b.expected?.quantity), reservedQuantity: integer(b.expected?.reservedQuantity),
  };
  return this.db.$transaction(async tx => {
   if (movementId) {
    // Use the immutable ledger row as the durable receipt. Only one write
    // can resolve a given operation, including retries from another connection.
    await tx.$queryRaw`SELECT 1::int AS locked FROM pg_advisory_xact_lock(742021, hashtext(${movementId}))`;
    const existing = await tx.stockMovement.findUnique({ where: { id: movementId } });
    if (existing) {
     if (existing.productId !== id || existing.delta !== delta || existing.reason !== reason || existing.staffId !== req.staff.id) {
      throw new ConflictException({ code:'ADJUSTMENT_KEY_CONFLICT', message:'Mã điều chỉnh đã gắn với thao tác khác.' });
     }
     return existing;
    }
   }
   await requireAdminManagedStock(tx,id);
   const current = await tx.inventory.findUnique({ where: { productId: id } });
   if (!current) throw new NotFoundException('Inventory not found');
   const changedState = () => new ConflictException({
    code:'INVENTORY_CHANGED', message:'Tồn kho hoặc lượng giữ đã thay đổi. Hãy xem lại trước khi điều chỉnh.',
   });
   if (expected && (expected.quantity !== current.quantity || expected.reservedQuantity !== current.reservedQuantity)) throw changedState();
   const next = current.quantity + delta;
   if (next < current.reservedQuantity || next < 0 || next > 2147483647) throw changedState();
   const changed = await tx.inventory.updateMany({
    where:{productId:id,quantity:current.quantity,reservedQuantity:current.reservedQuantity}, data:{quantity:next},
   });
   if (changed.count !== 1) throw changedState();
   if (delta > 0) await tx.product.update({ where:{id}, data:{costKnown:false} });
   const movement = await tx.stockMovement.create({
    data:{id:movementId,productId:id,delta,reason,staffId:req.staff.id},
   });
   await tx.auditLog.create({ data:{staffId:req.staff.id,action:'STOCK_ADJUST:'+id} });
   await publishDashboardChanges(tx,'stock');
   return movement;
  });
 }

 @Get('inventory/movements/worklist')
 @RequireRoles(...warehouse)
 movementWorklist(@Query() query: Record<string,unknown>) {
  return this.db.$transaction(tx => loadStockMovementWorklist(tx, query), {isolationLevel:'RepeatableRead'});
 }
 @Get('inventory/movements') @RequireRoles(...warehouse) movements(){return this.db.stockMovement.findMany({where:{product:adminManagedStock},orderBy:{createdAt:'desc'},take:100});}
}
