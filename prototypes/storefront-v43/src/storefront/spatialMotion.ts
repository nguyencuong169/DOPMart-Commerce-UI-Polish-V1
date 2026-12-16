import { gsap } from 'gsap'
import { useSpatialMotion, type Direction, type FlightRect } from '../stores/spatialMotion'

const selector = (id:number) => `[data-act="detail"][data-id="${id}"] .main-pack .pack`
const detailSelector = '.detail-stage .feature > .pack'
const size = () => `${innerWidth}×${innerHeight}×${window.visualViewport?.scale ?? 1}`
const frame = (node:Element):FlightRect => {
 const {left,top,width,height}=node.getBoundingClientRect()
 return {left,top,width,height}
}
const imageIn = (node:Element) => node instanceof HTMLImageElement ? node : node.querySelector('img')
const sourceOf = (node:Element) => {
 const image=imageIn(node)
 return image?.currentSrc || image?.src || ''
}
const visible = ({left,top,width,height}:FlightRect,edge:number) =>
 [left,top,width,height].every(Number.isFinite) && width>3 && height>3 &&
 left>=-1 && left+width<=innerWidth+1 && top>=edge-2 && top+height<=innerHeight+1
const clamp = (n:number) => Math.min(1,Math.max(0,n))

export function createSpatialMotion(shell:HTMLElement, reduce:MediaQueryList) {
 const state=useSpatialMotion()
 const host=shell.querySelector<HTMLElement>('#spatial-ghost')!
 const header=shell.querySelector<HTMLElement>('#topbar')!
 let restoreSource: (()=>void)|null=null
 let restoreTarget: (()=>void)|null=null
 let ghost: HTMLElement|null=null
 let timeline: gsap.core.Animation|null=null
 let dimensions=''
 let originalFrame=''
 let run=0
 function cleanup(){
  run+=1
  timeline?.kill()
  timeline=null
  restoreSource?.()
  restoreTarget?.()
  restoreSource=restoreTarget=null
  ghost?.remove();ghost=null
  state.flight=null;state.isTransitioning=false
  shell.classList.remove('spatial-moving')
  shell.style.removeProperty('--spatial-underpaint')
 }
 function mute(node:HTMLElement){
  const old=node.style.visibility
  node.style.visibility='hidden'
  return () => {node.style.visibility=old}
 }
 function capture(screen:Element,id:number,direction:Direction){
  cleanup()
  if(reduce.matches)return false
  const node=screen.querySelector<HTMLElement>(direction==='to-detail'?selector(id):detailSelector)
  if(!node)return false
  const img=imageIn(node)
  const imageSrc=sourceOf(node)
  const rect=frame(node)
  if(!img?.naturalWidth||!new URL(imageSrc,location.href).pathname.toLowerCase().endsWith('.webp')||
     !visible(rect,header.getBoundingClientRect().bottom))return false
  dimensions=size()
  originalFrame=node instanceof HTMLImageElement ? '' : img.getAttribute('style')??''
  ghost=document.createElement('div')
  ghost.className='spatial-ghost-art'
  Object.assign(ghost.style,{left:rect.left+'px',top:rect.top+'px',width:rect.width+'px',height:rect.height+'px'})
  const copy=img.cloneNode() as HTMLImageElement
  copy.src=imageSrc
  copy.removeAttribute('id');copy.removeAttribute('srcset');copy.removeAttribute('loading')
  copy.alt=''
  if(node===img)copy.removeAttribute('style')
  else copy.classList.add('spatial-ghost-cropped')
  ghost.append(copy)
  host.append(ghost)
  restoreSource=mute(node)
  state.flight={productId:id,imageSrc,sourceRect:rect,direction}
  state.isTransitioning=true
  const currentSurface=screen.querySelector(':scope > .surface')
  if(currentSurface)shell.style.setProperty('--spatial-underpaint',getComputedStyle(currentSurface).background)
  shell.classList.add('spatial-moving')
  return true
 }
 function fade(screen:Element){
  if(reduce.matches)return
  const node=screen.querySelector<HTMLElement>(detailSelector)??screen.querySelector<HTMLElement>('.shelf-grid')
  if(node)gsap.fromTo(node,{opacity:.4,scale:.985},{opacity:1,scale:1,duration:.25,ease:'power2.out',clearProps:'transform,opacity',overwrite:'auto'})
 }
 function arrive(screen:Element){
  const flight=state.flight
  if(!flight||!ghost||reduce.matches)return
  const node=screen.querySelector<HTMLElement>(flight.direction==='to-detail'?detailSelector:selector(flight.productId))
  const img=node&&imageIn(node)
  const box=node&&frame(node)
  const initial=flight.sourceRect
  if(!node||!img||!box||sourceOf(node)!==flight.imageSrc||dimensions!==size()||
    !visible(box,header.getBoundingClientRect().bottom)||
    Math.abs((box.width/box.height)/(initial.width/initial.height)-1)>.12||
    (node instanceof HTMLImageElement?'':img.getAttribute('style')??'')!==originalFrame){
   cleanup();fade(screen);return
  }
  restoreTarget=mute(node)
  const token=run
  const shadow=flight.direction==='to-detail'?screen.querySelectorAll<HTMLElement>('.detail-stage :is(.shade,.detail-cast-shadow)'):[]
  const surface=screen.querySelector<HTMLElement>(':scope > .surface')
  const inside=flight.direction==='to-detail'?screen.querySelectorAll<HTMLElement>('.product-intro,.purchase'):[]
  const tl=gsap.timeline({onComplete:()=>{
   if(token!==run)return
   // A decoded source is already cached; wait briefly for the new element
   // if the browser has not yet painted it at the destination.
   if(img.complete&&img.naturalWidth){cleanup();return}
   Promise.race([img.decode().catch(()=>{}),new Promise(resolve=>setTimeout(resolve,100))])
    .then(()=>{if(token===run)cleanup()})
  }})
  timeline=tl
  tl.to(ghost,{x:box.left+box.width/2-initial.left-initial.width/2,
   y:box.top+box.height/2-initial.top-initial.height/2,scale:box.height/initial.height,
   duration:.45,ease:'power3.inOut'},0)
  if(surface)tl.fromTo(surface,{opacity:0},{opacity:1,duration:.38,ease:'power2.out',clearProps:'opacity'},0)
  if(shadow.length){
   const opacity=Array.from(shadow,el=>Number(getComputedStyle(el).opacity))
   tl.fromTo(shadow,{opacity:0,scale:.8},
    {opacity:(index:number)=>opacity[index],scale:1,duration:.25,clearProps:'opacity,transform'},.17)
  }
  if(inside.length)tl.fromTo(inside,{opacity:0,x:-12},{opacity:1,x:0,duration:.26,stagger:.05,clearProps:'opacity,transform'},.09)
  // Reverting an interrupted timeline must not leave hidden text or shadows.
  const previous=restoreTarget
  restoreTarget=()=>{previous?.();surface?.style.removeProperty('opacity');[...Array.from(shadow),...Array.from(inside)].forEach(el=>{
   el.style.removeProperty('transform');el.style.removeProperty('opacity')
  })}
 }
 function abort(){
  const wasMoving=Boolean(state.flight)
  cleanup()
  if(wasMoving){
   const page=shell.querySelector('#stage>.screen:last-child')
   if(page)fade(page)
  }
 }
 window.addEventListener('resize',abort,{passive:true})
 window.visualViewport?.addEventListener('resize',abort,{passive:true})
 reduce.addEventListener('change',abort)
 return {state,capture,arrive,cleanup,fade}
}

const nodes=(root:Element,selector:string)=>Array.from(root.querySelectorAll<HTMLElement>(selector))
export function leaveSpatialPage(screen:Element,from:'home'|'shelf'){
 const tl=gsap.timeline()
 if(from==='home'&&scrollY<innerHeight*.55){
  tl.to(nodes(screen,'.home-fold .copy'),{x:-40,opacity:0,duration:.25,ease:'power2.in'},0)
  tl.to(nodes(screen,'.home-fold .showcase'),{scale:1.12,y:-24,opacity:0,duration:.25,ease:'power2.in'},0)
  tl.to(nodes(screen,'.office-links .office-link'),{y:90,opacity:0,duration:.2,stagger:.04,ease:'power2.in'},0)
 }else{
  tl.to(nodes(screen,from==='shelf'?'.shelf-heading,.shelf-grid,.shelf-links':'.home-collections'),
   {opacity:0,y:-8,duration:.18,ease:'power2.in'},0)
 }
 return tl
}

export function enterSpatialPage(screen:Element,view:'home'|'shelf'){
 const tl=gsap.timeline()
 if(view==='shelf'){
  const grid=screen.querySelector('.shelf-grid')
  const all=nodes(screen,'.shelf-grid .shop-card')
  const group=all.filter(card=>{
   const box=card.getBoundingClientRect()
   return clamp(box.bottom/innerHeight)>0&&box.top<innerHeight
  })
  const columns=grid?Number(getComputedStyle(grid).getPropertyValue('--cols'))||4:4
  const count=Math.ceil(group.length/columns)
  tl.fromTo(nodes(screen,'.shelf-links'),{y:-16,opacity:0},
   {y:0,opacity:1,duration:.28,ease:'power3.out',clearProps:'transform,opacity'},0)
  if(group.length)tl.fromTo(group,{y:36,scale:.92,opacity:0},{y:0,scale:1,opacity:1,duration:.4,
   ease:'power3.out',stagger:{amount:.22,from:'start',grid:[count,columns]},clearProps:'transform,opacity'},0)
 }else{
  tl.fromTo(nodes(screen,'.home-fold .copy,.home-fold .showcase,.office-links .office-link'),
   {opacity:0,y:16},{opacity:1,y:0,duration:.29,stagger:.038,ease:'power3.out',clearProps:'transform,opacity'})
 }
 return tl
}
