import { promotionQuotaAvailable } from './commerce-domain.ts';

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
