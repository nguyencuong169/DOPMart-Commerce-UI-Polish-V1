import {Controller,Get,Put,Body,Param,Req,UseGuards,BadRequestException} from '@nestjs/common';
import {PrismaService} from './prisma.service';
import {StaffGuard,RequireRoles} from './auth';
const roles=['SUPER_ADMIN','STORE_MANAGER','PRODUCT_MANAGER'];
function text(v:unknown,max:number){if(typeof v!=='string'||v.length>max)throw new BadRequestException('Invalid text');return v;}
@Controller() export class ContentController {
 constructor(private db:PrismaService){}
 @Get('homepage') async home(){return {banners:await this.db.banner.findMany({where:{active:true},orderBy:{sortOrder:'asc'}})};}
 @Get('promotions') promotions(){const now=new Date();return this.db.promotion.findMany({where:{active:true,AND:[{OR:[{startsAt:null},{startsAt:{lte:now}}]},{OR:[{endsAt:null},{endsAt:{gt:now}}]}]}});}
}
@Controller('admin') @UseGuards(StaffGuard) export class ContentAdminController {
 constructor(private db:PrismaService){}
 @Get('banners') @RequireRoles(...roles) banners(){return this.db.banner.findMany({orderBy:{sortOrder:'asc'}});}
 @Put('banners/:id') @RequireRoles(...roles) async banner(@Param('id') id:string,@Body() b:any,@Req() req:any){const title=text(b?.title,200),image=text(b?.image,500),href=text(b?.href??'',500),sortOrder=b?.sortOrder;if(!title.trim()||!/^\/assets\/[a-zA-Z0-9_./-]+$/.test(image)||image.includes('..')||(href&&(!href.startsWith('/')||href.startsWith('//')||href.includes('\\')))||typeof b.active!=='boolean'||!Number.isInteger(sortOrder)||sortOrder<0||sortOrder>100000)throw new BadRequestException('Invalid banner');const data={title,image,href,sortOrder,active:b.active as boolean};return this.db.$transaction(async tx=>{const row=await tx.banner.upsert({where:{id},create:{id,...data},update:data});await tx.auditLog.create({data:{staffId:req.staff.id,action:'BANNER:'+id}});return row;});}
 @Get('customers') @RequireRoles('SUPER_ADMIN','STORE_MANAGER','SALES_STAFF') customers(){return this.db.customer.findMany({select:{id:true,name:true,email:true,phone:true,_count:{select:{orders:true}}},take:100,orderBy:{id:'asc'}});}
 @Get('dashboard') @RequireRoles('SUPER_ADMIN','STORE_MANAGER') async dashboard(){const [products,customers,orders,revenue]=await Promise.all([this.db.product.count({where:{active:true}}),this.db.customer.count(),this.db.order.count(),this.db.order.aggregate({where:{status:'completed'},_sum:{total:true}})]);return {products,customers,orders,completedOrderRevenue:revenue._sum.total??0};}
}
