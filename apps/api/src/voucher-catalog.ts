import type { Prisma } from '@prisma/client';
import { promotionQuotaAvailable } from './commerce-domain.ts';

export const effectivePromotionUsage = {status:{not:"cancelled"},discount:{gt:0},AND:[{OR:[
  {sellerOrders:{none:{}}},
  {sellerOrders:{some:{sellerKey:"DOP",status:{not:"cancelled"},discount:{gt:0}}}},
]}]} satisfies Prisma.OrderWhereInput;

export async function voucherUsage(db: Pick<Prisma.TransactionClient, "order">, offers: Pick<VoucherOffer, "code" | "quantityLimit">[]) {
 const limited = offers.filter(p => p.quantityLimit > 0).map(p => p.code);
 const rows = limited.length ? await db.order.groupBy({
  by:["promotionCode"], where:{promotionCode:{in:limited}, ...effectivePromotionUsage}, _count:{_all:true},
 }) : [];
 return new Map(rows.map(row => [row.promotionCode, row._count._all]));
}

type VoucherOffer = {
 code:string; kind:string; value:number; minimum:number; quantityLimit:number;
 active:boolean; startsAt:Date|null; endsAt:Date|null;
};
const days = 7 * 86_400_000;

/** Visibility does not grant eligibility for a specific basket. Checkout remains authoritative. */
export function publicVoucherCard(offer:VoucherOffer, used:number, ownUses:number|null, saved:boolean, now:Date){
 const status = !offer.active?'paused':offer.startsAt&&offer.startsAt>now?'scheduled':
  offer.endsAt&&offer.endsAt<=now?'expired':!promotionQuotaAvailable(offer.quantityLimit,used)?'exhausted':'available';
 const isNew=status==='available'&&!!offer.startsAt&&+now-+offer.startsAt<days;
 return {code:offer.code,kind:offer.kind,value:offer.value,minimum:offer.minimum,
  startsAt:offer.startsAt,endsAt:offer.endsAt,status,isNew,ownUses,saved};
}

export function availablePublicVouchers<T extends VoucherOffer>(offers:T[], usage:ReadonlyMap<string|null, number>, now:Date) {
 return offers.filter(offer => publicVoucherCard(offer, usage.get(offer.code) ?? 0, null, false, now).status === 'available');
}
