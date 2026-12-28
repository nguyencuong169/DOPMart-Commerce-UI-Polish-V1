import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { createHash } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { PrismaService } from './prisma.service';
import { publishCustomerInbox } from './notification-events';
import { voucherAvailability } from './voucher-catalog';
import { partnerWalletInclude, partnerVoucherCards } from './partner-voucher-catalog';

const batchSize=100;
export const expiryReminderId=(customerId:string,code:string,endsAt:Date)=>
  'voucher-expiry-'+createHash('sha256').update(JSON.stringify([customerId,code,endsAt.toISOString()])).digest('hex');

export async function remindVoucherExpiry(tx:Prisma.TransactionClient,customerId:string,code:string,now:Date){
  const saved=await tx.savedVoucher.findUnique({where:{customerId_promotionCode:{customerId,promotionCode:code}},include:{promotion:true}});
  if(!saved)return false;
  const p=saved.promotion;
  if(!p.endsAt||p.endsAt<=now||+p.endsAt>+now+86400000||p.kind==='shipping')return false;
  const id=expiryReminderId(customerId,code,p.endsAt);
  if(await tx.customerNotification.findUnique({where:{id},select:{id:true}}))return false;
  const [card]=await voucherAvailability(tx,customerId,[p],now);
  if(card.status!=='available')return false;
  const ends=new Intl.DateTimeFormat('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',dateStyle:'short',timeStyle:'short'}).format(p.endsAt);
  const inserted=await tx.customerNotification.createMany({data:{id,customerId,kind:'voucher_expiring',title:'Voucher sắp hết hạn',
    body:'Mã '+code+' hết hạn lúc '+ends+' (giờ Việt Nam). Kiểm tra điều kiện trước khi sử dụng.',
    href:'/account?tab=vouchers'},skipDuplicates:true});
  if(inserted.count)await publishCustomerInbox(tx,[customerId]);
  return inserted.count===1;
}

export async function remindPartnerVoucherExpiry(tx:Prisma.TransactionClient,customerId:string,partnerVoucherId:string,now:Date){
  const saved=await tx.savedPartnerVoucher.findUnique({where:{customerId_partnerVoucherId:{customerId,partnerVoucherId}},include:{voucher:{include:partnerWalletInclude}}});
  if(!saved)return false;
  const p=saved.voucher;
  if(!p.endsAt||p.endsAt<=now||+p.endsAt>+now+86400000)return false;
  // Separate key even if a DOP code or another seller uses the same display text.
  const id=expiryReminderId(customerId,'partner:'+p.id,p.endsAt);
  if(await tx.customerNotification.findUnique({where:{id},select:{id:true}}))return false;
  const [card]=await partnerVoucherCards(tx,[p],customerId,new Set([p.id]),now);
  if(card.status!=='available')return false;
  const ends=new Intl.DateTimeFormat('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',dateStyle:'short',timeStyle:'short'}).format(p.endsAt);
  const inserted=await tx.customerNotification.createMany({data:{id,customerId,kind:'voucher_expiring',title:'Voucher gian hàng sắp hết hạn',
    body:p.partnerStore.name+' · Mã '+p.code+' hết hạn lúc '+ends+' (giờ Việt Nam).',
    href:'/account?tab=vouchers&partnerVoucher='+encodeURIComponent(p.id)},skipDuplicates:true});
  if(inserted.count)await publishCustomerInbox(tx,[customerId]);
  return inserted.count===1;
}

@Injectable()
export class VoucherExpiry implements OnModuleInit,OnModuleDestroy {
  private readonly log=new Logger(VoucherExpiry.name);
  private timer?:ReturnType<typeof setTimeout>;
  private running?:Promise<void>;
  private stopped=false;
  private after?:{customerId:string;promotionCode:string};
  private partnerAfter?:{customerId:string;partnerVoucherId:string};
  constructor(private readonly db:PrismaService){}
  onModuleInit(){this.schedule(1000);}
  async onModuleDestroy(){this.stopped=true;clearTimeout(this.timer);await this.running;}
  private schedule(ms=60_000){
    if(this.stopped)return;
    this.timer=setTimeout(()=>{this.running=this.sweep().catch(()=>this.log.warn('Voucher expiry reminder sweep failed; will retry.'))
      .finally(()=>{this.running=undefined;this.schedule();});},ms);
    this.timer.unref?.();
  }
  private async sweep(){
    const now=new Date(), after=this.after;
    const rows=await this.db.savedVoucher.findMany({where:{promotion:{active:true,kind:{not:'shipping'},endsAt:{gt:now,lte:new Date(+now+86400000)}},
      ...(after?{OR:[{customerId:{gt:after.customerId}},{customerId:after.customerId,promotionCode:{gt:after.promotionCode}}]}:{})},
      orderBy:[{customerId:'asc'},{promotionCode:'asc'}],select:{customerId:true,promotionCode:true},take:batchSize});
    this.after=rows.length===batchSize?rows[rows.length-1]:undefined;
    for(const row of rows){
      if(this.stopped)break;
      try{await this.db.$transaction(tx=>remindVoucherExpiry(tx,row.customerId,row.promotionCode,new Date()),{isolationLevel:'Serializable'});}
      catch(e){if((e as {code?:string})?.code!=='P2034')this.log.warn('Voucher expiry reminder will retry.');}
    }
    const pa=this.partnerAfter;
    const partners=await this.db.savedPartnerVoucher.findMany({where:{voucher:{active:true,endsAt:{gt:now,lte:new Date(+now+86400000)}},
      ...(pa?{OR:[{customerId:{gt:pa.customerId}},{customerId:pa.customerId,partnerVoucherId:{gt:pa.partnerVoucherId}}]}:{})},
      orderBy:[{customerId:'asc'},{partnerVoucherId:'asc'}],select:{customerId:true,partnerVoucherId:true},take:batchSize});
    this.partnerAfter=partners.length===batchSize?partners[partners.length-1]:undefined;
    for(const row of partners){
      if(this.stopped)break;
      try{await this.db.$transaction(tx=>remindPartnerVoucherExpiry(tx,row.customerId,row.partnerVoucherId,new Date()),{isolationLevel:'Serializable'});}
      catch(e){if((e as {code?:string})?.code!=='P2034')this.log.warn('Partner voucher expiry reminder will retry.');}
    }
  }
}
