import {
  BadRequestException, Body, ConflictException, Controller, Get, Headers, HttpException,
  HttpStatus, NotFoundException, Param, Patch, Post, Query, Req, UnauthorizedException, UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Prisma, type PrepaidEntry } from '@prisma/client';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { RequireRoles, StaffGuard } from './auth';
import { PrismaService } from './prisma.service';
import { RateLimiter, clientIp } from './rate-limit';
import { publishCustomerInbox, publishDashboardChanges, publishStaffInbox, publishCustomerCommerce } from './notification-events';
import { moneyText, prepaidHref, prepaidManagerRoles, prepaidRequestKind } from './notifications';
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

async function notifyCard(tx: Prisma.TransactionClient, customerId: string, title: string, body: string,
  target: 'purchase' | 'card', id: string) {
  await tx.customerNotification.create({data:{customerId,kind:'prepaid',title,body,href:prepaidHref(target,id)}});
  await publishCustomerInbox(tx,[customerId]);
  // Notify the account's active commerce views in the same transaction.
  // Inbox content is not a source of truth for spendable credit.
  await publishCustomerCommerce(tx,customerId,'prepaid');
}

async function notifyPurchaseRequested(tx: Prisma.TransactionClient, purchase: Purchase) {
  const amount = moneyText(purchase.faceValue), price = moneyText(purchase.price);
  const mode = purchase.mode === 'gift' ? 'thẻ tặng' : 'thẻ trả trước';
  await notifyCard(tx,purchase.buyerCustomerId,'Đã tạo yêu cầu mua thẻ',
    'Mệnh giá '+amount+'. Cần thanh toán '+price+' tại DOP Mart. Thẻ chỉ được cấp sau khi xác nhận tiền.',
    'purchase',purchase.id);
  await tx.staffNotification.create({data:{
    kind:prepaidRequestKind,title:'Có yêu cầu mua thẻ mới',
    body:'Yêu cầu mua '+mode+' '+amount+'. Cần đối soát '+price+' trước khi phát hành.',
    href:prepaidHref('purchase',purchase.id),
  }});
  await publishPrepaidManagerInbox(tx);
  await publishDashboardChanges(tx,'prepaid');
}

async function publishPrepaidManagerInbox(tx: Prisma.TransactionClient) {
  // Scoped inbox refresh: sales staff and other roles must not receive the prepaid task.
  const managers=await tx.staff.findMany({where:{active:true,role:{in:[...prepaidManagerRoles]}},select:{id:true}});
  for(const manager of managers)await publishStaffInbox(tx,manager.id);
}

async function reconcileStaffRequest(tx: Prisma.TransactionClient,
  purchase: {id:string;faceValue:number;price:number}, state: 'CONFIRMED' | 'CANCELLED' | 'EXPIRED') {
  const face=moneyText(purchase.faceValue), price=moneyText(purchase.price);
  const copy=state==='CONFIRMED'
    ? {title:'Yêu cầu mua thẻ đã đối soát',body:'Đã thu '+price+' và phát hành thẻ '+face+'. Không cần đối soát lại.'}
    : state==='CANCELLED'
      ? {title:'Yêu cầu mua thẻ đã hủy',body:'Yêu cầu thẻ '+face+' đã hủy. Không cần thu '+price+'.'}
      : {title:'Yêu cầu mua thẻ đã hết hạn',body:'Yêu cầu thẻ '+face+' đã hết hạn. Không thu '+price+' và không phát hành thẻ.'};
  // Update the original task instead of creating duplicate or resetting read receipts.
  // Older purchases can predate notifications; their status remains available in the list.
  const result=await tx.staffNotification.updateMany({
    where:{kind:prepaidRequestKind,href:prepaidHref('purchase',purchase.id)},data:copy,
  });
  return result.count > 0;
}

type LedgerScope = { ownerCustomerId: string } | { cardId: string } | { all: true };
function ledgerRows(tx: Prisma.TransactionClient, scope: LedgerScope, skip: number, take: number) {
  // Compute the entire authorized ledger before pagination. Every historical
  // entry shows its own balance, not a running total of just the visible page.
  const where='ownerCustomerId' in scope
    ? Prisma.sql`WHERE EXISTS (SELECT 1 FROM "PrepaidCard" c WHERE c.id=e."cardId" AND c."ownerCustomerId"=${scope.ownerCustomerId})`
    : 'cardId' in scope ? Prisma.sql`WHERE e."cardId"=${scope.cardId}` : Prisma.empty;
  return tx.$queryRaw<Array<PrepaidEntry & {balanceAfter:number}>>`
    SELECT * FROM (
      SELECT e.id,e."cardId",e."orderId",e.kind,e.amount,e."createdAt",
        (SUM(e.amount) OVER (PARTITION BY e."cardId" ORDER BY e."createdAt",e.id
          ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW))::int AS "balanceAfter"
      FROM "PrepaidEntry" e
      ${where}
    ) ledger ORDER BY "createdAt" DESC,id DESC LIMIT ${take} OFFSET ${skip}
  `;
}

const linkDays=Number(process.env.PREPAID_LINK_DAYS??30);
if(!Number.isInteger(linkDays)||linkDays<1||linkDays>3650)throw new Error('Invalid PREPAID_LINK_DAYS');
const linkLifetime=linkDays*86400000;
function signatureId(id:string,revision:number) {
  return revision ? id+':'+revision : id;
}
const pendingExpiry = new WeakMap<PrismaService, Promise<void>>();
async function expirePending(db:PrismaService){
  const existing = pendingExpiry.get(db);
  if (existing) return existing;
  const task: Promise<void> = db.$transaction(async tx=>{
    const expired=await tx.prepaidPurchase.updateManyAndReturn({
      where:{status:'PENDING',expiresAt:{lte:new Date()}},data:{status:'EXPIRED'},
      select:{id:true,faceValue:true,price:true,buyerCustomerId:true},
    });
    if(!expired.length)return;
    let changed=false;
    for(const purchase of expired){
      if(await reconcileStaffRequest(tx,purchase,'EXPIRED'))changed=true;
      await notifyCard(tx,purchase.buyerCustomerId,'Yêu cầu mua thẻ đã hết hạn',
        'Yêu cầu thẻ '+moneyText(purchase.faceValue)+' đã hết hạn. Không cần thanh toán và chưa phát hành thẻ.','purchase',purchase.id);
    }
    if(changed)await publishPrepaidManagerInbox(tx);
    await publishDashboardChanges(tx,'prepaid');
  }).finally(() => { if (pendingExpiry.get(db) === task) pendingExpiry.delete(db); });
  pendingExpiry.set(db, task);
  return task;
}
function purchaseDto(p:Purchase, showUnclaimedGift=false) {
  return {
    id:p.id, planId:p.planId, name:p.name, faceValue:p.faceValue, price:p.price, mode:p.mode,
    ...(showUnclaimedGift ? {requestKey:p.key} : {}),
    expiresAt:p.expiresAt, designated:!!p.recipientId, status:p.card?.reversed?"REVERSED":p.card?.suspended?"SUSPENDED":p.status, createdAt:p.createdAt, confirmedAt:p.confirmedAt, claimed:!!p.card?.ownerCustomerId,
    ...(showUnclaimedGift && p.mode==='gift' && p.status==='CONFIRMED' && p.card && !p.card.suspended && !p.card.reversed && !p.card.ownerCustomerId
      ? {linkExpiresAt:p.card.linkIssuedAt?new Date(p.card.linkIssuedAt.getTime()+linkLifetime):null,claimCode:p.id+'.'+claimSignature(signatureId(p.id,p.card.revision))} : {}),
  };
}
function cardDto(c:Card) {
  return {
    id:c.id, purchaseId:c.purchaseId, name:c.purchase.name, faceValue:c.faceValue, balance:c.balance, fullPriceOnly:c.fullPriceOnly,
    revision:c.revision, status:c.reversed?"REVERSED":c.suspended?"SUSPENDED":!c.ownerCustomerId?'UNCLAIMED':c.balance>0?'ACTIVE':'USED',
    createdAt:c.createdAt, claimedAt:c.claimedAt,
  };
}
// The ledger is append-only. Count changes even when a debit and refund
// leave the same balance; revision also covers freeze/resume/rotation.
function versionedCard(c:Card,entryCount:number) {
  const dto=cardDto(c);
  return {...dto,ledgerCount:entryCount,ledgerVersion:digest(JSON.stringify([c.id,c.revision,c.balance,dto.status,entryCount]))};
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
    return this.db.$transaction(async tx => {
      const [cards,purchases,entries] = await Promise.all([
        tx.prepaidCard.findMany({ where:{ownerCustomerId:customerId},include:{...cardInclude,_count:{select:{entries:true}}},orderBy:[...newest] }),
        tx.prepaidPurchase.findMany({ where:{buyerCustomerId:customerId},include:purchaseInclude,orderBy:[...newest] }),
        ledgerRows(tx,{ownerCustomerId:customerId},0,100),
      ]);
      return {cards:cards.map(c=>versionedCard(c,c._count.entries)),purchases:purchases.map(p=>purchaseDto(p,true)),entries};
    },{isolationLevel:'RepeatableRead'});
  }

  @Get('cards/:id') @ApiBearerAuth()
  async history(@Headers('authorization') h:string|undefined,@Param('id') rawId:string,@Query('page') rawPage?:string,@Query('snapshot') snapshot?:string) {
    if(snapshot!==undefined&&!/^[a-f0-9]{64}$/.test(snapshot))throw invalid('Phiên lịch sử không hợp lệ.');
    const id=identifier(rawId,'Mã thẻ'), ownerCustomerId=await requireCustomer(this.db,h);
    const {page,pageSize,skip}=pageFrom(rawPage);
    return this.db.$transaction(async tx=>{
      const card=await tx.prepaidCard.findFirst({where:{id,ownerCustomerId},include:cardInclude});
      if (!card) throw new NotFoundException('Không tìm thấy thẻ.');
      const [entries,entryCount]=await Promise.all([
        ledgerRows(tx,{cardId:id},skip,pageSize),
        tx.prepaidEntry.count({where:{cardId:id}}),
      ]);
      const current=versionedCard(card,entryCount);
      if(snapshot!==undefined&&snapshot!==current.ledgerVersion)
        throw new ConflictException({code:'PREPAID_HISTORY_CHANGED',message:'Lịch sử thẻ đã thay đổi. Tải lại ví trước khi xem tiếp.'});
      return {card:current,entries,pagination:{page,pageSize,entryCount,snapshot:current.ledgerVersion}};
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
        const created=await tx.prepaidPurchase.create({data:{
          buyerCustomerId:customerId,planId,key,mode,recipientId,expiresAt:new Date(Date.now()+86400000),name:plan.name,price:plan.price,faceValue:plan.faceValue,
        },include:purchaseInclude});
        await notifyPurchaseRequested(tx,created);
        return created;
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
      await this.db.$transaction(async tx => {
        const changed=await tx.prepaidPurchase.updateMany({where:{id,buyerCustomerId,status:'PENDING'},data:{status:'CANCELLED'}});
        if(!changed.count)throw new ConflictException('Yêu cầu không còn chờ thanh toán. Vui lòng tải lại để xem trạng thái.');
        const purchase=await tx.prepaidPurchase.findUniqueOrThrow({where:{id}});
        await notifyCard(tx,buyerCustomerId,'Đã hủy yêu cầu mua thẻ',
          'Yêu cầu mua thẻ '+moneyText(purchase.faceValue)+' đã hủy. Không phát hành thẻ và không cần thanh toán.','purchase',id);
        if(await reconcileStaffRequest(tx,purchase,'CANCELLED'))await publishPrepaidManagerInbox(tx);
        await publishDashboardChanges(tx,'prepaid');
      });
    }else if(op==='rotate'){
      const {code}=record(body,['code']);
      const key=await parseClaim(this.db,{code},true);
      if(key.purchaseId!==id)throw unavailableGift();
      await this.db.$transaction(async tx => {
        const changed=await tx.prepaidCard.updateMany({where:{...key,suspended:false,reversed:false,ownerCustomerId:null,
          purchase:{buyerCustomerId,mode:'gift',status:'CONFIRMED'}},data:{revision:{increment:1},linkIssuedAt:new Date()}});
        if(!changed.count)throw unavailableGift();
        await publishCustomerCommerce(tx,buyerCustomerId,'prepaid');
        await publishDashboardChanges(tx,'prepaid');
      });
    }else throw invalid('Thao tác không hợp lệ.');
    return {ok:true};
  }

  @Post('claim-preview')
  async claimPreview(@Body() body:unknown,@Req() req:{ip?:string;socket?:{remoteAddress?:string}}){
    limit(this.claimLimit,'preview:'+clientIp(req));
    const {purchaseId,revision} = await parseClaim(this.db,body);
    const card = await this.db.prepaidCard.findFirst({
      where:{purchaseId,revision,suspended:false,reversed:false,ownerCustomerId:null,purchase:{status:'CONFIRMED',mode:'gift'}},
      select:{faceValue:true,fullPriceOnly:true},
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
      if(change.count){
        await notifyCard(tx,claimed.purchase.buyerCustomerId,'Quà tặng đã được nhận',
          'Người nhận đã lưu thẻ tặng '+moneyText(claimed.faceValue)+' vào tài khoản của họ.','purchase',purchaseId);
        await notifyCard(tx,customerId,'Đã nhận thẻ tặng',
          'Thẻ tặng '+moneyText(claimed.faceValue)+' đã vào ví. Số dư của thẻ: '+moneyText(claimed.balance)+'. '+(claimed.fullPriceOnly?'Chỉ dùng cho món lẻ nguyên giá DOP Mart.':'Có thể dùng khi mua món DOP Mart.'),'card',claimed.id);
        await publishDashboardChanges(tx,'prepaid');
      }
      return cardDto(claimed);
    });
  }
}

@ApiTags('Admin thẻ trả trước')
@ApiBearerAuth()
@Controller('admin/prepaid')
@UseGuards(StaffGuard)
@RequireRoles(...prepaidManagerRoles)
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
      ledgerRows(this.db,{all:true},skip,pageSize),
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
    await expirePending(this.db);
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
        ledgerRows(tx,{cardId:id},skip,pageSize),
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
      const title=reverse?'Đã đảo phát hành thẻ':operation==='freeze'?'Thẻ đã tạm khóa':'Thẻ đã mở khóa';
      const state=reverse?'Mệnh giá '+moneyText(c.faceValue)+' không còn khả dụng.'
        : operation==='freeze'?'Tạm thời không thể dùng thẻ này.':'Thẻ có thể tiếp tục dùng.';
      for(const customer of new Set([purchase.buyerCustomerId,c.ownerCustomerId])){
        if(customer){
          const owner=customer===c.ownerCustomerId;
          await notifyCard(tx,customer,title,'Thẻ '+moneyText(c.faceValue)+'. '+state,owner?'card':'purchase',owner?id:c.purchaseId);
        }
      }
      await publishDashboardChanges(tx,'prepaid');
      if(reverse)await tx.prepaidEntry.create({data:{cardId:id,kind:'REVERSAL',amount:-c.faceValue}});
      await tx.auditLog.create({data:{staffId:req.staff.id,action:'PREPAID_'+operation.toUpperCase()+':'+id+':'+reason.trim()}});
      return {ok:true};
    },{isolationLevel:'Serializable'}).catch(error=>{
      if(dbCode(error)==='P2034')throw new ConflictException('Trạng thái thẻ vừa thay đổi. Vui lòng tải lại.');
      throw error;
    });
  }

  @Post('plans')
  createPlan(@Req() req:AuditActor,@Body() body:unknown) {
    const fields=record(body,['name','faceValue','price','replacePlanIds']);
    const name=typeof fields.name==='string' ? fields.name.trim() : '';
    if (!name || name.length>120 || /[\u0000-\u001f\u007f]/.test(name)) throw invalid('Tên gói thẻ không hợp lệ.');
    const faceValue=money(fields.faceValue,'Mệnh giá'), price=money(fields.price,'Giá bán');
    if (price>faceValue) throw invalid('Giá bán không được lớn hơn mệnh giá.');
    const replacePlanIds=fields.replacePlanIds===undefined?[]:fields.replacePlanIds;
    if(!Array.isArray(replacePlanIds)||replacePlanIds.length>100||new Set(replacePlanIds).size!==replacePlanIds.length)
      throw invalid('Danh sách gói thay thế không hợp lệ.');
    const expected=replacePlanIds.map(id=>identifier(id,'Mã gói thay thế')).sort();
    return this.db.$transaction(async tx=>{
      const active=await tx.prepaidPlan.findMany({where:{faceValue,active:true},select:{id:true},orderBy:{id:'asc'}});
      if(JSON.stringify(active.map(p=>p.id).sort())!==JSON.stringify(expected))
        throw new ConflictException('Mệnh giá đã có gói đang bán hoặc danh sách đã thay đổi. Tải lại và xác nhận thay thế.');
      if(expected.length){
        await tx.prepaidPlan.updateMany({where:{id:{in:expected},active:true},data:{active:false}});
        for(const id of expected)await tx.auditLog.create({data:{staffId:req.staff.id,action:'PREPAID_PLAN_ACTIVE:'+id+':false'}});
      }
      const plan=await tx.prepaidPlan.create({data:{name,faceValue,price},select:planSelect});
      await tx.auditLog.create({data:{staffId:req.staff.id,action:'PREPAID_PLAN_CREATE:'+plan.id}});
      await publishDashboardChanges(tx,'prepaid');
      return plan;
    },{isolationLevel:'Serializable'}).catch(error=>{if(dbCode(error)==='P2034')throw new ConflictException('Gói vừa thay đổi. Tải lại và kiểm tra.');throw error;});
  }

  @Patch('plans/:id')
  setActive(@Req() req:AuditActor,@Param('id') rawId:string,@Body() body:unknown){
    const id=identifier(rawId,'Mã gói'), {active}=record(body,['active']);
    if (typeof active!=='boolean') throw invalid('Trạng thái gói thẻ không hợp lệ.');
    return this.db.$transaction(async tx=>{
      const previous=await tx.prepaidPlan.findUnique({where:{id},select:planSelect});
      if(!previous)throw new NotFoundException('Không tìm thấy gói thẻ.');
      if(active&&!previous.active&&await tx.prepaidPlan.findFirst({where:{faceValue:previous.faceValue,active:true,id:{not:id}}}))
        throw new ConflictException('Mệnh giá đã có gói đang bán. Hãy dừng gói đó trước khi mở lại.');
      const changed=await tx.prepaidPlan.updateMany({where:{id,active:!active},data:{active}});
      const plan=await tx.prepaidPlan.findUnique({where:{id},select:planSelect});
      if (!plan) throw new NotFoundException('Không tìm thấy gói thẻ.');
      if (changed.count) {
        await tx.auditLog.create({data:{staffId:req.staff.id,action:'PREPAID_PLAN_ACTIVE:'+id+':'+String(active)}});
        await publishDashboardChanges(tx,'prepaid');
      }
      return plan;
    },{isolationLevel:'Serializable'}).catch(error=>{if(dbCode(error)==='P2034')throw new ConflictException('Gói vừa thay đổi. Tải lại và kiểm tra.');throw error;});
  }

  @Post('purchases/:id/confirm')
  async confirm(@Req() req:AuditActor,@Param('id') rawId:string,@Body() body:unknown){
    const id=identifier(rawId,'Mã yêu cầu'), paymentReference=paymentReferenceFrom(record(body,['paymentReference']).paymentReference);
    await expirePending(this.db);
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
          purchaseId:id,linkIssuedAt:isSelf?null:confirmedAt,faceValue:purchase.faceValue,balance:purchase.faceValue,fullPriceOnly:purchase.price<purchase.faceValue,
          ownerCustomerId:isSelf?purchase.buyerCustomerId:null,claimedAt:isSelf?confirmedAt:null,
          entries:{create:{kind:'ISSUE',amount:purchase.faceValue}},
        },select:purchaseInclude.card.select});
        await tx.auditLog.create({data:{staffId:req.staff.id,action:'PREPAID_CONFIRM_PAYMENT:'+id}});
        await notifyCard(tx,purchase.buyerCustomerId,isSelf?'Thẻ đã được kích hoạt':'Đã phát hành thẻ tặng',
          'Đã xác nhận '+moneyText(purchase.price)+'. '+(isSelf
            ? 'Thẻ '+moneyText(purchase.faceValue)+' đã vào ví và có thể dùng ngay.'+(purchase.price<purchase.faceValue?' Chỉ dùng cho món lẻ nguyên giá DOP Mart.':'')
            : 'Thẻ tặng '+moneyText(purchase.faceValue)+' đã sẵn sàng. Mở yêu cầu để gửi quà.'+(purchase.price<purchase.faceValue?' Chỉ dùng cho món lẻ nguyên giá DOP Mart.':'')),
          'purchase',id);
        if(await reconcileStaffRequest(tx,purchase,'CONFIRMED'))await publishPrepaidManagerInbox(tx);
        await publishDashboardChanges(tx,'prepaid');
        return {...purchaseDto({...purchase,card}),paymentReference};
      });
    } catch (error) {
      if (dbCode(error)==='P2002') throw paymentRefTaken();
      throw error;
    }
  }
}
