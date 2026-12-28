export type VoucherStatus='available'|'scheduled'|'expired'|'paused'|'exhausted'|'archived'|'daily-limit'
export type VoucherCatalogOffer={
 code:string;kind:string|null;value:number|null;minimum:number|null;startsAt:string|null;endsAt:string|null;
 status:VoucherStatus;isNew:boolean;ownUses:number|null;saved:boolean;dailyAccountLimited?:boolean;dailyLimitResetsAt?:string
}
export type VoucherCatalog={signedIn:boolean;offers:VoucherCatalogOffer[]}
export const voucherFilters=[
 {id:'all',label:'Tất cả'}, {id:'available',label:'Đang có'}, {id:'new',label:'Mới'},
 {id:'unused',label:'Chưa dùng',personal:true}, {id:'used',label:'Đã dùng',personal:true},
] as const
export type VoucherFilter=(typeof voucherFilters)[number]['id']
export const voucherStatusLabel:Record<VoucherStatus,string>={
 available:'Đang có',scheduled:'Chưa mở',expired:'Hết hạn',paused:'Tạm dừng',exhausted:'Hết lượt',archived:'Không còn phát hành','daily-limit':'Đã dùng mã khai trương hôm nay',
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
