import { ConflictException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { publishDashboardChanges } from './notification-events';
import { planPrepaid } from './prepaid-domain';

export function prepaidReviewRequired() {
  return new ConflictException({
    code:'CHECKOUT_REVIEW_REQUIRED',
    message:'Giá hoặc số dư thẻ vừa thay đổi. Vui lòng kiểm tra lại số tiền trước khi xác nhận.',
  });
}
export async function preparePrepaid(tx:Prisma.TransactionClient,ownerCustomerId:string,eligible:number,enabled:boolean,fullPriceEligible=eligible){
  const cards=await tx.prepaidCard.findMany({where:{ownerCustomerId,suspended:false,reversed:false,balance:{gt:0}},
    select:{id:true,balance:true,fullPriceOnly:true},orderBy:[{createdAt:'asc'},{id:'asc'}]});
  return planPrepaid(cards,eligible,enabled,fullPriceEligible);
}

export async function debitPrepaid(tx:Prisma.TransactionClient,ownerCustomerId:string,orderId:string,debits:ReturnType<typeof planPrepaid>['debits']){
  for(const d of debits){
    const changed=await tx.prepaidCard.updateMany({where:{id:d.cardId,ownerCustomerId,suspended:false,reversed:false,balance:d.previousBalance},
      data:{balance:{decrement:d.amount}}});
    if(changed.count!==1)throw prepaidReviewRequired();
    await tx.prepaidEntry.create({data:{cardId:d.cardId,orderId,kind:'DEBIT',amount:-d.amount}});
  }
  if(debits.length)await publishDashboardChanges(tx,"prepaid");
}

export async function refundPrepaid(tx:Prisma.TransactionClient,orderId:string,prepaidAmount:number){
  if(!prepaidAmount)return;
  const debits=await tx.prepaidEntry.findMany({where:{orderId,kind:'DEBIT'},orderBy:{cardId:'asc'},
    select:{cardId:true,amount:true,card:{select:{balance:true,faceValue:true}}}});
  const guard=()=>new ConflictException('Không thể đối chiếu khoản trả trước của đơn. Chưa hủy đơn.');
  if(debits.reduce((sum,d)=>sum-d.amount,0)!==prepaidAmount)throw guard();
  let restored = false;
  for(const d of debits){
    const amount=-d.amount;
    // The order/part transition gates this; the unique key also prevents a duplicate return.
    const added=await tx.prepaidEntry.createMany({data:{cardId:d.cardId,orderId,kind:'REFUND',amount},skipDuplicates:true});
    if(!added.count)continue;
    if(d.card.balance+amount>d.card.faceValue)throw guard();
    const changed=await tx.prepaidCard.updateMany({where:{id:d.cardId,balance:d.card.balance},
      data:{balance:{increment:amount}}});
    if(changed.count!==1)throw guard();
    restored = true;
  }
  if(restored)await publishDashboardChanges(tx,"prepaid");
}
