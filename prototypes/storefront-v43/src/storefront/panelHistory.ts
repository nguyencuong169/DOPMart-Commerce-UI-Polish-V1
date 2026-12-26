import { customerSections, taskRoutes } from './routes.ts'
export type Layer = 'dialog' | 'cart' | 'checkout' | 'payment' | 'orders' | 'order' | 'account' | 'vouchers' | 'groupHome' | 'groupHistory' | 'rebuy' | 'ads' | 'stores' | 'prepaid'
const isPrepaidHash=(hash:string)=>/^#?\/?(?:the-tra-truoc|nhan-the)(?:\?|$)/.test(hash)
const isSellerHash=(hash:string)=>/^#?\/?gian-hang-cua-toi(?:\?|$)/.test(hash)
type Entry = { layer: Layer; parent?: Layer; depth: number; url: string; base: string }
// Same-document Back/Forward has no standard delta in PopStateEvent. Keep
// a position on app entries so cancelling a draft exit can restore the
// original entry, not push a duplicate or delete the Forward destination.
export function writeStorefrontHistory(state: object | null, title: string, url?: string | URL | null, push = false) {
 const here = history.state?.dopPosition
 const dopPosition = (Number.isSafeInteger(here) ? here : 0) + Number(push)
 const next = {...state,dopPosition}
 if(push)history.pushState(next,title,url)
 else history.replaceState(next,title,url)
}
export function createPanelHistory(){
 let active: Entry | null = null
 let resolveClose: (()=>void) | undefined
 let pending: Promise<void> | undefined
 // Resume only a purchase chain this tab actually created, not a bare hash link.
 function restorePurchase(){
  const entry=history.state?.dopPanel as Entry | undefined
  if(!entry || entry.url!==location.href || !Number.isSafeInteger(entry.depth) || entry.depth<1)return
  if(entry.layer==='checkout' ? entry.parent!=='cart'||entry.depth<2 :
     entry.layer==='payment' ? entry.parent!=='checkout'||entry.depth<3 : entry.layer!=='cart')return
  if(typeof entry.base!=='string')return
  const base=new URL(entry.base,location.href)
  const current=new URL(location.href)
  if(base.origin!==current.origin||base.pathname!==current.pathname||base.search!==current.search||
     /^#(?:gio-hang|nhan-hang|thanh-toan)(?:[/?]|$)/.test(base.hash))return
  active=entry
  return {layer:entry.layer,base}
 }
 function restoreRoom(){
  const entry=history.state?.dopPanel as Entry | undefined
  if(entry?.layer!=='dialog'||entry.url!==location.href||!/^#tham-gia\/[A-Za-z0-9_-]+$/.test(location.hash)||
     !Number.isSafeInteger(entry.depth)||entry.depth<1||typeof entry.base!=='string')return false
  const base=new URL(entry.base,location.href)
  if(base.origin!==location.origin||base.pathname!==location.pathname||base.search!==location.search)return false
  active=entry
  return true
 }
 // Restore an existing native task entry on reload, never invent a parent for a cold link.
 function restoreTask(){
  const entry=history.state?.dopPanel as Entry|undefined
  if(!entry||entry.url!==location.href||!Number.isSafeInteger(entry.depth)||entry.depth<1||
     entry.depth>32||typeof entry.base!=='string')return false
  const hash=location.hash.slice(1).split('?')[0]
  const valid=entry.layer==='prepaid'?isPrepaidHash(hash):entry.layer==='account'?customerSections.some(section=>section.id!=='orders'&&section.slug===hash):
   entry.layer==='rebuy'?/^don-hang\/[A-Za-z0-9_-]{1,100}\/mua-lai$/.test(hash):
   entry.layer==='order'?/^don-hang\/[A-Za-z0-9_-]{1,100}(?:\/mua-lai)?$/.test(hash):
   (['orders','ads','stores'] as const)
    .some(layer=>entry.layer===layer&&taskRoutes[layer]===hash)
  if(!valid||entry.parent&&entry.depth<2)return false
  try{
   const base=new URL(entry.base,location.href), current=new URL(location.href)
   if(base.origin!==current.origin||base.pathname!==current.pathname||base.search!==current.search)return false
   // Older builds pushed a seller link on top of itself; that is not a valid base.
   if(entry.layer==='account'&&isSellerHash(current.hash)&&isSellerHash(base.hash))return false
   if(entry.layer==='prepaid'&&isPrepaidHash(base.hash))return false
  }catch{return false}
  active=entry
  return true
 }
 function enter(layer:Layer, hash?:string){
  if (pending) return
  // A cold seller link already has the drawer hash, but no page underneath it.
  // Keep the order deep link in the new panel entry and the real search in the base.
  if(!active&&hash&&((layer==='account'&&isSellerHash(hash)&&isSellerHash(location.hash))||
   (layer==='prepaid'&&isPrepaidHash(location.hash))))
   writeStorefrontHistory({},'','#trang-chu')
  const base=active?.base ?? location.href
  const url=hash ? new URL('#'+hash,base).href : base
  if(active?.layer===layer && active.url === url)return
  const push=!active || (active.layer==='cart' && layer==='checkout') ||
   (active.layer==='checkout' && layer==='payment') ||
   (active.layer==='account'&&['orders','order','rebuy','prepaid'].includes(layer)) ||
   (active.layer==='prepaid'&&layer==='prepaid'&&active.url!==url) ||
   (active.layer==='prepaid'&&layer==='order') ||
   (active.layer==='account'&&layer==='account'&&active.url!==url) ||
   (active.layer==='order'&&layer==='rebuy') ||
   (active.layer==='orders'&&layer==='order') || (active.layer==='stores'&&layer==='dialog')
  const depth=(active?.depth||0)+Number(push)
  const parent=push?active?.layer:active?.parent
  const entry: Entry={layer,depth,url,base,parent}
  writeStorefrontHistory({...history.state,dopPanel:entry},'',url,push)
  active=entry
 }
 function close(){
  if(!active)return pending
  const depth=active.depth
  active=null
  pending=new Promise<void>(resolve=>{resolveClose=resolve})
  history.go(-depth)
  return pending
 }
 function pop(handlers:Record<Layer|'close',()=>void>){
  if(resolveClose){
   const done=resolveClose
   pending=resolveClose=undefined
   done()
   return true
  }
  const old=active
  const next=history.state?.dopPanel as Entry | undefined
  active=next?.url===location.href?next:null
  if(next && next.url===location.href){
   handlers[next.layer]()
   return true
  }
  if(old){
   handlers.close()
   return old.url===location.href
  }
  return false
 }
 return {enter,close,pop,restorePurchase,restoreRoom,restoreTask,detach:()=>{active=null},get closing(){return pending},get current(){return active?.layer},get parent(){return active?.parent}}
}
