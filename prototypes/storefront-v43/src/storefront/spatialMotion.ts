import { gsap } from 'gsap'
import { useSpatialMotion, type Direction, type FlightRect } from '../stores/spatialMotion'
import { decodeArtwork, freezeArtwork, withinBudget } from './motionArtwork'
import { detailMotionPreset, showroomTiming } from './motionTiming'
import { artworkFlight, artworkInset } from '../domain/flightGeometry'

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
export function createSpatialMotion(shell:HTMLElement, reduce:MediaQueryList) {
 const state=useSpatialMotion()
 const host=shell.querySelector<HTMLElement>('#spatial-ghost')!
 const header=shell.querySelector<HTMLElement>('#topbar')!
 let restoreSource: (()=>void)|null=null
 let restoreTarget: (()=>void)|null=null
 let ghost: HTMLElement|null=null
 let timeline: gsap.core.Animation|null=null
 let flightAnimation: Animation|null=null
 let sourceCrop:ReturnType<typeof artworkInset>=null
 let dimensions=''
 let originalFrame=''
 let run=0
 function cleanup(){
  run+=1
  timeline?.kill()
  timeline=null
  flightAnimation?.cancel()
  flightAnimation=null
  sourceCrop=null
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
 function windowBounds(){
  return {top:Math.max(0,header.getBoundingClientRect().bottom),left:0,right:innerWidth,bottom:innerHeight}
 }
 function capture(screen:Element,id:number,direction:Direction){
  cleanup()
  if(reduce.matches)return false
  const node=screen.querySelector<HTMLElement>(direction==='to-detail'?selector(id):detailSelector)
  if(!node)return false
  const img=imageIn(node)
  const imageSrc=sourceOf(node)
  const rect=frame(node)
  const crop=artworkInset(rect,windowBounds())
  if(!img?.complete||!img.naturalWidth||!crop||!new URL(imageSrc,location.href).pathname.toLowerCase().endsWith('.webp'))return false
  const frozen=freezeArtwork(img,node!==img?img:undefined)
  if(!frozen)return false
  dimensions=size()
  sourceCrop=crop
  originalFrame=node instanceof HTMLImageElement ? '' : img.getAttribute('style')??''
  ghost=document.createElement('div')
  ghost.className='spatial-ghost-art'
  if(crop.clipped)ghost.style.clipPath=crop.clip
  Object.assign(ghost.style,{left:rect.left+'px',top:rect.top+'px',width:rect.width+'px',height:rect.height+'px'})
  const copy=img.cloneNode() as HTMLImageElement
  copy.src=imageSrc
  copy.removeAttribute('id');copy.removeAttribute('srcset');copy.removeAttribute('loading')
  copy.alt=''
  if(node===img)copy.removeAttribute('style')
  else copy.classList.add('spatial-ghost-cropped')
  if(node!==img)frozen.classList.add('spatial-ghost-cropped')
  copy.style.display='none'
  ghost.append(copy,frozen)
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
  if(node)gsap.fromTo(node,{opacity:.4,scale:.985},{opacity:1,scale:1,duration:showroomTiming.detail.fallback/1000,ease:'power2.out',clearProps:'transform,opacity',overwrite:'auto'})
 }
 function arrive(screen:Element){
  const flight=state.flight
  if(!flight||!ghost||!sourceCrop||reduce.matches)return false
  const node=screen.querySelector<HTMLElement>(flight.direction==='to-detail'?detailSelector:selector(flight.productId))
  const img=node&&imageIn(node)
  const box=node&&frame(node)
  const initial=flight.sourceRect
  const clip=box&&artworkInset(box,windowBounds())
  const transform=box&&artworkFlight(initial,box)
  if(!node||!img||!box||!clip||!transform||sourceOf(node)!==flight.imageSrc||dimensions!==size()||
    (node instanceof HTMLImageElement?'':img.getAttribute('style')??'')!==originalFrame){
   cleanup();return false
  }
  restoreTarget=mute(node)
  const destinationDecoded=decodeArtwork(img)
  const token=run
  const shadow=flight.direction==='to-detail'?screen.querySelectorAll<HTMLElement>('.detail-stage :is(.shade,.detail-cast-shadow)'):[]
  const surface=flight.direction==='to-list'?screen.querySelector<HTMLElement>(':scope > .surface'):null
  const inside=flight.direction==='to-detail'?screen.querySelectorAll<HTMLElement>('.product-intro,.purchase'):[]
  const cue=detailMotionPreset(matchMedia(showroomTiming.compactQuery).matches)
  const frames: Keyframe[]=[{transform:'translate3d(0,0,0) scale(1)'},{transform}]
  if(sourceCrop.clipped||clip.clipped){frames[0].clipPath=sourceCrop.clip;frames[1].clipPath=clip.clip}
  ghost.dataset.flightMs=String(cue.flight)
  flightAnimation=ghost.animate(frames,{duration:cue.flight,easing:showroomTiming.ease.artwork,fill:'both'})
  void flightAnimation.finished.then(()=>{
   if(token!==run)return
   state.isTransitioning=false
   // The backdrop may continue after the artwork lands. Hold only for a genuinely late decode.
   void withinBudget(destinationDecoded,showroomTiming.detail.photoBudget,false)
    .then(()=>{if(token===run)cleanup()})
  },()=>{})
  const tl=gsap.timeline()
  timeline=tl
  if(surface)tl.fromTo(surface,{opacity:0},{opacity:1,duration:cue.flight*.72/1000,ease:'power2.out',clearProps:'opacity'},0)
  if(shadow.length){
   const opacity=Array.from(shadow,el=>Number(getComputedStyle(el).opacity))
   tl.fromTo(shadow,{opacity:0,scale:.85},
    {opacity:(index:number)=>opacity[index],scale:1,duration:.13,clearProps:'opacity,transform'},(cue.flight-130)/1000)
  }
  if(inside.length)tl.fromTo(inside,{opacity:0,y:8},{opacity:1,y:0,duration:cue.infoIn/1000,stagger:.035,clearProps:'opacity,transform'},.075)
  // Reverting an interrupted timeline must not leave hidden text or shadows.
  const previous=restoreTarget
  restoreTarget=()=>{previous?.();surface?.style.removeProperty('opacity');[...Array.from(shadow),...Array.from(inside)].forEach(el=>{
   el.style.removeProperty('transform');el.style.removeProperty('opacity')
  })}
  return true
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
  // The shelf owns the column sequence, including the first fold.
  tl.fromTo(nodes(screen,'.shelf-links'),{y:-16,opacity:0},
   {y:0,opacity:1,duration:.28,ease:'power3.out',clearProps:'transform,opacity'},0)
 }else{
  tl.fromTo(nodes(screen,'.home-fold .copy,.home-fold .showcase,.office-links .office-link'),
   {opacity:0,y:16},{opacity:1,y:0,duration:.29,stagger:.038,ease:'power3.out',clearProps:'transform,opacity'})
 }
 return tl
}
