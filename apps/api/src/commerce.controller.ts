import {Controller,Get,Post,Put,Patch,Delete,Body,Param,Req,Headers,UseGuards,BadRequestException,ConflictException,UnauthorizedException,NotFoundException} from '@nestjs/common';
import {PrismaService} from './prisma.service';
import {StaffGuard,RequireRoles} from './auth';
import {digest,randomToken,hashPassword,verifyPassword} from './security';
import {quote,transition} from './commerce-domain';
import {comboOrderLines,comboProduct,comboIsVisible,managedComboId} from './combo-domain';
import {ensureComboReference,findCombo} from './combo-offers';
import type {Prisma} from '@prisma/client';
function selection(b:any){if(b?.productIds===undefined)return {};if(!Array.isArray(b.productIds)||!b.productIds.length||b.productIds.length>100||b.productIds.some((x:unknown)=>typeof x!=='string'||!x||x.length>200))throw new BadRequestException('Invalid product selection');return {productId:{in:[...new Set<string>(b.productIds)]}};}
const sales=['SUPER_ADMIN','STORE_MANAGER','SALES_STAFF'];
const managers=['SUPER_ADMIN','STORE_MANAGER','PRODUCT_MANAGER'];
function str(v:unknown,max=254){if(typeof v!=='string'||!v.trim()||v.length>max)throw new BadRequestException('Invalid text');return v.trim();}
function int(v:unknown,min=0,max=100000000){if(typeof v!=='number'||!Number.isInteger(v)||v<min||v>max)throw new BadRequestException('Invalid number');return v;}
@Controller('customer')
export class CustomerController {
 constructor(private db:PrismaService){}
 @Post('register') async register(@Body() b:any){const email=str(b?.email).toLowerCase(),password=str(b?.password,128);if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||password.length<12)throw new BadRequestException('Invalid email or password');const c=await this.db.customer.create({data:{email,name:str(b.name),passwordHash:hashPassword(password)}});return {id:c.id};}
 @Post('login') async login(@Body() b:any){const c=await this.db.customer.findUnique({where:{email:str(b?.email).toLowerCase()}});if(!c?.passwordHash||!verifyPassword(str(b?.password,128),c.passwordHash))throw new UnauthorizedException();const token=randomToken();await this.db.customerSession.create({data:{hash:digest(token),customerId:c.id,expiresAt:new Date(Date.now()+86400000)}});return {token};}
}
@Controller('commerce')
export class CommerceController {
 constructor(private db:PrismaService){}
 private async customer(h?:string){if(!h?.startsWith('Bearer '))throw new UnauthorizedException();const s=await this.db.customerSession.findUnique({where:{hash:digest(h.slice(7))}});if(!s||s.expiresAt<=new Date())throw new UnauthorizedException();return s.customerId;}
 @Post('logout') async logout(@Headers('authorization') h?:string){await this.customer(h);await this.db.customerSession.deleteMany({where:{hash:digest(h!.slice(7))}});return {ok:true};}
 @Get('profile') async profile(@Headers('authorization') h?:string){return this.db.customer.findUniqueOrThrow({where:{id:await this.customer(h)},select:{id:true,name:true,email:true,phone:true}});}
 @Patch('profile') async updateProfile(@Headers('authorization') h:string,@Body() b:any){const id=await this.customer(h);return this.db.customer.update({where:{id},data:{name:str(b?.name,200),phone:b.phone===null?null:str(b.phone,30)},select:{id:true,name:true,email:true,phone:true}});}
 @Get('addresses') async addresses(@Headers('authorization') h:string){return this.db.customerAddress.findMany({where:{customerId:await this.customer(h)},orderBy:{id:'asc'}});}
 @Post('addresses') async addAddress(@Headers('authorization') h:string,@Body() b:any){return this.db.customerAddress.create({data:{customerId:await this.customer(h),recipient:str(b?.recipient,200),phone:str(b?.phone,30),address:str(b?.address,500)}});}
 @Patch('addresses/:id') async editAddress(@Headers('authorization') h:string,@Param('id') id:string,@Body() b:any){const r=await this.db.customerAddress.updateMany({where:{id,customerId:await this.customer(h)},data:{recipient:str(b?.recipient,200),phone:str(b?.phone,30),address:str(b?.address,500)}});if(!r.count)throw new NotFoundException();return {ok:true};}
 @Delete('addresses/:id') async deleteAddress(@Headers('authorization') h:string,@Param('id') id:string){await this.db.customerAddress.deleteMany({where:{id,customerId:await this.customer(h)}});return {ok:true};}
 @Get('wishlist') async wishlist(@Headers('authorization') h:string){
  const rows=await this.db.wishlistItem.findMany({where:{customerId:await this.customer(h)},include:{product:true}});
  return (await Promise.all(rows.map(async row=>{
   const id=managedComboId(row.productId);
   if(id===null)return row.product.active?row:null;
   const c=await findCombo(this.db,id);
   return c&&comboIsVisible(c)?{...row,product:comboProduct(c)}:null;
  }))).filter(row=>row!==null);
 }
 @Put('wishlist/:id') async favorite(@Headers('authorization') h:string,@Param('id') productId:string){
  const customerId=await this.customer(h);
  if(!await ensureComboReference(this.db,productId)&&!await this.db.product.findFirst({where:{id:productId,active:true,category:{not:'combo'}}}))throw new NotFoundException();
  return this.db.wishlistItem.upsert({where:{customerId_productId:{customerId,productId}},create:{customerId,productId},update:{}});
 }
 @Delete('wishlist/:id') async unfavorite(@Headers('authorization') h:string,@Param('id') productId:string){await this.db.wishlistItem.deleteMany({where:{customerId:await this.customer(h),productId}});return {ok:true};}
 @Post('quote') async preview(@Headers('authorization') h:string,@Body() b:any){
  const customerId=await this.customer(h);
  const plan=await this.planOrder(this.db,customerId,b);
  const promotion=b?.code?await this.db.promotion.findUnique({where:{code:str(b.code).toUpperCase()}}):null;
  if(b?.code&&!promotion)throw new BadRequestException('Unknown voucher');
  try{return quote(plan.subtotal,promotion);}catch{throw new BadRequestException('Invalid voucher');}
 }
 @Get('cart') async cart(@Headers('authorization') h?:string){
  const rows=await this.db.cartItem.findMany({where:{customerId:await this.customer(h)},include:{product:{include:{inventory:true}}}});
  return Promise.all(rows.map(async row=>{
   const id=managedComboId(row.productId);
   if(id===null)return {...row,product:{...row.product,inventory:{quantity:row.product.active?row.product.inventory?.quantity??0:0}}};
   const c=await findCombo(this.db,id);
   return {...row,product:c?comboProduct(c):{...row.product,active:false,inventory:{quantity:0}}};
  }));
 }
 @Put('cart/:id') async set(@Headers('authorization') h:string,@Param('id') productId:string,@Body() b:any){
  const customerId=await this.customer(h),quantity=int(b?.quantity,0,99);
  if(!quantity){await this.db.cartItem.deleteMany({where:{customerId,productId}});return {ok:true};}
  if(!await ensureComboReference(this.db,productId,quantity)&&!await this.db.product.findFirst({where:{id:productId,active:true,category:{not:'combo'}}}))throw new NotFoundException();
  return this.db.cartItem.upsert({where:{customerId_productId:{customerId,productId}},create:{customerId,productId,quantity},update:{quantity}});
 }
 /** Quote and checkout share a single server-authoritative price, selection and stock plan.
  * Legacy comboIds requests are still supported and counted as one set per occurrence. */
 private async planOrder(tx:Prisma.TransactionClient,customerId:string,b:any){
  const cart=await tx.cartItem.findMany({where:{customerId,...selection(b)},include:{product:true},orderBy:{productId:'asc'}});
  if(b?.productIds&&cart.length!==new Set(b.productIds).size)throw new ConflictException('Invalid cart selection');
  const managed=new Map<string,number>();
  const lines:{productId:string;quantity:number;unitPrice:number;sourceComboId?:string}[]=[];
  for(const i of cart){
   const id=managedComboId(i.productId);
   if(id!==null){managed.set(id,(managed.get(id)??0)+i.quantity);continue;}
   if(!i.product.active||i.product.category==='combo')throw new ConflictException('Inactive product');
   lines.push({productId:i.productId,quantity:i.quantity,unitPrice:i.product.price});
  }
  if(b?.comboIds!==undefined){
   if(!Array.isArray(b.comboIds)||b.comboIds.length>100||b.comboIds.some((id:unknown)=>typeof id!=='string'||!id||id.length>200))throw new BadRequestException('Invalid combos');
   for(const id of b.comboIds as string[])managed.set(id,(managed.get(id)??0)+1);
  }
  const snapshots:{comboId:string;name:string;quantity:number;unitPrice:number}[]=[];
  const now=new Date();
  for(const [id,qty] of managed){
   const c=await findCombo(tx,id);
   if(!c)throw new ConflictException('Combo unavailable');
   try{lines.push(...comboOrderLines(c,qty,now).map(line=>({...line,sourceComboId:id})));snapshots.push({comboId:id,name:c.name,quantity:qty,unitPrice:c.comboPrice});}catch{throw new ConflictException('Combo unavailable or insufficient stock');}
  }
  if(!lines.length)throw new ConflictException('Empty cart');
  const subtotal=lines.reduce((n,i)=>n+i.quantity*i.unitPrice,0);
  const deductions=new Map<string,number>();
  for(const i of lines)deductions.set(i.productId,(deductions.get(i.productId)??0)+i.quantity);
  const stocks=await tx.inventory.findMany({where:{productId:{in:[...deductions.keys()]}}});
  const available=new Map(stocks.map(i=>[i.productId,i.quantity]));
  for(const [id,qty] of deductions)if(qty>(available.get(id)??0))throw new ConflictException('Insufficient stock');
  return {cart,managed,lines,subtotal,deductions,snapshots};
 }
 @Get('orders') async orders(@Headers('authorization') h?:string){return this.db.order.findMany({where:{customerId:await this.customer(h)},include:{items:true,combos:true},orderBy:{createdAt:'desc'}});}
 @Post('checkout') async checkout(@Headers('authorization') h:string,@Body() b:any){
  const customerId=await this.customer(h),key=str(b?.key,100),address=str(b?.address,500),phone=str(b?.phone,30),recipient=str(b?.recipient,200);
  if(b?.payment!=='cod')throw new BadRequestException('COD only');
  try{return await this.db.$transaction(async tx=>{
   const existing=await tx.order.findUnique({where:{customerId_checkoutKey:{customerId,checkoutKey:key}},include:{items:true,combos:true}});
   if(existing)return existing;
   const plan=await this.planOrder(tx,customerId,b);
   const promotion=b.code?await tx.promotion.findUnique({where:{code:str(b.code).toUpperCase()}}):null;
   if(b.code&&!promotion)throw new BadRequestException('Unknown voucher');
   let totals;try{totals=quote(plan.subtotal,promotion);}catch{throw new BadRequestException('Invalid voucher or total');}
   const order=await tx.order.create({data:{customerId,checkoutKey:key,address,phone,recipient,payment:'cod',...totals,items:{create:plan.lines},combos:{create:plan.snapshots}},include:{items:true,combos:true}});
   for(const [id,qty] of plan.managed)await tx.combo.update({where:{id},data:{quantitySold:{increment:qty}}});
   for(const [productId,quantity] of plan.deductions){
    const r=await tx.inventory.updateMany({where:{productId,quantity:{gte:quantity}},data:{quantity:{decrement:quantity}}});
    if(r.count!==1)throw new ConflictException('Insufficient stock');
    await tx.stockMovement.create({data:{productId,delta:-quantity,reason:'ORDER:'+order.id,staffId:'SYSTEM'}});
   }
   await tx.cartItem.deleteMany({where:{customerId,productId:{in:plan.cart.map(i=>i.productId)}}});
   return order;
  },{isolationLevel:'Serializable'});}catch(e){
   const code=(e as {code?:string})?.code;
   if(code==='P2002'||code==='P2034'){
    const existing=await this.db.order.findUnique({where:{customerId_checkoutKey:{customerId,checkoutKey:key}},include:{items:true,combos:true}});
    if(existing)return existing;
    if(code==='P2034')throw new ConflictException('Cart changed; retry');
   }
   throw e;
  }
 }
}
@Controller('admin') @UseGuards(StaffGuard)
export class CommerceAdminController {
 constructor(private db:PrismaService){}
 @Get('orders') @RequireRoles(...sales) orders(){return this.db.order.findMany({include:{items:true,combos:true,customer:{select:{name:true,email:true}}},orderBy:{createdAt:'desc'},take:100});}
 @Patch('orders/:id') @RequireRoles(...sales) async status(@Param('id') id:string,@Body() b:any,@Req() req:any){return this.db.$transaction(async tx=>{const o=await tx.order.findUnique({where:{id},include:{items:true,combos:true}});if(!o)throw new NotFoundException();const status=str(b?.status);if(!transition(o.status,status))throw new ConflictException('Invalid transition');const r=await tx.order.updateMany({where:{id,status:o.status},data:{status}});if(r.count!==1)throw new ConflictException();if(status==='cancelled')for(const combo of o.combos){const restored=await tx.combo.updateMany({where:{id:combo.comboId,quantitySold:{gte:combo.quantity}},data:{quantitySold:{decrement:combo.quantity}}});if(restored.count!==1)throw new ConflictException('Cannot restore combo quota');}if(status==='cancelled')for(const i of o.items){const restored=await tx.inventory.updateMany({where:{productId:i.productId,quantity:{lte:2147483647-i.quantity}},data:{quantity:{increment:i.quantity}}});if(restored.count!==1)throw new ConflictException('Cannot restore stock');await tx.stockMovement.create({data:{productId:i.productId,delta:i.quantity,reason:'CANCEL:'+id,staffId:req.staff.id}});}await tx.auditLog.create({data:{staffId:req.staff.id,action:'ORDER:'+id+':'+status}});return {ok:true};},{isolationLevel:'Serializable'});}
 @Get('promotions') @RequireRoles(...managers) promotions(){return this.db.promotion.findMany();}
 @Put('promotions/:code') @RequireRoles(...managers) async promotion(@Param('code') raw:string,@Body() b:any,@Req() req:any){const code=str(raw,50).toUpperCase(),kind=str(b?.kind),value=int(b?.value,1,kind==='percent'?100:100000000),minimum=int(b?.minimum);if(!['fixed','percent','shipping'].includes(kind)||typeof b.active!=='boolean')throw new BadRequestException();const startsAt=b.startsAt?new Date(str(b.startsAt)):null,endsAt=b.endsAt?new Date(str(b.endsAt)):null;if((startsAt&&!Number.isFinite(+startsAt))||(endsAt&&!Number.isFinite(+endsAt))||(startsAt&&endsAt&&startsAt>=endsAt))throw new BadRequestException('Invalid dates');const data={kind,value,minimum,active:b.active as boolean,startsAt,endsAt};return this.db.$transaction(async tx=>{const p=await tx.promotion.upsert({where:{code},create:{code,...data},update:data});await tx.auditLog.create({data:{staffId:req.staff.id,action:'PROMOTION:'+code}});return p;});}
}
