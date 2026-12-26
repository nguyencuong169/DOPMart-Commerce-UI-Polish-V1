import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from './prisma.service';
import { GUEST_CUSTOMER_PREFIX } from './guest-checkout';
import { DOP_APP_ORDER_SOURCE } from './admin-order-worklist';
import { guestExpiryMinutes,guestExpiryCutoff } from './guest-expiry-policy';
import { releaseReservedInventory,restoreOrderComboQuota } from './order-stock-release';
import { refundPrepaid } from './prepaid-settlement';
import { publishDashboardChanges,publishStaffInbox } from './notification-events';

const batchSize=40;
const sweepMs=60_000;
const eligible=(cutoff:Date):Prisma.OrderWhereInput=>({
  status:'pending',createdAt:{lte:cutoff},customerId:{startsWith:GUEST_CUSTOMER_PREFIX},
  checkoutKey:{startsWith:'GUEST:'},sourceChannel:DOP_APP_ORDER_SOURCE,
  groupOrder:null,sellerOrders:{none:{}},
});
/** Both order transition and all side effects commit together. A staff confirmation
 * or a second worker can win the CAS; a serialization failure leaves stock intact. */
export async function expireGuestOrder(db:PrismaService,id:string,cutoff:Date):Promise<boolean> {
  try {
    return await db.$transaction(async tx=>{
      const order=await tx.order.findFirst({where:{id,...eligible(cutoff)},include:{items:true,combos:true}});
      if(!order)return false;
      const transition=await tx.order.updateMany({where:{id,...eligible(cutoff)},data:{status:'cancelled'}});
      if(transition.count!==1)return false;
      await restoreOrderComboQuota(tx,order.combos);
      await releaseReservedInventory(tx,order.items);
      await refundPrepaid(tx,order.id,order.prepaidAmount);
      await tx.auditLog.create({data:{staffId:null,action:'ORDER:'+id+':cancelled'}});
      await tx.auditLog.create({data:{staffId:null,action:'GUEST_ORDER_EXPIRED:'+id}});
      await tx.staffNotification.create({data:{
        kind:'guest_order_expired',title:'Đơn đặt nhanh đã hết thời gian chờ',
        body:'Đơn '+id+' chưa được xác nhận nên đã tự hủy và trả lại tồn kho.',
        href:'/orders?order='+encodeURIComponent(id),
      }});
      await publishDashboardChanges(tx,'orders','stock');
      await publishStaffInbox(tx);
      return true;
    },{isolationLevel:'Serializable'});
  }catch(error){
    if((error as {code?:string})?.code==='P2034')return false;
    throw error;
  }
}
@Injectable()
export class GuestOrderExpiry implements OnModuleInit,OnModuleDestroy {
  private readonly log=new Logger(GuestOrderExpiry.name);
  private timer?:ReturnType<typeof setTimeout>;
  private running?:Promise<void>;
  private stopped=false;
  private after?:{createdAt:Date;id:string};
  constructor(private readonly db:PrismaService){}
  onModuleInit(){
    if(!guestExpiryMinutes())return;
    this.schedule(1000);
  }
  async onModuleDestroy(){
    this.stopped=true;
    clearTimeout(this.timer);
    await this.running;
  }
  private schedule(ms=sweepMs){
    if(this.stopped)return;
    this.timer=setTimeout(()=>{
      this.running=this.sweep().catch(()=>this.log.warn('Guest expiry sweep failed; will retry.')).finally(()=>{
        this.running=undefined;
        this.schedule();
      });
    },ms);
    this.timer.unref?.();
  }
  private async sweep(){
    const cutoff=guestExpiryCutoff(new Date(),guestExpiryMinutes());
    if(!cutoff)return;
    const after=this.after;
    const rows=await this.db.order.findMany({
      where:{...eligible(cutoff),...(after?{OR:[{createdAt:{gt:after.createdAt}},{createdAt:after.createdAt,id:{gt:after.id}}]}:{})},
      select:{id:true,createdAt:true},orderBy:[{createdAt:'asc'},{id:'asc'}],take:batchSize,
    });
    // Cycle across pages so a damaged legacy row cannot starve later orders.
    this.after=rows.length===batchSize?rows[rows.length-1]:undefined;
    for(const row of rows){
      if(this.stopped)break;
      try{await expireGuestOrder(this.db,row.id,cutoff);}
      catch{this.log.warn('Guest expiry could not reconcile order '+row.id+'; staff review required.');}
    }
  }
}
