import { notificationDestination } from '../../../../apps/storefront/src/utils/notificationDestination.ts'

type Target = ({ type:'order'; id:string } | { type:'group'; code:string } | {type:'offer'}) & {href:string}
export function notificationTarget(value:unknown):Target|null{
 const destination=notificationDestination(value)
 if(!destination)return null
 if(destination==='/deals')return {type:'offer',href:'#khuyen-mai'}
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
