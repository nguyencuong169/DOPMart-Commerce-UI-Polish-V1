import {
  BadRequestException, Body, ConflictException, Controller, Get, Headers, HttpException,
  HttpStatus, NotFoundException, Param, Patch, Post, Query, Req, UnauthorizedException, UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Prisma } from '@prisma/client';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { RequireRoles, StaffGuard } from './auth';
import { PrismaService } from './prisma.service';
import { RateLimiter } from './rate-limit';
import { publishCustomerInbox } from './notification-events';
import { digest } from './security';

const planSelect = { id:true, name:true, faceValue:true, price:true, active:true } satisfies Prisma.PrepaidPlanSelect;
const purchaseInclude = {
  card: { select:{ id:true, ownerCustomerId:true, revision:true, linkIssuedAt:true, suspended:true, reversed:true } },
} satisfies Prisma.PrepaidPurchaseInclude;
const cardInclude = {
  purchase: { select:{ name:true,buyerCustomerId:true } },
} satisfies Prisma.PrepaidCardInclude;

type Purchase = Prisma.PrepaidPurchaseGetPayload<{ include:typeof purchaseInclude }>;
type Card = Prisma.PrepaidCardGetPayload<{ include:typeof cardInclude }>;
type AuditActor = { staff:{ id:string } };

const invalid = (message: string) => new BadRequestException(message);
const unavailableGift = () => new NotFoundException('Không tìm thấy thẻ tặng còn nhận được.');
const paymentRefTaken = () => new ConflictException('Mã đối soát này đã được dùng cho một yêu cầu mua thẻ.');
const settlementChanged = () => new ConflictException('Yêu cầu đã được xác nhận bằng mã đối soát khác.');
function dbCode(error:unknown) { return (error as { code?:string } | null)?.code; }

function record(body:unknown, fields:readonly string[]):Record<string,unknown> {
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some(key=>!fields.includes(key))) {
    throw invalid('Thông tin gửi lên không hợp lệ.');
  }
  return body as Record<string,unknown>;
}
function identifier(value:unknown, label:string):string {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]{1,100}$/.test(value)) throw invalid(label+' không hợp lệ.');
  return value;
}
function paymentReferenceFrom(value:unknown):string {
  if (typeof value !== 'string' || value.length > 100) throw invalid('Nhập mã giao dịch hoặc mã phiếu thu.');
  const reference = value.trim().toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9/._-]{2,79}$/.test(reference)) throw invalid('Mã đối soát phải có từ 3 đến 80 ký tự.');
  return reference;
}
function money(value:unknown, label:string):number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0 || value > 10_000_000)
    throw invalid(label+' phải là số nguyên từ 1 đến 10.000.000đ.');
  return value;
}

async function requireCustomer(db:PrismaService, header?:string):Promise<string> {
  if (!header?.startsWith('Bearer ') || header.length <= 7 || header.length > 1024)
    throw new UnauthorizedException();
  const session = await db.customerSession.findUnique({
    where:{ hash:digest(header.slice(7)) },
    select:{ customerId:true, expiresAt:true },
  });
  if (!session || session.expiresAt <= new Date()) throw new UnauthorizedException();
  return session.customerId;
}

/** A claim credential can be recovered by the authenticated buyer without storing usable codes in the database.
 *  PREPAID_CLAIM_SECRET is separately rotatable. On rotation, re-copy any outstanding link from the buyer's wallet.
 *  Do not send codes to staff, log them, or accept them in a URL query at the API.
 */
function claimSignature(id:string):string {
  const secret = process.env.PREPAID_CLAIM_SECRET || process.env.JWT_SECRET;
  if (!secret || secret.length < 32) throw new Error('Configure PREPAID_CLAIM_SECRET or JWT_SECRET (at least 32 characters).');
  return createHmac('sha256', secret).update('dopmart:prepaid-gift:v1:'+id).digest('base64url');
}
async function parseClaim(db:PrismaService,body:unknown,renew=false) {
  const { code } = record(body,['code']);
  const match = typeof code === 'string' && code.length <= 160 ? /^([A-Za-z0-9_-]{1,100})\.([A-Za-z0-9_-]{43})$/.exec(code.trim()) : null;
  if (!match) throw unavailableGift();
  const card=await db.prepaidCard.findUnique({where:{purchaseId:match[1]},select:{revision:true,linkIssuedAt:true}});
  if (!card || (!renew && card.linkIssuedAt && card.linkIssuedAt.getTime()+linkLifetime<=Date.now()) || !timingSafeEqual(Buffer.from(match[2]), Buffer.from(claimSignature(signatureId(match[1],card.revision))))) throw unavailableGift();
  return {purchaseId:match[1],revision:card.revision};
}

async function notifyCard(tx:Prisma.TransactionClient,customerId:string,title:string,id:string){
  await tx.customerNotification.create({data:{customerId,kind:'prepaid',title,
    body:'Yêu cầu …'+id.slice(-8)+'. Mở Thẻ trả trước để kiểm tra.',href:'/prepaid'}});
  await publishCustomerInbox(tx,[customerId]);
}
const linkDays=Number(process.env.PREPAID_LINK_DAYS??30);
if(!Number.isInteger(linkDays)||linkDays<1||linkDays>3650)throw new Error('Invalid PREPAID_LINK_DAYS');
const linkLifetime=linkDays*86400000;
function signatureId(id:string,revision:number) {
  return revision ? id+':'+revision : id;
}
function expirePending(db:PrismaService){
  return db.prepaidPurchase.updateMany({where:{status:'PENDING',expiresAt:{lte:new Date()}},data:{status:'EXPIRED'}});
}
function purchaseDto(p:Purchase, showUnclaimedGift=false) {
  return {
    id:p.id, planId:p.planId, name:p.name, faceValue:p.faceValue, price:p.price, mode:p.mode,
    expiresAt:p.expiresAt, designated:!!p.recipientId, status:p.card?.reversed?"REVERSED":p.card?.suspended?"SUSPENDED":p.status, createdAt:p.createdAt, confirmedAt:p.confirmedAt, claimed:!!p.card?.ownerCustomerId,
    ...(showUnclaimedGift && p.mode==='gift' && p.status==='CONFIRMED' && p.card && !p.card.suspended && !p.card.reversed && !p.card.ownerCustomerId
      ? {linkExpiresAt:p.card.linkIssuedAt?new Date(p.card.linkIssuedAt.getTime()+linkLifetime):null,claimCode:p.id+'.'+claimSignature(signatureId(p.id,p.card.revision))} : {}),
  };
}
function cardDto(c:Card) {
  return {
    id:c.id, purchaseId:c.purchaseId, name:c.purchase.name, faceValue:c.faceValue, balance:c.balance,
    revision:c.revision, status:c.reversed?"REVERSED":c.suspended?"SUSPENDED":!c.ownerCustomerId?'UNCLAIMED':c.balance>0?'ACTIVE':'USED',
    createdAt:c.createdAt, claimedAt:c.claimedAt,
  };
}
function limit(limiter:RateLimiter,key:string) {
  if (!limiter.take(key)) throw new HttpException('Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút.',HttpStatus.TOO_MANY_REQUESTS);
}
const newest = [{createdAt:'desc'},{id:'desc'}] as const;

function pageFrom(raw?:string) {
  const page=raw===undefined ? 1 : Number(raw);
  if (raw!==undefined && (typeof raw!=='string'||!/^\d+$/.test(raw)||!Number.isSafeInteger(page)||page<1||page>100000))
    throw invalid('Trang không hợp lệ.');
  const pageSize=100;
  return {page,pageSize,skip:(page-1)*pageSize};
}

@ApiTags('Thẻ trả trước')
@Controller('commerce/prepaid')
export class PrepaidCardController {
  private readonly claimLimit = new RateLimiter(28,60000);
  private readonly purchaseLimit = new RateLimiter(20,60000);
  constructor(private readonly db:PrismaService){}

  @Get('plans')
  plans(){
    return this.db.prepaidPlan.findMany({ where:{active:true},select:planSelect,orderBy:[{faceValue:'asc'},{id:'asc'}] });
  }

  @Get() @ApiBearerAuth()
  async wallet(@Headers('authorization') h?:string){
    const customerId = await requireCustomer(this.db,h);
    await expirePending(this.db);
    const [cards, purchases, entries] = await this.db.$transaction([
      this.db.prepaidCard.findMany({ where:{ownerCustomerId:customerId},include:cardInclude,orderBy:[...newest] }),
      this.db.prepaidPurchase.findMany({ where:{buyerCustomerId:customerId},include:purchaseInclude,orderBy:[...newest] }),
      this.db.prepaidEntry.findMany({where:{card:{ownerCustomerId:customerId}},orderBy:[...newest],take:100}),
    ],{isolationLevel:'RepeatableRead'});
    return {cards:cards.map(cardDto),purchases:purchases.map(p=>purchaseDto(p,true)),entries};
  }

  @Get('cards/:id') @ApiBearerAuth()
  async history(@Headers('authorization') h:string|undefined,@Param('id') rawId:string,@Query('page') rawPage?:string) {
    const id=identifier(rawId,'Mã thẻ'), ownerCustomerId=await requireCustomer(this.db,h);
    const {page,pageSize,skip}=pageFrom(rawPage);
    return this.db.$transaction(async tx=>{
      const card=await tx.prepaidCard.findFirst({where:{id,ownerCustomerId},include:cardInclude});
      if (!card) throw new NotFoundException('Không tìm thấy thẻ.');
      const [entries,entryCount]=await Promise.all([
        tx.prepaidEntry.findMany({where:{cardId:id},orderBy:[...newest],skip,take:pageSize}),
        tx.prepaidEntry.count({where:{cardId:id}}),
      ]);
      return {card:cardDto(card),entries,pagination:{page,pageSize,entryCount}};
    },{isolationLevel:'RepeatableRead'});
  }

  @Post('purchases') @ApiBearerAuth()
  async buy(@Headers('authorization') h:string|undefined,@Body() body:unknown){
    const customerId = await requireCustomer(this.db,h);
    const data = record(body,['planId','mode','key','recipientEmail']);
    const planId = identifier(data.planId,'Mã gói'), key = identifier(data.key,'Mã yêu cầu');
    if (data.mode !== 'self' && data.mode !== 'gift') throw invalid('Chọn mua cho mình hoặc gửi tặng.');
    const mode = data.mode;
    if (data.recipientEmail!==undefined && typeof data.recipientEmail!=='string') throw invalid('Email không hợp lệ.');
    const email=String(data.recipientEmail??'').trim().toLowerCase();
    if(email && (mode!=='gift'||email.length>254))throw invalid('Kiểm tra người nhận.');
    const recipientId=email?(await this.db.customer.findUnique({where:{email},select:{id:true}}))?.id:null;
    if(email && (!recipientId||recipientId===customerId))throw invalid('Chọn tài khoản nhận khác đã đăng ký.');
    await expirePending(this.db);
    const where = {buyerCustomerId_key:{buyerCustomerId:customerId,key}};
    const returnPrior = (p:Purchase) => {
      if (p.planId!==planId || p.mode!==mode || p.recipientId!==recipientId) throw new ConflictException('Mã yêu cầu đã được dùng cho một lựa chọn khác.');
      return purchaseDto(p,true);
    };
    const existing = await this.db.prepaidPurchase.findUnique({where,include:purchaseInclude});
    if (existing) return returnPrior(existing);
    limit(this.purchaseLimit,customerId);
    try {
      const purchase = await this.db.$transaction(async tx=>{
        // In serializable isolation a plan disabled concurrently cannot be sold at stale terms.
        const plan = await tx.prepaidPlan.findUnique({where:{id:planId}});
        if (!plan?.active) throw new NotFoundException('Gói thẻ này không còn được bán.');
        return tx.prepaidPurchase.create({data:{
          buyerCustomerId:customerId,planId,key,mode,recipientId,expiresAt:new Date(Date.now()+86400000),name:plan.name,price:plan.price,faceValue:plan.faceValue,
        },include:purchaseInclude});
      },{isolationLevel:'Serializable'});
      return purchaseDto(purchase,true);
    } catch (error) {
      if (dbCode(error)==='P2002' || dbCode(error)==='P2034') {
        const prior = await this.db.prepaidPurchase.findUnique({where,include:purchaseInclude});
        if (prior) return returnPrior(prior);
        throw new ConflictException('Gói thẻ vừa thay đổi. Vui lòng tải lại và thử lại.');
      }
      throw error;
    }
  }

  @Post('purchases/:id/:operation')
  async manage(@Headers('authorization') h:string|undefined,@Param('id') id:string,@Param('operation') op:string,@Body() body:unknown){
    const buyerCustomerId=await requireCustomer(this.db,h);
    identifier(id,'Mã yêu cầu');
    await expirePending(this.db);
    if(op==='cancel'){
      const changed=await this.db.prepaidPurchase.updateMany({where:{id,buyerCustomerId,status:'PENDING'},data:{status:'CANCELLED'}});
      if(!changed.count)throw settlementChanged();
    }else if(op==='rotate'){
      const {code}=record(body,['code']);
      const key=await parseClaim(this.db,{code},true);
      if(key.purchaseId!==id)throw unavailableGift();
      const changed=await this.db.prepaidCard.updateMany({where:{...key,suspended:false,reversed:false,ownerCustomerId:null,
        purchase:{buyerCustomerId,mode:'gift',status:'CONFIRMED'}},data:{revision:{increment:1},linkIssuedAt:new Date()}});
      if(!changed.count)throw unavailableGift();
    }else throw invalid('Thao tác không hợp lệ.');
    return {ok:true};
  }

  @Post('claim-preview')
  async claimPreview(@Body() body:unknown,@Req() req:{socket?:{remoteAddress?:string}}){
    limit(this.claimLimit,'preview:'+(req.socket?.remoteAddress??'unknown'));
    const {purchaseId,revision} = await parseClaim(this.db,body);
    const card = await this.db.prepaidCard.findFirst({
      where:{purchaseId,revision,suspended:false,reversed:false,ownerCustomerId:null,purchase:{status:'CONFIRMED',mode:'gift'}},
      select:{faceValue:true},
    });
    if (!card) throw unavailableGift();
    return card;
  }

  @Post('claim') @ApiBearerAuth()
  async claim(@Headers('authorization') h:string|undefined,@Body() body:unknown){
    const customerId = await requireCustomer(this.db,h);
    limit(this.claimLimit,'claim:'+customerId);
    const {purchaseId,revision} = await parseClaim(this.db,body);
    return this.db.$transaction(async tx=>{
      // Compare-and-set in the UPDATE itself. A second claimant can never overwrite the first.
      const change=await tx.prepaidCard.updateMany({
        where:{purchaseId,revision,suspended:false,reversed:false,ownerCustomerId:null,purchase:{mode:'gift',status:'CONFIRMED',buyerCustomerId:{not:customerId},OR:[{recipientId:null},{recipientId:customerId}]}},
        data:{ownerCustomerId:customerId,claimedAt:new Date()},
      });
      const claimed = await tx.prepaidCard.findFirst({
        where:{purchaseId,revision,suspended:false,reversed:false,ownerCustomerId:customerId,purchase:{mode:'gift',status:'CONFIRMED',buyerCustomerId:{not:customerId},OR:[{recipientId:null},{recipientId:customerId}]}},
        include:cardInclude,
      });
      if (!claimed) throw unavailableGift();
      // A previously completed claim by this same account is safe to retry.
      if(change.count)await notifyCard(tx,claimed.purchase.buyerCustomerId,'Quà tặng đã được nhận',purchaseId);
      return cardDto(claimed);
    });
  }
}

@ApiTags('Admin thẻ trả trước')
@ApiBearerAuth()
@Controller('admin/prepaid')
@UseGuards(StaffGuard)
@RequireRoles('SUPER_ADMIN','STORE_MANAGER')
export class PrepaidCardAdminController {
  constructor(private readonly db:PrismaService){}

  @Get()
  async overview(@Query('page') rawPage?:string,@Query('q') q?:string,@Query('status') filter?:string) {
    await expirePending(this.db);
    if(q!==undefined && (typeof q!=='string'||q.length>254))throw invalid('Từ khóa không hợp lệ.');
    if(filter!==undefined && !['all','pending','confirmed','expired','cancelled'].includes(filter))throw invalid('Bộ lọc không hợp lệ.');
    const term={contains:q?.trim()||'',mode:'insensitive' as const};
    const purchasesWhere:Prisma.PrepaidPurchaseWhereInput={
      status:filter && filter!=='all'?filter.toUpperCase():undefined,
      OR:[{id:term},{name:term},{buyerCustomerId:term},{buyer:{name:term}},{paymentReference:term}]};
    const cardsWhere:Prisma.PrepaidCardWhereInput={OR:[{id:term},{purchaseId:term},{ownerCustomerId:term},{purchase:{name:term}}]};
    const {page,pageSize,skip}=pageFrom(rawPage);
    const [plans,purchases,cards,entries,sales,balances,purchaseCount,cardCount,entryCount,ledger] = await this.db.$transaction([
      this.db.prepaidPlan.findMany({select:planSelect,orderBy:[{active:'desc'},{faceValue:'asc'},{id:'asc'}]}),
      this.db.prepaidPurchase.findMany({where:purchasesWhere,include:{...purchaseInclude,buyer:{select:{name:true}}},orderBy:[{status:'desc'},...newest],skip,take:pageSize}),
      this.db.prepaidCard.findMany({where:cardsWhere,include:cardInclude,orderBy:[...newest],skip,take:pageSize}),
      this.db.prepaidEntry.findMany({orderBy:[...newest],skip,take:pageSize}),
      this.db.prepaidPurchase.aggregate({where:{status:'CONFIRMED',card:{reversed:false}},_sum:{price:true,faceValue:true}}),
      this.db.prepaidCard.aggregate({_sum:{balance:true}}),
      this.db.prepaidPurchase.count({where:purchasesWhere}),this.db.prepaidCard.count({where:cardsWhere}),this.db.prepaidEntry.count(),this.db.prepaidEntry.aggregate({_sum:{amount:true}}),
    ],{isolationLevel:'RepeatableRead'});
    return {
      plans,
      purchases:purchases.map(p=>({...purchaseDto(p),buyerCustomerId:p.buyerCustomerId,buyerName:p.buyer.name,paymentReference:p.paymentReference})),
      cards:cards.map(c=>({...cardDto(c),ownerCustomerId:c.ownerCustomerId})),
      entries,
      variance:(ledger._sum.amount??0)-(balances._sum.balance??0),summary:{cashCollected:sales._sum.price??0,faceValueIssued:sales._sum.faceValue??0,unspent:balances._sum.balance??0},
      pagination:{page,pageSize,purchaseCount,cardCount,entryCount},
    };
  }

  @Get('purchases/:id')
  async purchaseDetail(@Param('id') rawId:string) {
    const id=identifier(rawId,'Mã yêu cầu');
    const p=await this.db.prepaidPurchase.findUnique({
      where:{id},include:{...purchaseInclude,buyer:{select:{name:true}}},
    });
    if (!p) throw new NotFoundException('Không tìm thấy yêu cầu mua thẻ.');
    return {...purchaseDto(p),buyerCustomerId:p.buyerCustomerId,buyerName:p.buyer.name,paymentReference:p.paymentReference};
  }

  @Get('cards/:id')
  async cardDetail(@Param('id') rawId:string,@Query('page') rawPage?:string) {
    const id=identifier(rawId,'Mã thẻ'),{page,pageSize,skip}=pageFrom(rawPage);
    return this.db.$transaction(async tx=>{
      const card=await tx.prepaidCard.findUnique({where:{id},include:cardInclude});
      if (!card) throw new NotFoundException('Không tìm thấy thẻ.');
      const [entries,entryCount]=await Promise.all([
        tx.prepaidEntry.findMany({where:{cardId:id},orderBy:[...newest],skip,take:pageSize}),
        tx.prepaidEntry.count({where:{cardId:id}}),
      ]);
      return {card:{...cardDto(card),ownerCustomerId:card.ownerCustomerId},entries,pagination:{page,pageSize,entryCount}};
    },{isolationLevel:'RepeatableRead'});
  }

  @Post('cards/:id/control')
  @RequireRoles('SUPER_ADMIN')
  control(@Req() req:AuditActor,@Param('id') id:string,@Body() body:unknown){
    const {operation,reason,revision}=record(body,['operation','reason','revision']);
    if(typeof reason!=='string'||reason.trim().length<5||reason.length>250||typeof revision!=='number'||!Number.isSafeInteger(revision)
      ||(operation!=='freeze'&&operation!=='resume'&&operation!=='reverse')) throw invalid('Kiểm tra thao tác và lý do.');
    return this.db.$transaction(async tx=>{
      const c=await tx.prepaidCard.findUnique({where:{id}});
      if(!c||c.reversed||c.revision!==revision||c.suspended!==(operation!=='freeze'))throw settlementChanged();
      const reverse=operation==='reverse';
      if(reverse && (c.balance!==c.faceValue || await tx.prepaidEntry.count({where:{cardId:id,kind:'DEBIT'}})))
        throw invalid('Chỉ đảo phát hành thẻ chưa từng sử dụng.');
      const result=await tx.prepaidCard.updateMany({where:{id,revision,balance:c.balance,ownerCustomerId:c.ownerCustomerId},
        data:{revision:{increment:1},linkIssuedAt:new Date(),suspended:operation==='freeze',reversed:reverse,...(reverse?{balance:0}:{})}});
      if(!result.count)throw settlementChanged();
      const purchase=await tx.prepaidPurchase.findUniqueOrThrow({where:{id:c.purchaseId}});
      for(const customer of new Set([purchase.buyerCustomerId,c.ownerCustomerId])){
        if(customer)await notifyCard(tx,customer,reverse?'Đã đảo phát hành thẻ':operation==='freeze'?'Thẻ đã tạm khóa':'Thẻ đã mở khóa',c.purchaseId);
      }
      if(reverse)await tx.prepaidEntry.create({data:{cardId:id,kind:'REVERSAL',amount:-c.faceValue}});
      await tx.auditLog.create({data:{staffId:req.staff.id,action:'PREPAID_'+operation.toUpperCase()+':'+id+':'+reason.trim()}});
      return {ok:true};
    });
  }

  @Post('plans')
  createPlan(@Req() req:AuditActor,@Body() body:unknown) {
    const fields=record(body,['name','faceValue','price']);
    const name=typeof fields.name==='string' ? fields.name.trim() : '';
    if (!name || name.length>120 || /[\u0000-\u001f\u007f]/.test(name)) throw invalid('Tên gói thẻ không hợp lệ.');
    const faceValue=money(fields.faceValue,'Mệnh giá'), price=money(fields.price,'Giá bán');
    if (price>faceValue) throw invalid('Giá bán không được lớn hơn mệnh giá.');
    return this.db.$transaction(async tx=>{
      const plan=await tx.prepaidPlan.create({data:{name,faceValue,price},select:planSelect});
      await tx.auditLog.create({data:{staffId:req.staff.id,action:'PREPAID_PLAN_CREATE:'+plan.id}});
      return plan;
    });
  }

  @Patch('plans/:id')
  setActive(@Req() req:AuditActor,@Param('id') rawId:string,@Body() body:unknown){
    const id=identifier(rawId,'Mã gói'), {active}=record(body,['active']);
    if (typeof active!=='boolean') throw invalid('Trạng thái gói thẻ không hợp lệ.');
    return this.db.$transaction(async tx=>{
      const changed=await tx.prepaidPlan.updateMany({where:{id,active:!active},data:{active}});
      const plan=await tx.prepaidPlan.findUnique({where:{id},select:planSelect});
      if (!plan) throw new NotFoundException('Không tìm thấy gói thẻ.');
      if (changed.count) await tx.auditLog.create({data:{staffId:req.staff.id,action:'PREPAID_PLAN_ACTIVE:'+id+':'+String(active)}});
      return plan;
    });
  }

  @Post('purchases/:id/confirm')
  async confirm(@Req() req:AuditActor,@Param('id') rawId:string,@Body() body:unknown){
    const id=identifier(rawId,'Mã yêu cầu'), paymentReference=paymentReferenceFrom(record(body,['paymentReference']).paymentReference);
    try {
      return await this.db.$transaction(async tx=>{
        const confirmedAt=new Date();
        const changed=await tx.prepaidPurchase.updateMany({
          where:{id,status:'PENDING',OR:[{expiresAt:null},{expiresAt:{gt:confirmedAt}}]},
          data:{status:'CONFIRMED',paymentReference,confirmedAt,confirmedByStaffId:req.staff.id},
        });
        const purchase=await tx.prepaidPurchase.findUnique({where:{id},include:purchaseInclude});
        if (!purchase) throw new NotFoundException('Không tìm thấy yêu cầu mua thẻ.');
        if (!changed.count) {
          if (purchase.paymentReference!==paymentReference || !purchase.card) throw settlementChanged();
          return {...purchaseDto(purchase),paymentReference};
        }
        const isSelf=purchase.mode==='self';
        const card=await tx.prepaidCard.create({data:{
          purchaseId:id,linkIssuedAt:isSelf?null:confirmedAt,faceValue:purchase.faceValue,balance:purchase.faceValue,
          ownerCustomerId:isSelf?purchase.buyerCustomerId:null,claimedAt:isSelf?confirmedAt:null,
          entries:{create:{kind:'ISSUE',amount:purchase.faceValue}},
        },select:purchaseInclude.card.select});
        await tx.auditLog.create({data:{staffId:req.staff.id,action:'PREPAID_CONFIRM_PAYMENT:'+id}});
        await notifyCard(tx,purchase.buyerCustomerId,isSelf?'Thẻ đã được kích hoạt':'Đã phát hành thẻ tặng',id);
        return {...purchaseDto({...purchase,card}),paymentReference};
      });
    } catch (error) {
      if (dbCode(error)==='P2002') throw paymentRefTaken();
      throw error;
    }
  }
}
