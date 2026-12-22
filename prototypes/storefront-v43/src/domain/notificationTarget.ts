import { classifiedDestination, notificationDestination, sellerOrderNotificationId, type ClassifiedDestination } from '../../../../apps/storefront/src/utils/notificationDestination.ts'

type Target = ({ type:'order'; id:string } | { type:'group'; code:string } | {type:'offer'} | {type:'ads'; focus?:ClassifiedDestination} | {type:'seller';id:string}) & {href:string}
export function notificationTarget(value:unknown):Target|null{
 const destination=notificationDestination(value)
 if(!destination)return null
 const sellerId=sellerOrderNotificationId(destination)
 if(sellerId)return {type:'seller',id:sellerId,href:'#gian-hang-cua-toi?order='+sellerId}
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
