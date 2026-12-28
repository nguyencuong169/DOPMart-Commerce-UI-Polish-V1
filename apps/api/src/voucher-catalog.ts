import type { Prisma } from '@prisma/client';
import { promotionQuotaAvailable } from './commerce-domain.ts';

export const effectivePromotionUsage = {status:{not:"cancelled"},discount:{gt:0},AND:[{OR:[
  {sellerOrders:{none:{}}},
  {sellerOrders:{some:{sellerKey:"DOP",status:{not:"cancelled"},discount:{gt:0}}}},
]}]} satisfies Prisma.OrderWhereInput;

// Vietnam has a fixed UTC+7 calendar. Bounds are half-open so midnight resets
// the shared allowance, independent of machine timezone or voucher code.
const vnOffset=7*60*60*1000, dayMs=86_400_000;
export function vietnamVoucherDay(now:Date) {
  const start=Math.floor((+now+vnOffset)/dayMs)*dayMs-vnOffset;
  return {gte:new Date(start),lt:new Date(start+dayMs)};
}
export type DailyVoucherPolicy = {
  dailyAccountGroup?:string|null; quantityLimit:number; startsAt:Date|null; endsAt:Date|null; kind:string;
};
/** Opening campaigns use three complete Vietnam calendar days. A null group
 * retains the pre-existing unrestricted promotion semantics. */
export function dailyVoucherConfigurationValid(p:DailyVoucherPolicy) {
  return p.dailyAccountGroup==null || (/^[a-z0-9-]{1,80}$/.test(p.dailyAccountGroup)&&
    p.quantityLimit>0&&['fixed','percent'].includes(p.kind)&&!!p.startsAt&&!!p.endsAt&&
    +p.startsAt===+vietnamVoucherDay(p.startsAt).gte&&+p.endsAt-+p.startsAt===3*dayMs);
}
export async function dailyVoucherGroupsUsed(db:Pick<Prisma.TransactionClient,'order'>,customerId:string|null,
  offers:readonly Pick<DailyVoucherPolicy,'dailyAccountGroup'>[],now:Date) {
  const groups=[...new Set(offers.flatMap(p=>p.dailyAccountGroup?[p.dailyAccountGroup]:[]))];
  if(!customerId||!groups.length)return new Set<string>();
  const rows=await db.order.groupBy({by:['promotionDailyAccountGroup'],
    where:{customerId,promotionDailyAccountGroup:{in:groups},createdAt:vietnamVoucherDay(now),...effectivePromotionUsage},
    _count:{_all:true}});
  return new Set(rows.flatMap(r=>r.promotionDailyAccountGroup?[r.promotionDailyAccountGroup]:[]));
}

export function accountVoucherBlocked(offer:Pick<VoucherOffer,'accountLimit'|'dailyAccountGroup'>,ownUses:number) {
  return !offer.dailyAccountGroup && (offer.accountLimit??0)>0 && ownUses >= offer.accountLimit!;
}
export async function ownVoucherUsage(db:Pick<Prisma.TransactionClient,'order'>,customerId:string, codes:readonly string[]) {
  if(!codes.length)return new Map<string,number>();
  const rows=await db.order.groupBy({by:['promotionCode'],where:{customerId,promotionCode:{in:[...codes]},...effectivePromotionUsage},_count:{_all:true}});
  return new Map(rows.flatMap(r=>r.promotionCode?[[r.promotionCode,r._count._all] as const]:[]));
}
export async function voucherAvailability(db:Pick<Prisma.TransactionClient,'order'>,customerId:string,offers:VoucherOffer[],now:Date){
  const [usage,own,groups]=await Promise.all([voucherUsage(db,offers),ownVoucherUsage(db,customerId,offers.map(p=>p.code)),dailyVoucherGroupsUsed(db,customerId,offers,now)]);
  return offers.map(p=>publicVoucherCard(p,usage.get(p.code)??0,own.get(p.code)??0,true,now,!!p.dailyAccountGroup&&groups.has(p.dailyAccountGroup)));
}
export async function voucherUsage(db: Pick<Prisma.TransactionClient, "order">, offers: Pick<VoucherOffer, "code" | "quantityLimit">[]) {
 const limited = offers.filter(p => p.quantityLimit > 0).map(p => p.code);
 const rows = limited.length ? await db.order.groupBy({
  by:["promotionCode"], where:{promotionCode:{in:limited}, ...effectivePromotionUsage}, _count:{_all:true},
 }) : [];
 return new Map(rows.map(row => [row.promotionCode, row._count._all]));
}

export type VoucherOffer = {
 code:string; kind:string; value:number; minimum:number; quantityLimit:number;
 active:boolean; startsAt:Date|null; endsAt:Date|null;dailyAccountGroup?:string|null; accountLimit?:number;
};
const days = 7 * 86_400_000;

/** Visibility does not grant eligibility for a specific basket. Checkout remains authoritative. */
export function publicVoucherCard(offer:VoucherOffer, used:number, ownUses:number|null, saved:boolean, now:Date, dailyBlocked=false){
 const status = offer.endsAt&&offer.endsAt<=now?'expired':!offer.active||!dailyVoucherConfigurationValid(offer)?'paused':offer.startsAt&&offer.startsAt>now?'scheduled':
  accountVoucherBlocked(offer,ownUses??0)?'used':!promotionQuotaAvailable(offer.quantityLimit,used)?'exhausted':dailyBlocked?'daily-limit':'available';
 const isNew=status==='available'&&!!offer.startsAt&&+now-+offer.startsAt<days;
 return {code:offer.code,kind:offer.kind,value:offer.value,minimum:offer.minimum,
  startsAt:offer.startsAt,endsAt:offer.endsAt,status,isNew,ownUses,saved,accountLimit:offer.dailyAccountGroup?0:offer.accountLimit??0,
  ...(offer.dailyAccountGroup?{dailyAccountLimited:true}:{}),
  ...(status==='daily-limit'?{dailyLimitResetsAt:vietnamVoucherDay(now).lt}:{})};
}

export function availablePublicVouchers<T extends VoucherOffer>(offers:T[], usage:ReadonlyMap<string|null, number>, now:Date) {
 return offers.filter(offer => publicVoucherCard(offer, usage.get(offer.code) ?? 0, null, false, now).status === 'available');
}
