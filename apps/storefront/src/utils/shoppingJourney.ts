export interface JourneyRoute {name?:unknown;fullPath:string}
export interface BrowseOrigin {path:string;top:number;kind:'catalog'|'deals'|'home'}
const isBrowse=(route:JourneyRoute)=>route.name==='catalog'||route.name==='storefront'||route.name==='deals';
/** Only successful departures from a browse route create a resume destination. */
export function captureBrowseOrigin(previous:BrowseOrigin|null,from:JourneyRoute,to:JourneyRoute,scrollTop:number):BrowseOrigin|null{
  if(isBrowse(from)&&!isBrowse(to)){
    return {path:from.fullPath,top:Math.max(0,Math.round(scrollTop)||0),kind:from.name==='deals'?'deals':from.name==='storefront'?'home':'catalog'};
  }
  return previous;
}
export function browseReturnPath(origin:BrowseOrigin|null){return origin?.path??'/products';}
export function resumeBrowseScroll(origin:BrowseOrigin|null,from:JourneyRoute,to:JourneyRoute):number|null{
  return origin&&['pdp','cart','checkout','orders','login'].includes(String(from.name))&&to.fullPath===origin.path?origin.top:null;
}
/** Group invitations contain the API's 32-byte base64url token. Never decode a path separator. */
export function isGroupInviteRedirect(path:unknown):path is string {
  if (typeof path !== 'string' || /[\\\x00-\x1f\x7f]/.test(path)) return false;
  return /^\/group-order\/[A-Za-z0-9_-]{43}$/.test(path.split(/[?#]/,1)[0]);
}
/** Explicit internal destinations only; never accept external or unknown redirect URLs. */
export function isSafeJourneyRedirect(path:unknown):path is string{
  return isGroupInviteRedirect(path) || (typeof path==='string'&&/^\/(?:products|product|deals|account|orders|checkout|cart)?(?:[?#]|$)/.test(path));
}
