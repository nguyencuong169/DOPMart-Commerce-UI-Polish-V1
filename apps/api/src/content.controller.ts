import {Controller,Get,UseGuards,BadRequestException,Query} from '@nestjs/common';
import {PrismaService} from './prisma.service';
import {StaffGuard,RequireRoles} from './auth';
@Controller() export class ContentController {
 constructor(private db:PrismaService){}
 @Get('promotions') promotions(){const now=new Date();return this.db.promotion.findMany({where:{active:true,AND:[{OR:[{startsAt:null},{startsAt:{lte:now}}]},{OR:[{endsAt:null},{endsAt:{gt:now}}]}]}});}
}
@Controller('admin') @UseGuards(StaffGuard) export class ContentAdminController {
 constructor(private db:PrismaService){}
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
