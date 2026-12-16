import { gsap } from 'gsap'
import { detailWavePath, type WaveEdge } from '../domain/detailWave'

type Entry = {
 edge:WaveEdge
 direction:number
 previousBackground?:string
 outgoing?:HTMLElement
 retire?:()=>void
 shared:boolean
}
const pose='transform,opacity'
const all=(node:HTMLElement,selector:string)=>Array.from(node.querySelectorAll<HTMLElement>(selector))
const packSelector='.detail-stage .feature>.pack'
const pointerVars=['--stage-text-x','--stage-text-y','--stage-art-x','--stage-art-y','--stage-cast-x','--stage-cast-y']

export function createDetailStageMotion(reduce:MediaQueryList, sharedFlight:()=>boolean) {
 const hover=matchMedia('(width > 800px) and (aspect-ratio > 11/10) and (hover:hover) and (pointer:fine)')
 let dispose:(()=>void)|undefined
 function deactivate(){
  const cleanup=dispose
  dispose=undefined
  cleanup?.()
 }
 function enter(screen:HTMLElement,{edge,direction,previousBackground,outgoing,retire,shared}:Entry){
  deactivate()
  const studio=screen.querySelector<HTMLElement>('.detail-stage')
  const incoming=screen.querySelector<HTMLElement>(':scope > .surface')
  if(!studio||!incoming){retire?.();return}
  const stage=studio, surface=incoming
  const current=previousBackground&&!outgoing?document.createElement('div'):null
  if(current){
   current.className='detail-bg-current'
   current.setAttribute('aria-hidden','true')
   current.style.background=previousBackground!
   surface.before(current)
  }
  if(outgoing)outgoing.dataset.stageOutgoing=''
  const animated=new Set<HTMLElement>()
  let running=true
  let observer:ResizeObserver|undefined
  const timeline=gsap.timeline({paused:true,onComplete:finish})
  function finish(){
   if(!running)return
   running=false
   observer?.disconnect()
   observer=undefined
   surface.style.removeProperty('clip-path')
   delete surface.dataset.bgWave
   delete screen.dataset.stageChoreography
   for(const el of animated){
    el.style.removeProperty('transform')
    el.style.removeProperty('opacity')
   }
   current?.remove()
   retire?.()
  }
  const track=(nodes:HTMLElement[])=>{nodes.forEach(el=>animated.add(el));return nodes}
  const show=(nodes:HTMLElement[],from:gsap.TweenVars,to:gsap.TweenVars,at:number)=>{
   if(nodes.length)timeline.fromTo(track(nodes),from,{...to,clearProps:pose},at)
  }
  const hide=(nodes:HTMLElement[],to:gsap.TweenVars,at=0)=>{
   if(nodes.length)timeline.to(track(nodes),to,at)
  }
  if(reduce.matches){
   surface.dataset.bgWave='fade'
   show([surface],{opacity:0},{opacity:1,duration:.2,ease:'power1.out'},0)
   show(all(screen,'.detail-stage,.product-intro,.purchase'),{opacity:0},{opacity:1,duration:.2,ease:'power1.out'},0)
   if(outgoing)hide(all(outgoing,'.detail-stage,.product-intro,.purchase'),{opacity:0,duration:.2,ease:'power1.in'})
  }else{
   surface.dataset.bgWave=edge
   screen.dataset.stageChoreography=''
   const wave={progress:0}
   let w=surface.clientWidth,h=surface.clientHeight
   const paint=()=>{surface.style.clipPath=`path("${detailWavePath(w,h,edge,wave.progress)}")`}
   paint()
   if(typeof ResizeObserver!=='undefined'){
    observer=new ResizeObserver(()=>{w=surface.clientWidth;h=surface.clientHeight;paint()})
    observer.observe(surface)
   }
   timeline.to(wave,{progress:1,duration:.68,ease:'power3.inOut',onUpdate:paint},0)
   if(outgoing){
    hide(all(outgoing,packSelector),{x:-direction*12,y:28,scale:.94,opacity:0,duration:.22,ease:'power2.in'})
    hide(all(outgoing,'.detail-depth'),{y:-26,opacity:0,duration:.2,ease:'power2.in'})
    hide(all(outgoing,'.detail-cast-shadow'),{scaleX:.6,opacity:0,duration:.18,ease:'power2.in'})
    hide(all(outgoing,'.detail-stage .shade,.detail-amount,.product-intro,.purchase'),{opacity:0,duration:.19,ease:'power2.in'})
   }
   if(!shared){
    // Product and existing List flight never compete for the same transforms.
    show(all(screen,packSelector),{y:72,scale:.9,rotation:-direction*3,opacity:0},
     {y:0,scale:1,rotation:0,opacity:1,duration:.56,ease:'power3.out'},.14)
    show(all(screen,'.detail-amount'),{opacity:0},{opacity:1,duration:.28,ease:'power2.out'},.26)
    const shadows=all(screen,'.detail-stage :is(.shade,.detail-cast-shadow)')
    const opacity=shadows.map(el=>Number(getComputedStyle(el).opacity))
    show(shadows,{scaleX:.45,opacity:0},{scaleX:1,opacity:(i:number)=>opacity[i],duration:.45,ease:'power3.out'},.24)
    show(all(screen,'.product-intro>*,.current-price,.purchase .variant-label,.purchase .sizes,.purchase-line'),
     {y:18,opacity:0},{y:0,opacity:1,duration:.42,stagger:{amount:.12},ease:'power2.out'},.22)
   }
   show(all(screen,'.detail-depth-ink>span'),{y:-48,opacity:0,scale:1.04},
    {y:0,opacity:1,scale:1,stagger:.06,duration:.52,ease:'power3.out'},.28)
  }
  const motion={x:0,y:0}
  function paintPointer(){
   const values=[-motion.x*8,-motion.y*8,motion.x*4,motion.y*4,motion.x*3,motion.y*3]
   for(let i=0;i<pointerVars.length;i++)stage.style.setProperty(pointerVars[i],values[i]+'px')
  }
  const options={duration:.6,ease:'power2.out',onUpdate:paintPointer}
  let x:ReturnType<typeof gsap.quickTo>|undefined, y:ReturnType<typeof gsap.quickTo>|undefined
  const reset=()=>{
   x?.tween.kill();y?.tween.kill();x=y=undefined
   motion.x=motion.y=0
   for(const name of pointerVars)stage.style.removeProperty(name)
  }
  const clamp=(n:number)=>Math.max(-1,Math.min(n,1))
  function move(event:PointerEvent){
   if(running||sharedFlight()||reduce.matches||!hover.matches||event.pointerType!=='mouse')return
   const box=stage.getBoundingClientRect()
   if(!box.width||!box.height)return
   x??=gsap.quickTo(motion,'x',options)
   y??=gsap.quickTo(motion,'y',options)
   x(clamp((event.clientX-box.left)/box.width*2-1))
   y(clamp((event.clientY-box.top)/box.height*2-1))
  }
  const leave=()=>{x?.(0);y?.(0)}
  const preferences=()=>{reset();if(reduce.matches&&running)settle()}
  function settle(){
   // Promote the newest backdrop before starting a new wave or measuring a
   // shared element. No lingering clip paths, outgoing screens, or tweens.
   timeline.kill()
   finish()
  }
  stage.addEventListener('pointermove',move,{passive:true})
  stage.addEventListener('pointerleave',leave,{passive:true})
  reduce.addEventListener('change',preferences)
  hover.addEventListener('change',preferences)
  dispose=()=>{
   settle()
   reset()
   stage.removeEventListener('pointermove',move)
   stage.removeEventListener('pointerleave',leave)
   reduce.removeEventListener('change',preferences)
   hover.removeEventListener('change',preferences)
  }
  timeline.play()
 }
 return {enter,deactivate}
}
