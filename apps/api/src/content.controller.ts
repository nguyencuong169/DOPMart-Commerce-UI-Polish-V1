import {Controller,Get,Put,Body,Param,Req,UseGuards,BadRequestException,Query} from '@nestjs/common';
import {PrismaService} from './prisma.service';
import {StaffGuard,RequireRoles} from './auth';
const roles=['SUPER_ADMIN','STORE_MANAGER','PRODUCT_MANAGER'];
function text(v:unknown,max:number){if(typeof v!=='string'||v.length>max)throw new BadRequestException('Invalid text');return v;}
@Controller() export class ContentController {
 constructor(private db:PrismaService){}
 @Get('homepage') async home(){return {banners:await this.db.banner.findMany({where:{active:true},orderBy:{sortOrder:'asc'}})};}
 @Get('promotions') async promotions(){const now=new Date();const rows=await this.db.promotion.findMany({where:{active:true,AND:[{OR:[{startsAt:null},{startsAt:{lte:now}}]},{OR:[{endsAt:null},{endsAt:{gt:now}}]}]}});const counts=await this.db.order.groupBy({by:['promotionCode'],where:{promotionCode:{in:rows.map(p=>p.code)},status:{not:'cancelled'}},_count:{_all:true}});const used=new Map(counts.map(c=>[c.promotionCode,c._count._all]));return rows.map(p=>({...p,remaining:p.quantityLimit===0?null:Math.max(0,p.quantityLimit-(used.get(p.code)??0))})).filter(p=>p.remaining===null||p.remaining>0);}
}
@Controller('admin') @UseGuards(StaffGuard) export class ContentAdminController {
 constructor(private db:PrismaService){}
 @Get('banners') @RequireRoles(...roles) banners(){return this.db.banner.findMany({orderBy:{sortOrder:'asc'}});}
 @Put('banners/:id') @RequireRoles(...roles) async banner(@Param('id') id:string,@Body() b:any,@Req() req:any){const title=text(b?.title,200),image=text(b?.image,500),href=text(b?.href??'',500),sortOrder=b?.sortOrder;if(!title.trim()||!/^\/assets\/[a-zA-Z0-9_./-]+$/.test(image)||image.includes('..')||(href&&(!href.startsWith('/')||href.startsWith('//')||href.includes('\\')))||typeof b.active!=='boolean'||!Number.isInteger(sortOrder)||sortOrder<0||sortOrder>100000)throw new BadRequestException('Invalid banner');const data={title,image,href,sortOrder,active:b.active as boolean};return this.db.$transaction(async tx=>{const row=await tx.banner.upsert({where:{id},create:{id,...data},update:data});await tx.auditLog.create({data:{staffId:req.staff.id,action:'BANNER:'+id}});return row;});}
 @Get('customers') @RequireRoles('SUPER_ADMIN','STORE_MANAGER','SALES_STAFF') customers(){return this.db.customer.findMany({select:{id:true,name:true,email:true,phone:true,_count:{select:{orders:true}}},take:100,orderBy:{id:'asc'}});}
 @Get('dashboard') @RequireRoles('SUPER_ADMIN','STORE_MANAGER') async dashboard(@Query('from') fromRaw:string,@Query('to') toRaw:string,@Query('chartFrom') chartFromRaw:string,@Query('chartTo') chartToRaw:string){
  const parseDate=(value:string)=>{const date=new Date(value);if(!value||!Number.isFinite(date.getTime()))throw new BadRequestException('Invalid dashboard date range');return date;};
  const from=parseDate(fromRaw),to=parseDate(toRaw),chartFrom=parseDate(chartFromRaw),chartTo=parseDate(chartToRaw);
  if(from>=to||chartFrom>=chartTo||to.getTime()-from.getTime()>366*86400000||chartTo.getTime()-chartFrom.getTime()>10*86400000)throw new BadRequestException('Invalid dashboard date range');
  const periodWhere={createdAt:{gte:from,lt:to}};
  const [products,customers,orders,completedOrders,revenue,dailyCompletedOrders,completedOrderLines]=await Promise.all([
   this.db.product.count({where:{active:true}}),
   this.db.customer.count(),
   this.db.order.count({where:periodWhere}),
   this.db.order.count({where:{...periodWhere,status:'completed'}}),
   this.db.order.aggregate({where:{...periodWhere,status:'completed'},_sum:{total:true}}),
   this.db.order.findMany({where:{status:'completed',createdAt:{gte:chartFrom,lt:chartTo}},select:{createdAt:true,total:true},orderBy:{createdAt:'asc'}}),
   this.db.orderItem.findMany({where:{order:{...periodWhere,status:'completed'}},select:{quantity:true,unitPrice:true,unitCostAtSale:true}})
  ]);
  const completedOrderCogs=completedOrderLines.reduce((sum,line)=>sum+(line.unitCostAtSale??0)*line.quantity,0);
  const completedOrderCostComplete=completedOrderLines.every(line=>line.unitCostAtSale!==null);
  const completedOrderGrossProfitBeforeVoucher=completedOrderCostComplete?completedOrderLines.reduce((sum,line)=>sum+(line.unitPrice-line.unitCostAtSale!)*line.quantity,0):null;
  return {products,customers,orders,completedOrders,completedOrderRevenue:revenue._sum.total??0,completedOrderCogs,completedOrderCostComplete,completedOrderGrossProfitBeforeVoucher,dailyCompletedOrders};
 }
}
