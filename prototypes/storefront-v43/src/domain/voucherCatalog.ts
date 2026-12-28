export type VoucherStatus='used'|'available'|'scheduled'|'expired'|'paused'|'exhausted'|'archived'|'daily-limit'
export type VoucherCatalogOffer={
 id?:string;partnerStoreId?:string;issuerName?:string;
 code:string;kind:string|null;value:number|null;minimum:number|null;startsAt:string|null;endsAt:string|null;
 status:VoucherStatus;isNew:boolean;ownUses:number|null;saved:boolean;dailyAccountLimited?:boolean;dailyLimitResetsAt?:string
}
export const voucherKey=(o:VoucherCatalogOffer)=>o.partnerStoreId?'partner:'+o.id:'dop:'+o.code
export const voucherLabel=(o:VoucherCatalogOffer)=>o.code+(o.partnerStoreId?' · '+o.issuerName:'')
export const voucherExpired=(o:VoucherCatalogOffer,now=Date.now())=>!!o.endsAt&&Date.parse(o.endsAt)<=now
// Wake only at an expiry boundary, including when the tab has been idle.
export function watchVoucherExpiry(offers:VoucherCatalogOffer[],expire:(offer:VoucherCatalogOffer)=>void){
 let timer:ReturnType<typeof setTimeout>|undefined
 const pending=offers.filter(o=>o.status==='available'&&o.endsAt)
 function check(){
  const now=Date.now()
  let next=Infinity
  for(const o of pending){
   if(o.status!=='available')continue
   const end=Date.parse(o.endsAt!)
   if(end<=now)expire(o)
   else if(end<next)next=end
  }
  if(Number.isFinite(next))timer=setTimeout(check,Math.min(next-now+1,2147483647))
 }
 check()
 return ()=>clearTimeout(timer)
}
export type VoucherCatalog={partnerError?:boolean;signedIn:boolean;offers:VoucherCatalogOffer[]}
export const voucherFilters=[
 {id:'all',label:'Tất cả'}, {id:'available',label:'Đang có'}, {id:'new',label:'Mới'},
 {id:'unused',label:'Chưa dùng',personal:true}, {id:'used',label:'Đã dùng',personal:true},
] as const
export type VoucherFilter=(typeof voucherFilters)[number]['id']
export const voucherStatusLabel:Record<VoucherStatus,string>={
 used:'Đã dùng hết lượt của bạn',available:'Đang có',scheduled:'Chưa mở',expired:'Hết hạn',paused:'Tạm dừng',exhausted:'Hết lượt',archived:'Không còn phát hành','daily-limit':'Đã dùng mã khai trương hôm nay',
}
export const voucherUseLabel=(offer:VoucherCatalogOffer)=>offer.ownUses?'Dùng lại':'Dùng mã'
export function matchesVoucherFilter(offer:VoucherCatalogOffer,filter:VoucherFilter){
 switch(filter){
 case 'available':return offer.status==='available'
 case 'new':return offer.isNew
 case 'unused':return offer.ownUses===0
 case 'used':return offer.ownUses!==null&&offer.ownUses>0
 default:return true
 }
}
