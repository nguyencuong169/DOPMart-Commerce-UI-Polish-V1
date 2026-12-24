/** Gift selection must never coexist with a DOP, automatic, or partner voucher. */
export function hasPrepaidVoucherConflict(body: {usePrepaid?: unknown; code?: unknown; autoVoucher?: unknown; sellerVoucherCodes?: unknown} | null | undefined): boolean {
  if (body?.usePrepaid !== true) return false;
  return Boolean(body.code) || body.autoVoucher === true ||
    (body.sellerVoucherCodes != null && Object.values(body.sellerVoucherCodes).some(Boolean));
}

/** Pure allocation for closed-loop DOP merchandise credit. Money is in whole đồng. */
export function planPrepaid(cards: readonly {id:string; balance:number}[], eligible:number, enabled:boolean) {
  const balance=cards.reduce((total,card)=>total+card.balance,0);
  let needed=enabled?Math.min(balance,eligible):0;
  const applied=needed;
  const debits:{cardId:string;previousBalance:number;amount:number}[]=[];
  // Caller supplies oldest first; no expiry or cash-out in the initial scope.
  for(const card of cards){
    if(needed<=0)break;
    const amount=Math.min(card.balance,needed);
    if(amount>0){
      debits.push({cardId:card.id,previousBalance:card.balance,amount});
      needed-=amount;
    }
  }
  return {balance,eligible,applied,remaining:balance-applied,debits};
}

export function prepaidOrderAmounts(order:{
  total:number;prepaidAmount:number;status:string;
  sellerOrders?:readonly {partnerStoreId:string|null;status:string;total:number}[];
}){
  const parts=order.sellerOrders??[];
  const remainingOrderTotal=order.status==='cancelled'?0:parts.length
    ?parts.reduce((sum,part)=>sum+(part.status==='cancelled'?0:part.total),0)
    :order.total;
  const creditRestored=order.status==='cancelled'||parts.some(p=>p.partnerStoreId===null&&p.status==='cancelled');
  return {
    amountDue:Math.max(0,order.total-order.prepaidAmount),
    remainingAmountDue:Math.max(0,remainingOrderTotal-(creditRestored?0:order.prepaidAmount)),
    prepaidRefunded:creditRestored?order.prepaidAmount:0,
  };
}
