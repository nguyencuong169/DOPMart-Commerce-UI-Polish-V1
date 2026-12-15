export type Layer = 'dialog' | 'cart' | 'checkout' | 'payment' | 'orders' | 'order' | 'ads' | 'stores'
type Entry = { layer: Layer; parent?: Layer; depth: number; url: string; base: string }
export function createPanelHistory(){
 let active: Entry | null = null
 let resolveClose: (()=>void) | undefined
 let pending: Promise<void> | undefined
 function enter(layer:Layer, hash?:string){
  if (pending) return
  const base=active?.base ?? location.href
  const url=hash ? new URL('#'+hash,base).href : base
  if(active?.layer===layer && active.url === url)return
  const push=!active || (active.layer==='cart' && layer==='checkout') ||
   (active.layer==='checkout' && layer==='payment') ||
   (active.layer==='orders'&&layer==='order') || (active.layer==='stores'&&layer==='dialog')
  const depth=(active?.depth||0)+Number(push)
  const parent=push?active?.layer:active?.parent
  const entry: Entry={layer,depth,url,base,parent}
  history[push?'pushState':'replaceState']({...history.state,dopPanel:entry},'',url)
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
 return {enter,close,pop,get closing(){return pending},get current(){return active?.layer},get parent(){return active?.parent}}
}
