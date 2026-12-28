import { BadRequestException, Body, ConflictException, Controller, Get, Header, Headers, NotFoundException, Param, Patch, Query } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { transition } from './commerce-domain';
import { combinedSellerStatus } from './seller-checkout-domain';
import { requireSellerCustomer } from './seller.controller';
import { PrismaService } from './prisma.service';
import { invalidateGroup } from './group-order-events';
import { notifyFulfillmentCancelled, notifyFulfillmentShipping, notifyOrderStatus } from './notifications';
import { isGuestCustomer } from './guest-checkout';
import { publishCustomerCommerce, publishDashboardChanges } from './notification-events';

const include = {
  items: { select: { id:true,productId:true,productNameAtSale:true,quantity:true,unitName:true,unitPrice:true,unitMultiplier:true } },
  order: { select:{ recipient:true,address:true,phone:true } },
} satisfies Prisma.SellerOrderInclude;
const active = ['pending','confirmed','shipping'];
const terminal = ['completed','cancelled'];
const states = [...active,...terminal];
const historyPageSize = 20;
type SellerOrderRow = Prisma.SellerOrderGetPayload<{include:typeof include}>;
function ownerOrderRow({order,sellerKey:_key,managedBySeller:_managed,...row}:SellerOrderRow) {
  // Keep the accounting snapshot, never return contact data for a settled part.
  return {...row,...(terminal.includes(row.status)?{recipient:null,address:null,phone:null}:order)};
}
const ownerScope = (customerId:string) => ({managedBySeller:true,partnerStore:{ownerCustomerId:customerId}});
export const sellerStateChanged = () => new ConflictException({code:'ORDER_STATE_CHANGED',message:'Đơn vừa thay đổi hoặc thao tác không hợp lệ. Hãy tải lại.'});
export const sellerWriteConflict = (e:unknown) => {
  if ((e as {code?:string})?.code === 'P2034') throw sellerStateChanged();
  throw e;
};

export async function advanceSellerOrder(
  tx: Prisma.TransactionClient,
  part: { id:string; orderId:string; status:string; items:{productId:string;quantity:number;unitMultiplier:number}[] },
  next:string,
  actor:{ staffId?:string; sellerCustomerId?:string },
  writeStock=true,
) {
  if (!transition(part.status,next)) throw sellerStateChanged();
  const result=await tx.sellerOrder.updateMany({where:{id:part.id,status:part.status},data:{status:next,completedAt:next==='completed'?new Date():null}});
  if (result.count!==1) throw sellerStateChanged();
  if(writeStock&&(next==='completed'||next==='cancelled')) {
    const quantities=new Map<string,number>();
    for(const line of part.items) quantities.set(line.productId,(quantities.get(line.productId)??0)+line.quantity*line.unitMultiplier);
    for(const [productId,quantity] of [...quantities.entries()].sort(([a],[b])=>a.localeCompare(b))) {
      const stock=await tx.inventory.updateMany({
        where:{productId,reservedQuantity:{gte:quantity},...(next==='completed'?{quantity:{gte:quantity}}:{})},
        data:{reservedQuantity:{decrement:quantity},...(next==='completed'?{quantity:{decrement:quantity}}:{})},
      });
      if(stock.count!==1)throw new ConflictException('Tồn giữ cho phần đơn này không còn khớp.');
      if(next==='completed')await tx.stockMovement.create({data:{productId,delta:-quantity,reason:'SELLER_ORDER_DELIVERED:'+part.id,...actor}});
    }
  }
}

/** Coarse umbrella display is never used to authorize another seller's action. */
export async function refreshParentOrder(
  tx: Prisma.TransactionClient,
  orderId: string,
  event?: { kind: 'shipping' | 'cancelled'; sellerName: string },
) {
  const parts=await tx.sellerOrder.findMany({where:{orderId},select:{status:true},orderBy:{sellerKey:'asc'}});
  const status=combinedSellerStatus(parts.map(p=>p.status));
  const before=await tx.order.findUniqueOrThrow({where:{id:orderId}});
  const group=await tx.groupOrder.findUnique({
    where:{orderId},select:{id:true,inviteCode:true,members:{select:{customerId:true}}},
  });
  if(group)await tx.groupOrder.update({where:{id:group.id},data:{revision:{increment:1}}});
  const partialCancellation = event?.kind === 'cancelled' && status !== 'cancelled';
  if(before.status!==status) {
    await tx.order.update({where:{id:orderId},data:{status,completedAt:status==='completed'?new Date():null}});
    if (!partialCancellation) await notifyOrderStatus(tx,before,status,group,true);
  } else {
    // Row lock forces concurrent advances on different parts to re-evaluate the aggregate.
    await tx.order.update({where:{id:orderId},data:{status}});
  }
  if (event?.kind === 'shipping') await notifyFulfillmentShipping(tx,before,group,event.sellerName);
  if (partialCancellation) await notifyFulfillmentCancelled(tx,before,group,event.sellerName,status==='completed');
  if(!isGuestCustomer(before.customerId)) await publishCustomerCommerce(tx,before.customerId,'orders',...(event?.kind==='cancelled'?['wallet' as const]:[]));
  await publishDashboardChanges(tx,'orders','stock','finance');
  return group?.id;
}

@Controller('seller/orders')
export class SellerFulfillmentController {
  constructor(private readonly db:PrismaService) {}

  @Get()
  @Header('Cache-Control','private, no-store')
  async list(@Headers('authorization') header?:string,@Query('scope') mode?:string) {
    const customerId=await requireSellerCustomer(this.db,header);
    const scope=ownerScope(customerId);
    if(mode==='open')return (await this.db.sellerOrder.findMany({where:{...scope,status:{in:active}},include,orderBy:[{createdAt:'asc'},{id:'asc'}],take:100})).map(ownerOrderRow);
    const [open,history]=await this.db.$transaction([
      this.db.sellerOrder.findMany({where:{...scope,status:{in:active}},include,orderBy:[{createdAt:'asc'},{id:'asc'}],take:100}),
      this.db.sellerOrder.findMany({where:{...scope,status:{notIn:active}},include,orderBy:[{createdAt:'desc'},{id:'desc'}],take:100}),
    ],{isolationLevel:'RepeatableRead'});
    return [...open,...history].map(ownerOrderRow);
  }

  @Get('history')
  @Header('Cache-Control','private, no-store')
  async history(@Headers('authorization') header?:string,@Query('q') rawQuery?:string,@Query('page') rawPage?:string) {
    const customerId=await requireSellerCustomer(this.db,header);
    const q=typeof rawQuery==='string'?rawQuery.trim().slice(0,80):'';
    const parsed=Number(rawPage);
    const requested=Number.isSafeInteger(parsed)&&parsed>0?parsed:1;
    // IDs are literal input, not wildcard patterns. Keep contact details out of search.
    const needle=q.replace(/[\\%_]/g,'\\$&');
    const where:Prisma.SellerOrderWhereInput={...ownerScope(customerId),status:{in:terminal},
      ...(q?{OR:[{orderId:{contains:needle,mode:'insensitive'}},{id:{contains:needle,mode:'insensitive'}}]}:{})};
    return this.db.$transaction(async tx=>{
      const total=await tx.sellerOrder.count({where});
      const page=Math.min(requested,Math.max(1,Math.ceil(total/historyPageSize)));
      const rows=await tx.sellerOrder.findMany({where,include,orderBy:[{createdAt:'desc'},{id:'desc'}],
        skip:(page-1)*historyPageSize,take:historyPageSize});
      return {page,pageSize:historyPageSize,total,items:rows.map(ownerOrderRow)};
    },{isolationLevel:'RepeatableRead'});
  }

  @Get('queue')
  @Header('Cache-Control','private, no-store')
  async queue(@Headers('authorization') header?:string) {
    const customerId=await requireSellerCustomer(this.db,header);
    const scope=ownerScope(customerId);
    const counts=await this.db.sellerOrder.groupBy({
      by:['status'],where:{...scope,status:{in:active}},_count:{_all:true},
    });
    return {pending:counts.find(row=>row.status==='pending')?._count._all??0,open:counts.reduce((n,row)=>n+row._count._all,0)};
  }

  @Get(':id')
  @Header('Cache-Control','private, no-store')
  async detail(@Param('id') id:string,@Headers('authorization') header?:string) {
    const customerId=await requireSellerCustomer(this.db,header);
    const row=await this.db.sellerOrder.findFirst({where:{...ownerScope(customerId),id},include});
    if(!row)throw new NotFoundException('Không tìm thấy phần đơn của gian hàng.');
    return ownerOrderRow(row);
  }

  @Patch(':id')
  async update(@Param('id') id:string,@Headers('authorization') header:string,@Body() body:any) {
    const customerId=await requireSellerCustomer(this.db,header);
    if (!body || !states.includes(body.expectedStatus) || !states.includes(body.status))
      throw new BadRequestException('Trạng thái đơn không hợp lệ.');
    const result=await this.db.$transaction(async tx=>{
      const part=await tx.sellerOrder.findFirst({
        where:{id,managedBySeller:true,partnerStore:{ownerCustomerId:customerId}},
        include:{items:true},
      });
      if(!part)throw new NotFoundException('Không tìm thấy phần đơn của gian hàng.');
      if(part.status!==body.expectedStatus)throw sellerStateChanged();
      await advanceSellerOrder(tx,part,body.status,{sellerCustomerId:customerId});
      const event=body.status==='shipping'||body.status==='cancelled' ? {kind:body.status,sellerName:part.sellerName} as const : undefined;
      const groupId=await refreshParentOrder(tx,part.orderId,event);
      return {groupId, status:body.status};
    },{isolationLevel:'Serializable'}).catch(sellerWriteConflict);
    if(result.groupId)invalidateGroup(result.groupId);
    return {id,status:result.status};
  }
}
