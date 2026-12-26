import { createHash } from 'node:crypto';
import { receiptSalesImpact } from './receipt-cost-impact';
import {Body,ConflictException,Controller,Get,NotFoundException,Param,Patch,Post,Query,Req,UseGuards,BadRequestException} from '@nestjs/common';
import {publishDashboardChanges} from './notification-events';
import {PrismaService} from './prisma.service';
import {StaffGuard,RequireRoles} from './auth';
import {retailPriceFromCost} from './commerce-domain';
import {receiptBaseSaleUnit,receiptWeightedCost,receiptCostBasis,correctedReceiptCost,type ReceiptCostBasis} from './stock-receipt-pricing';
import {adminManagedStock, requireAdminManagedStock} from './admin-managed-stock';
import type {Prisma} from '@prisma/client';
import {loadStockReceiptWorklist,stockReceiptItems} from './stock-receipt-worklist';

const roles=['SUPER_ADMIN','STORE_MANAGER','WAREHOUSE_STAFF'];
function text(v:unknown,max=200){if(typeof v!=='string'||!v.trim()||v.trim().length>max)throw new BadRequestException('Invalid text');return v.trim();}
function int(v:unknown,min=0,max=2147483647){if(typeof v!=='number'||!Number.isSafeInteger(v)||v<min||v>max)throw new BadRequestException('Invalid number');return v;}

function parseDraft(b:any){
  const reference=text(b?.reference,80),supplierName=text(b?.supplierName,160),notes=typeof b?.notes==='string'?b.notes.slice(0,1000):'';
  if(!Array.isArray(b?.items)||!b.items.length||b.items.length>200)throw new BadRequestException('Receipt requires 1-200 items');
  const seen=new Set<string>();
  const items=b.items.map((x:any)=>{
   const productId=text(x?.productId,100),
     quantity=int(x?.quantity,1,1000000),
     unitCost=int(x?.unitCost,0,2147483647),
     multiplier=x?.multiplier===undefined?1:int(x.multiplier,1,100000),
     unitName=typeof x?.unitName==='string'?x.unitName.slice(0,50):null;
   if(seen.has(productId))throw new BadRequestException('Duplicate product line');
   seen.add(productId);
   return {productId,quantity,unitCost,multiplier,unitName};
  });
  return {reference,supplierName,notes,items};
}
function receiptSnapshot(row:any){
 const items=row.items.map((line:any)=>[line.productId,line.quantity,line.unitCost,line.multiplier,line.unitName??null]);
 items.sort((a:any,b:any)=>String(a[0]).localeCompare(String(b[0])));
 return JSON.stringify([row.status,row.reference,row.supplierName,row.notes,items]);
}
function assertExpected(row:any,expected:any){
 if(!expected||!Array.isArray(expected.items)||expected.items.length>200||expected.items.some((line:any)=>!line||typeof line!=='object')||
    receiptSnapshot(row)!==receiptSnapshot(expected)){
  throw new ConflictException('Phiếu nhập đã thay đổi. Hãy mở lại phiếu trước khi lưu hoặc xác nhận.');
 }
}
const receiptProductSelect = {costPrice:true,costKnown:true,price:true,unit:true,baseUnit:true,units:{
 orderBy:[{sortOrder:'asc' as const},{id:'asc' as const}],
 select:{id:true,name:true,multiplier:true,price:true,oldPrice:true,isDefault:true,sortOrder:true},
}} satisfies Prisma.ProductSelect;
type ReceiptProduct = Prisma.ProductGetPayload<{select:typeof receiptProductSelect}>;
async function applyReceiptCost(tx:Prisma.TransactionClient,productId:string,product:ReceiptProduct,nextCost:number){
 const base=receiptBaseSaleUnit(product);
 let nextPrice:number|undefined;
 if(nextCost>0&&(base||product.units.length===0)){
  if(nextCost>1_800_000_000)throw new ConflictException('Giá vốn vượt giới hạn để tính giá bán: '+productId);
  nextPrice=retailPriceFromCost(nextCost);
 }
 if(base&&nextPrice!==undefined)await tx.productUnit.update({where:{id:base.id},data:{price:nextPrice}});
 await tx.product.update({where:{id:productId},data:{
  costPrice:nextCost,costKnown:true,...(nextPrice!==undefined?{price:nextPrice}:{}),
  ...(base&&nextPrice!==undefined?{unit:base.name,baseUnit:base.name,oldPrice:base.oldPrice}:{}),
 }});
}
const basisId=(lineId:string)=>'receipt-cost-basis:'+lineId;
const basisPrefix='STOCK_RECEIPT_COST_BASIS:';
async function saveCostBasis(tx:Prisma.TransactionClient,lineId:string,staffId:string,basis:ReceiptCostBasis){
 await tx.auditLog.create({data:{id:basisId(lineId),staffId,action:basisPrefix+JSON.stringify(basis)}});
}

type CorrectionMode = 'CURRENT_ONLY' | 'INVOICE_CORRECTION';
function parseCorrection(b:any){
  const supplierName=text(b?.supplierName,160),notes=typeof b?.notes==='string'?b.notes.slice(0,1000):'';
  const reason=text(b?.reason,200);
  if(!Array.isArray(b?.items)||b.items.length>200)throw new BadRequestException('Dòng hàng không hợp lệ');
  const prices=new Map<string,number>();
  for(const x of b.items){
   const productId=text(x?.productId,100);
   if(x.quantity!==undefined||x.multiplier!==undefined||x.unitName!==undefined)throw new BadRequestException('Không được thay đổi số lượng hoặc quy cách đã ghi kho.');
   if(prices.has(productId))throw new BadRequestException('Trùng sản phẩm');
   prices.set(productId,int(x?.unitCost));
  }
  const mode:CorrectionMode=b?.mode??'CURRENT_ONLY';
  if(mode!=='CURRENT_ONLY'&&mode!=='INVOICE_CORRECTION')throw new BadRequestException('Chế độ điều chỉnh không hợp lệ');
  return {supplierName,notes,reason,prices,mode};
}

async function prepareCorrection(tx:Prisma.TransactionClient,id:string,b:any,prices:Map<string,number>,mode:CorrectionMode){
   const receipt=await tx.stockReceipt.findUnique({where:{id},include:{items:true}});
   if(!receipt)throw new NotFoundException();
   if(receipt.status!=='CONFIRMED')throw new ConflictException('Phiếu chưa ghi kho');
   assertExpected(receipt,b?.expected);
   if(prices.size!==receipt.items.length||receipt.items.some(x=>!prices.has(x.productId)))throw new BadRequestException('Không được thêm hoặc bớt dòng đã ghi kho.');
   const confirmationAudit=await tx.auditLog.findFirst({where:{action:'STOCK_RECEIPT_CONFIRM:'+id},
     select:{createdAt:true},orderBy:{createdAt:'asc'}});
   const plan=[];
   for(const line of receipt.items){
    const nextUnitCost=prices.get(line.productId)!;
    if(nextUnitCost===line.unitCost)continue;
    await requireAdminManagedStock(tx,line.productId);
    const movement=await tx.stockMovement.findMany({where:{receiptId:id,productId:line.productId}});
    if(movement.length!==1||movement[0].delta!==line.quantity*line.multiplier)throw new ConflictException('Không đối chiếu được lịch sử nhập của '+line.productId);
    const later=await tx.stockMovement.findMany({where:{productId:line.productId,createdAt:{gte:movement[0].createdAt},id:{not:movement[0].id}},select:{id:true,delta:true,reason:true,createdAt:true},orderBy:{id:"asc"}});
    // A later positive movement changes the valuation basis. Do not guess a historic cost.
    if(later.some(x=>x.delta>0||+x.createdAt===+movement[0].createdAt))throw new ConflictException('SKU '+line.productId+' đã có nhập/điều chỉnh kho sau phiếu này. Cần đối soát giá vốn lịch sử trước khi sửa.');
    const current=await tx.inventory.findUnique({where:{productId:line.productId},include:{product:{select:receiptProductSelect}}});
    if(!current||!current.product.costKnown)throw new ConflictException('Chưa đủ dữ liệu giá vốn cho '+line.productId);
    const postQuantity=current.quantity-later.reduce((sum,x)=>sum+x.delta,0);
    if(!Number.isSafeInteger(postQuantity)||postQuantity<movement[0].delta||postQuantity>2147483647)throw new ConflictException('Không đối chiếu được số lượng nhập của '+line.productId);
    const savedBasis=await tx.auditLog.findUnique({where:{id:basisId(line.id)},select:{action:true,createdAt:true}});
    let basis:ReceiptCostBasis;
    if(savedBasis){
     if(!savedBasis.action.startsWith(basisPrefix))throw new ConflictException('Không đọc được giá vốn gốc');
     basis=JSON.parse(savedBasis.action.slice(basisPrefix.length));
     if(basis.quantity!==postQuantity||correctedReceiptCost(basis,line.quantity,line.unitCost)!==current.product.costPrice)throw new ConflictException('Giá vốn đã thay đổi. Hãy đối soát trước khi sửa.');
    }else{
     // Legacy receipts have only the rounded carrying value. Preserve that
     // recorded valuation as the adjustment anchor instead of inventing old cost.
     basis={quantity:postQuantity,value:String(BigInt(postQuantity)*BigInt(current.product.costPrice)),originalUnitCost:line.unitCost,source:'LEGACY'};
    }
    let nextCost:number;
    try{nextCost=correctedReceiptCost(basis,line.quantity,nextUnitCost);}catch{throw new ConflictException('Giá vốn sau điều chỉnh không hợp lệ: '+line.productId);}

    const base=receiptBaseSaleUnit(current.product);
    const oldRetail=base?.price??(current.product.units.length===0?current.product.price:null);
    let nextRetail=oldRetail;
    if(nextCost>0&&(base||current.product.units.length===0)){
     if(nextCost>1_800_000_000)throw new ConflictException('Giá vốn vượt giới hạn để tính giá bán: '+line.productId);
     nextRetail=retailPriceFromCost(nextCost);
    }
    const sales=await receiptSalesImpact(tx,line.productId,movement[0].createdAt,later,current.reservedQuantity,nextCost,
      basis.source==='CONFIRMATION' || (basis.source===undefined && !!savedBasis && !!confirmationAudit && +savedBasis.createdAt<=+confirmationAudit.createdAt));
    const impact={productId:line.productId,oldUnitCost:line.unitCost,newUnitCost:nextUnitCost,
      oldCost:current.product.costPrice,newCost:nextCost,oldRetail,newRetail:nextRetail,
      stockQuantity:current.quantity,reservedQuantity:current.reservedQuantity,
      invoiceDelta:String(BigInt(line.quantity)*BigInt(nextUnitCost-line.unitCost)),
      inventoryDelta:String(BigInt(current.quantity)*BigInt(nextCost-current.product.costPrice)),
      soldQuantity:sales.soldQuantity,orderCount:sales.orderCount,
      potentialCogsAdjustment:sales.adjustment,blockedReason:sales.blockedReason};
    plan.push({line,current,basis,savedBasis,nextCost,nextUnitCost,sales,impact,movementIds:later.map(m=>m.id)});
   }
   // Hash the complete authoritative calculation and exact sale/stock evidence.
   // A preview is read-only; the write recomputes it inside Serializable.
   plan.sort((a,b)=>a.line.productId.localeCompare(b.line.productId));
   const token=createHash('sha256').update(JSON.stringify([receiptSnapshot(receipt),mode,
     plan.map(p=>[p.impact,p.sales.entries,p.movementIds])])).digest('hex');
   const eligible=plan.every(p=>!p.sales.blockedReason);
   const cogsAdjustment=mode==='CURRENT_ONLY'?'0':eligible?String(plan.reduce((sum,p)=>sum+BigInt(p.sales.adjustment??'0'),0n)):null;
   const preview={mode,token,eligible,items:plan.map(p=>p.impact),cogsAdjustment,
     profitAdjustment:cogsAdjustment===null?null:String(-BigInt(cogsAdjustment))};
   return {receipt,plan,preview};
}

@Controller('admin/inventory/receipts') @UseGuards(StaffGuard) @RequireRoles(...roles)
export class StockReceiptsController {
 constructor(private db:PrismaService){}
 @Get() list(){return this.db.stockReceipt.findMany({include:{items:{include:{product:{select:{id:true,name:true,unit:true}}}}},orderBy:{createdAt:'desc'},take:100});}
 @Get('worklist') worklist(@Query() query: Record<string,unknown>) {
  return this.db.$transaction(tx => loadStockReceiptWorklist(tx, query), {isolationLevel:'RepeatableRead'});
 }
 @Get(':id') async get(@Param('id') id:string){const row=await this.db.stockReceipt.findUnique({where:{id},include:{items:{include:{product:{select:{id:true,name:true,unit:true}}}}}});if(!row)throw new NotFoundException();return row;}
 @Post() async create(@Body() b:any,@Req() req:any){
  const {reference,supplierName,notes,items}=parseDraft(b);
  try{return await this.db.$transaction(async tx=>{const products=await tx.product.findMany({where:{id:{in:items.map((x:any)=>x.productId)},active:true,...adminManagedStock},select:{id:true}});if(products.length!==items.length)throw new BadRequestException('SKU không tồn tại, ngừng bán hoặc do gian hàng tự vận hành.');const receipt=await tx.stockReceipt.create({data:{reference,supplierName,notes,createdBy:req.staff.id,items:{create:items}},include:{items:true}});await tx.auditLog.create({data:{staffId:req.staff.id,action:'STOCK_RECEIPT_DRAFT:'+receipt.id}});return receipt;});}catch(e:any){if(e.code==='P2002')throw new ConflictException('Receipt reference already exists');throw e;}
 }
 // Drafts are editable until posting; confirmed quantities/units are immutable.
 @Patch(':id') async edit(@Param('id') id:string,@Body() b:any,@Req() req:any){
  const draft=parseDraft(b);
  try{return await this.db.$transaction(async tx=>{
   const receipt=await tx.stockReceipt.findUnique({where:{id},include:{items:true}});
   if(!receipt)throw new NotFoundException();
   if(receipt.status!=='DRAFT')throw new ConflictException('Phiếu đã ghi kho. Dùng Điều chỉnh giá nhập.');
   assertExpected(receipt,b?.expected);
   const products=await tx.product.findMany({where:{id:{in:draft.items.map((x:any)=>x.productId)},active:true,...adminManagedStock},select:{id:true}});
   if(products.length!==draft.items.length)throw new BadRequestException('SKU không tồn tại, ngừng bán hoặc do gian hàng tự vận hành.');
   const result=await tx.stockReceipt.update({where:{id},data:{
    reference:draft.reference,supplierName:draft.supplierName,notes:draft.notes,
    items:{deleteMany:{},create:draft.items},
   },include:stockReceiptItems});
   await tx.auditLog.create({data:{staffId:req.staff.id,action:'STOCK_RECEIPT_EDIT_DRAFT:'+id}});
   return result;
  },{isolationLevel:'Serializable'});}catch(e:any){
   if(e?.code==='P2002')throw new ConflictException('Mã phiếu đã tồn tại.');
   if(e?.code==='P2034')throw new ConflictException('Phiếu vừa thay đổi. Hãy tải lại.');
   throw e;
  }
 }
 // Preview is a repeatable, read-only snapshot. Existing clients keep current-cost behavior.
 @Post(':id/cost-preview') @RequireRoles('SUPER_ADMIN','STORE_MANAGER')
 async previewCost(@Param('id') id:string,@Body() b:any){
  const {prices,mode}=parseCorrection(b);
  return this.db.$transaction(async tx=>(await prepareCorrection(tx,id,b,prices,mode)).preview,
    {isolationLevel:'RepeatableRead'});
 }
 @Get(':id/cost-adjustments') @RequireRoles('SUPER_ADMIN','STORE_MANAGER')
 async adjustmentHistory(@Param('id') id:string){
  const entries=await this.db.orderCostAdjustment.findMany({where:{receiptItem:{receiptId:id}},
    select:{id:true,amount:true,previousCost:true,correctedCost:true,createdAt:true,
      orderItem:{select:{orderId:true,productId:true,quantity:true,unitMultiplier:true}},
      audit:{select:{action:true,staff:{select:{name:true}}}}},orderBy:[{createdAt:'desc'},{id:'desc'}],take:200});
  return entries.map(({audit,...e})=>{
   const payload=JSON.parse(audit.action.slice(('STOCK_RECEIPT_CORRECT_COST:'+id+':').length));
   return {...e,amount:String(e.amount),previousCost:String(e.previousCost),correctedCost:String(e.correctedCost),
     reason:typeof payload.reason==='string'?payload.reason:'',staffName:audit.staff?.name??null};
  });
 }
 // Posted receipts never replay stock or overwrite immutable order snapshots.
 @Patch(':id/cost') @RequireRoles('SUPER_ADMIN','STORE_MANAGER')
 async correctCost(@Param('id') id:string,@Body() b:any,@Req() req:any){
  const {supplierName,notes,reason,prices,mode}=parseCorrection(b);
  try{return await this.db.$transaction(async tx=>{
   const {plan,preview}=await prepareCorrection(tx,id,b,prices,mode);
   if((b?.mode!==undefined||b?.previewToken!==undefined) && b?.previewToken!==preview.token)
    throw new ConflictException('Dữ liệu kho/đơn đã thay đổi. Hãy xem lại tác động trước khi lưu.');
   if(mode==='INVOICE_CORRECTION'&&!preview.eligible)
    throw new ConflictException(plan.find(p=>p.sales.blockedReason)?.sales.blockedReason??'Cần đối soát giá vốn đã bán.');
   for(const p of plan){
    const {line,current,basis,savedBasis,nextCost,nextUnitCost,sales}=p;
    if(!savedBasis)await saveCostBasis(tx,line.id,req.staff.id,basis);
    await applyReceiptCost(tx,line.productId,current.product,nextCost);
    await tx.stockReceiptItem.update({where:{id:line.id},data:{unitCost:nextUnitCost}});
    const audit=await tx.auditLog.create({data:{staffId:req.staff.id,action:'STOCK_RECEIPT_CORRECT_COST:'+id+':'+JSON.stringify({
      productId:line.productId,oldUnitCost:line.unitCost,newUnitCost:nextUnitCost,oldCost:current.product.costPrice,newCost:nextCost,reason,mode,
      cogsAdjustment:mode==='INVOICE_CORRECTION'?sales.adjustment:'0',
    })}});
    if(mode==='INVOICE_CORRECTION'&&sales.entries.length)await tx.orderCostAdjustment.createMany({data:sales.entries.map(e=>({
      receiptItemId:line.id,orderItemId:e.orderItemId,auditId:audit.id,
      previousCost:BigInt(e.previousCost),correctedCost:BigInt(e.correctedCost),amount:BigInt(e.amount),
    }))});
   }
   const result=await tx.stockReceipt.update({where:{id},data:{supplierName,notes},include:stockReceiptItems});
   await tx.auditLog.create({data:{staffId:req.staff.id,action:'STOCK_RECEIPT_CORRECT:'+id+':'+reason}});
   await publishDashboardChanges(tx,'stock',...(mode==='INVOICE_CORRECTION'?['finance' as const]:[]));
   return result;
  },{isolationLevel:'Serializable'});}catch(e:any){
   if(e?.code==='P2034'||e?.code==='P2002')throw new ConflictException('Phiếu hoặc kho vừa thay đổi. Hãy tải lại trước khi sửa.');
   throw e;
  }
 }
 @Post(':id/confirm') async confirm(@Param('id') id:string,@Req() req:any,@Body() b:any){
  try {
   return await this.db.$transaction(async tx=>{
    const receipt=await tx.stockReceipt.findUnique({where:{id},include:{items:true}});
    if(!receipt)throw new NotFoundException();
    if(receipt.status!=='DRAFT')throw new ConflictException('Receipt already processed');
    if(b?.expected!==undefined)assertExpected(receipt,b.expected);
    const changed=await tx.stockReceipt.updateMany({where:{id,status:'DRAFT'},data:{status:'CONFIRMED',confirmedAt:new Date()}});
    if(changed.count!==1)throw new ConflictException('Receipt already processed');
    for(const line of receipt.items){
     await requireAdminManagedStock(tx,line.productId);
     const mult=line.multiplier&&line.multiplier>0?line.multiplier:1;
     const baseAddedQty=line.quantity*mult;
     const current=await tx.inventory.findUnique({
      where:{productId:line.productId},
      include:{product:{select:receiptProductSelect}},
     });
     if(!current||!Number.isSafeInteger(baseAddedQty)||baseAddedQty<1||current.quantity>2147483647-baseAddedQty)throw new ConflictException('Tồn kho không hợp lệ hoặc số lượng nhập vượt giới hạn: '+line.productId);
     await tx.inventory.update({where:{productId:line.productId},data:{quantity:current.quantity+baseAddedQty}});
     const product=current.product;
     if(current.quantity===0||product.costKnown){
      const nextCost=receiptWeightedCost(current.quantity,product.costPrice,line.quantity,line.unitCost,mult);
      await applyReceiptCost(tx,line.productId,product,nextCost);
      await saveCostBasis(tx,line.id,req.staff.id,{...receiptCostBasis(current.quantity,product.costPrice,line.quantity,line.unitCost,mult),source:'CONFIRMATION'});
     }
     await tx.stockMovement.create({data:{productId:line.productId,delta:baseAddedQty,reason:'Phiếu nhập '+receipt.reference,staffId:req.staff.id,receiptId:id}});
    }
    await tx.auditLog.create({data:{staffId:req.staff.id,action:'STOCK_RECEIPT_CONFIRM:'+id}});
    await publishDashboardChanges(tx, 'stock');
    return tx.stockReceipt.findUnique({where:{id},include:{items:true}});
   },{isolationLevel:'Serializable'});
  } catch(e:any) {
   if(e?.code==='P2034')throw new ConflictException('Kho vừa thay đổi khi xác nhận phiếu nhập. Hãy tải lại và xác nhận lại.');
   throw e;
  }
 }
}