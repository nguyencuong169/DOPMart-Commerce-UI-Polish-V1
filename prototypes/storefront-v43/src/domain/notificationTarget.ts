import { voucherWalletDestination, classifiedDestination, notificationDestination, prepaidDestination, sellerOrderNotificationId, type ClassifiedDestination } from '../../../../apps/storefront/src/utils/notificationDestination.ts'

export type PrepaidFocus = {purchaseId:string; cardId?:never} | {cardId:string; purchaseId?:never}
export function prepaidFocusFromSearch(query:string|undefined):PrepaidFocus|null{
 const target=prepaidDestination('/prepaid?'+(query??''))
 if(!target)return null
 return target.kind==='purchase'?{purchaseId:target.id}:{cardId:target.id}
}
export function walletFocusFromSearch(query?:string){
 if(!query||!voucherWalletDestination('/account?tab=vouchers&'+query))return null
 return new URLSearchParams(query).get('partnerVoucher')
}
type Target = ({type:'wallet';focus:string|null} | { type:'order'; id:string } | { type:'group'; code:string } | {type:'offer'} | {type:'ads'; focus?:ClassifiedDestination} | {type:'seller';id:string} | {type:'prepaid';focus?:PrepaidFocus}) & {href:string}
export function notificationTarget(value:unknown):Target|null{
 const destination=notificationDestination(value)
 if(!destination)return null
 const sellerId=sellerOrderNotificationId(destination)
 if(sellerId)return {type:'seller',id:sellerId,href:'#gian-hang-cua-toi?order='+sellerId}
 if(destination==='/prepaid')return {type:'prepaid',href:'#the-tra-truoc'}
 if(destination.startsWith('/prepaid?')){
  const focus=prepaidFocusFromSearch(destination.slice('/prepaid?'.length))
  if(!focus)return null
  return {type:'prepaid',href:destination.replace('/prepaid','#the-tra-truoc'),focus}
 }
 if(voucherWalletDestination(destination)){
  const focus=walletFocusFromSearch(destination.split('&')[1])
  return {type:'wallet',focus,href:'#vi-voucher'+(focus?'?partnerVoucher='+focus:'')}
 }
 if(destination==='/deals')return {type:'offer',href:'#khuyen-mai'}
 if(destination==='/rao-vat')return {type:'ads',href:'#rao-vat'}
 const focus=classifiedDestination(destination)
 if(focus)return {type:'ads',href:destination.replace('/rao-vat','#rao-vat'),focus}
 if(destination.startsWith('/group-order/')){
  const code=destination.slice('/group-order/'.length)
  return {type:'group',code,href:'#tham-gia/'+code}
 }
 const encoded=new URLSearchParams(destination.split('?')[1]).get('order')
 if(!encoded)return null
 // Order IDs are already restricted by notificationDestination; keep the
 // native history representation used by V43's existing order detail.
 return {type:'order',id:encoded,href:'#don-hang/'+encoded}
}
