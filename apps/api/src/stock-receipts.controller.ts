import {Body,ConflictException,Controller,Get,NotFoundException,Param,Post,Req,UseGuards,BadRequestException} from '@nestjs/common';
import {PrismaService} from './prisma.service';
import {StaffGuard,RequireRoles} from './auth';
import {retailPriceFromCost} from './commerce-domain';

const roles=['SUPER_ADMIN','STORE_MANAGER','WAREHOUSE_STAFF'];
function text(v:unknown,max=200){if(typeof v!=='string'||!v.trim()||v.trim().length>max)throw new BadRequestException('Invalid text');return v.trim();}
function int(v:unknown,min=0,max=2147483647){if(typeof v!=='number'||!Number.isSafeInteger(v)||v<min||v>max)throw new BadRequestException('Invalid number');return v;}
function weightedAverageCost(oldQuantity:number,oldCost:number,addedQuantity:number,addedCost:number,totalQuantity:number){const numerator=BigInt(oldQuantity)*BigInt(oldCost)+BigInt(addedQuantity)*BigInt(addedCost);return Number((numerator+BigInt(totalQuantity)/2n)/BigInt(totalQuantity));}

@Controller('admin/inventory/receipts') @UseGuards(StaffGuard) @RequireRoles(...roles)
export class StockReceiptsController {
 constructor(private db:PrismaService){}
 @Get() list(){return this.db.stockReceipt.findMany({include:{items:{include:{product:{select:{id:true,name:true,unit:true}}}}},orderBy:{createdAt:'desc'},take:100});}
 @Get(':id') async get(@Param('id') id:string){const row=await this.db.stockReceipt.findUnique({where:{id},include:{items:{include:{product:{select:{id:true,name:true,unit:true}}}}}});if(!row)throw new NotFoundException();return row;}
 @Post() async create(@Body() b:any,@Req() req:any){
  const reference=text(b?.reference,80),supplierName=text(b?.supplierName,160),notes=typeof b?.notes==='string'?b.notes.slice(0,1000):'';
  if(!Array.isArray(b?.items)||!b.items.length||b.items.length>200)throw new BadRequestException('Receipt requires 1-200 items');
  const seen=new Set<string>();
  const items=b.items.map((x:any)=>{
   const productId=text(x?.productId,100),
     quantity=int(x?.quantity,1,1000000),
     unitCost=int(x?.unitCost,0,2147483647),
     multiplier=typeof x?.multiplier==='number'&&Number.isInteger(x.multiplier)&&x.multiplier>0?x.multiplier:1,
     unitName=typeof x?.unitName==='string'?x.unitName.slice(0,50):null;
   if(seen.has(productId))throw new BadRequestException('Duplicate product line');
   seen.add(productId);
   return {productId,quantity,unitCost,multiplier,unitName};
  });
  try{return await this.db.$transaction(async tx=>{const products=await tx.product.findMany({where:{id:{in:items.map((x:any)=>x.productId)},active:true},select:{id:true}});if(products.length!==items.length)throw new BadRequestException('Product missing or inactive');const receipt=await tx.stockReceipt.create({data:{reference,supplierName,notes,createdBy:req.staff.id,items:{create:items}},include:{items:true}});await tx.auditLog.create({data:{staffId:req.staff.id,action:'STOCK_RECEIPT_DRAFT:'+receipt.id}});return receipt;});}catch(e:any){if(e.code==='P2002')throw new ConflictException('Receipt reference already exists');throw e;}
 }
 @Post(':id/confirm') async confirm(@Param('id') id:string,@Req() req:any){
  try {
   return await this.db.$transaction(async tx=>{
    const receipt=await tx.stockReceipt.findUnique({where:{id},include:{items:true}});
    if(!receipt)throw new NotFoundException();
    if(receipt.status!=='DRAFT')throw new ConflictException('Receipt already processed');
    const changed=await tx.stockReceipt.updateMany({where:{id,status:'DRAFT'},data:{status:'CONFIRMED',confirmedAt:new Date()}});
    if(changed.count!==1)throw new ConflictException('Receipt already processed');
    for(const line of receipt.items){
     const mult=line.multiplier&&line.multiplier>0?line.multiplier:1;
     const baseAddedQty=line.quantity*mult;
     const baseAddedCost=Math.round(line.unitCost/mult);
     const current=await tx.inventory.findUnique({where:{productId:line.productId},include:{product:{select:{costPrice:true,costKnown:true}}}});
     if(!current||current.quantity>2147483647-baseAddedQty)throw new ConflictException('Inventory missing or quantity overflow: '+line.productId);
     const nextQuantity=current.quantity+baseAddedQty;
     const nextCost=current.quantity===0?baseAddedCost:current.product.costKnown?weightedAverageCost(current.quantity,current.product.costPrice,baseAddedQty,baseAddedCost,nextQuantity):current.product.costPrice;
     const nextPrice=nextCost>0?retailPriceFromCost(nextCost):undefined;
     await tx.inventory.update({where:{productId:line.productId},data:{quantity:nextQuantity}});
     if(current.quantity===0||current.product.costKnown)await tx.product.update({where:{id:line.productId},data:{costPrice:nextCost,costKnown:true,...(nextPrice!==undefined?{price:nextPrice}:{})}});
     await tx.stockMovement.create({data:{productId:line.productId,delta:baseAddedQty,reason:'Phiếu nhập '+receipt.reference,staffId:req.staff.id,receiptId:id}});
    }
    await tx.auditLog.create({data:{staffId:req.staff.id,action:'STOCK_RECEIPT_CONFIRM:'+id}});
    return tx.stockReceipt.findUnique({where:{id},include:{items:true}});
   },{isolationLevel:'Serializable'});
  } catch(e:any) {
   if(e?.code==='P2034')throw new ConflictException('Kho vừa thay đổi khi xác nhận phiếu nhập. Hãy tải lại và xác nhận lại.');
   throw e;
  }
 }
}