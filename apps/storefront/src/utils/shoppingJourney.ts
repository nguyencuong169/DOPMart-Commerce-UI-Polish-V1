import { sellerOrderNotificationId } from './notificationDestination';
export interface JourneyRoute {name?:unknown;fullPath:string}
export interface BrowseOrigin {path:string;top:number;kind:'catalog'|'deals'}
const isBrowse=(route:JourneyRoute)=>route.name==='catalog'||route.name==='deals';
/** Only successful departures from a browse route create a resume destination. */
export function captureBrowseOrigin(previous:BrowseOrigin|null,from:JourneyRoute,to:JourneyRoute,scrollTop:number):BrowseOrigin|null{
  if(isBrowse(from)&&!isBrowse(to)){
    return {path:from.fullPath,top:Math.max(0,Math.round(scrollTop)||0),kind:from.name as BrowseOrigin['kind']};
  }
  if(from.name==='storefront'&&!isBrowse(to))return null;
  return previous;
}
export function browseReturnPath(origin:BrowseOrigin|null){return origin?.path??'/products';}
export function resumeBrowseScroll(origin:BrowseOrigin|null,from:JourneyRoute,to:JourneyRoute):number|null{
  return origin&&['pdp','cart','checkout','orders','login','register'].includes(String(from.name))&&to.fullPath===origin.path?origin.top:null;
}
/** Explicit internal destinations only; never accept external or unknown redirect URLs. */
export function isSafeJourneyRedirect(path:unknown,v1=true):path is string{
  return typeof path==='string'&&(
    path==='/my-store' || sellerOrderNotificationId(path)!==null ||
    (v1 && /^\/(?:account\/prepaid|partner-stores|community)(?:[?#]|$)/.test(path)) ||
    /^\/(?:products|product|deals|account|orders|checkout|cart|group-start|group-orders|prepaid|rao-vat)?(?:[?#]|$)/.test(path) ||
    /^\/group-order\/[A-Za-z0-9_-]{1,200}(?:[?#]|$)/.test(path)
  );
}
