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
  const completedPeriodWhere={
   status:'completed',
   OR:[
    {completedAt:{gte:from,lt:to}},
    {completedAt:null,createdAt:{gte:from,lt:to}},
   ],
  };
  const completedChartWhere={
   status:'completed',
   OR:[
    {completedAt:{gte:chartFrom,lt:chartTo}},
    {completedAt:null,createdAt:{gte:chartFrom,lt:chartTo}},
   ],
  };
  const [products,customers,orders,completedOrders,revenue,dailyCompletedOrderRows,completedOrderLines]=await Promise.all([
   this.db.product.count({where:{active:true}}),
   this.db.customer.count(),
   this.db.order.count({where:periodWhere}),
   this.db.order.count({where:completedPeriodWhere}),
   this.db.order.aggregate({where:completedPeriodWhere,_sum:{total:true,subtotal:true,merchandiseDiscount:true,shippingFee:true,shippingDiscount:true}}),
   this.db.order.findMany({where:completedChartWhere,select:{createdAt:true,completedAt:true,total:true,subtotal:true,merchandiseDiscount:true}}),
   this.db.orderItem.findMany({where:{order:completedPeriodWhere},select:{quantity:true,unitPrice:true,unitCostAtSale:true}})
  ]);
  const dailyCompletedOrders=dailyCompletedOrderRows
   .map(o=>({
    createdAt:(o.completedAt??o.createdAt).toISOString(),
    total:o.total,
    netMerchandiseRevenue:o.subtotal-o.merchandiseDiscount,
   }))
   .sort((a,b)=>a.createdAt.localeCompare(b.createdAt));
  const completedOrderRevenue=revenue._sum.total??0;
  const completedOrderSubtotal=revenue._sum.subtotal??0;
  const completedOrderMerchandiseDiscount=revenue._sum.merchandiseDiscount??0;
  const completedOrderNetMerchandiseRevenue=completedOrderSubtotal-completedOrderMerchandiseDiscount;
  const completedOrderShippingCollected=(revenue._sum.shippingFee??0)-(revenue._sum.shippingDiscount??0);
  const completedOrderCogs=completedOrderLines.reduce((sum,line)=>sum+(line.unitCostAtSale??0)*line.quantity,0);
  const completedOrderCostComplete=completedOrderLines.every(line=>line.unitCostAtSale!==null);
  const completedOrderGrossProfitBeforeVoucher=completedOrderCostComplete?completedOrderLines.reduce((sum,line)=>sum+(line.unitPrice-line.unitCostAtSale!)*line.quantity,0):null;
  const completedOrderNetProfit=completedOrderCostComplete?completedOrderNetMerchandiseRevenue-completedOrderCogs:null;
  return {
   products,
   customers,
   orders,
   completedOrders,
   completedOrderRevenue,
   completedOrderSubtotal,
   completedOrderMerchandiseDiscount,
   completedOrderNetMerchandiseRevenue,
   completedOrderShippingCollected,
   completedOrderCogs,
   completedOrderCostComplete,
   completedOrderGrossProfitBeforeVoucher,
   completedOrderNetProfit,
   dailyCompletedOrders,
  };
 }
}
