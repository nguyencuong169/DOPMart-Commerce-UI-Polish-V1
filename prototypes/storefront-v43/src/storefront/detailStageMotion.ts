import { gsap } from 'gsap'
import { detailWaveCurtain, type WaveEdge } from '../domain/detailWave'

type Entry = {
 edge:WaveEdge
 direction:number
 previousBackground?:string
 outgoing?:HTMLElement
 retire?:()=>void
 shared:boolean
}
const pose='transform,opacity'
const duration=.68
const all=(node:HTMLElement,selector:string)=>Array.from(node.querySelectorAll<HTMLElement>(selector))
const packSelector='.detail-stage .feature>.pack'
const pointerVars=['--stage-text-x','--stage-text-y','--stage-art-x','--stage-art-y','--stage-cast-x','--stage-cast-y']

export function createDetailStageMotion(reduce:MediaQueryList, sharedFlight:()=>boolean) {
 const hover=matchMedia('(width > 800px) and (aspect-ratio > 11/10) and (hover:hover) and (pointer:fine)')
 let dispose:((holdPose:boolean)=>void)|undefined
 let pending:(()=>void)|undefined
 let busy=false
 function queue(action:()=>void){
  if(!busy)return false
  pending=action
  return true
 }
 function deactivate(holdPose=false){
  pending=undefined
  const cleanup=dispose
  dispose=undefined
  cleanup?.(holdPose)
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
  let curtain:HTMLElement|undefined
  let waveAnimations:Animation[]=[]
  const depthAnimations:Animation[]=[]
  const originalNext=surface.nextSibling
  busy=true
  let observer:ResizeObserver|undefined
  const timeline=gsap.timeline({paused:true,onComplete:finish})
  function finish(){
   if(!running)return
   running=false
   observer?.disconnect()
   observer=undefined
   busy=false
   if(curtain){
    screen.insertBefore(surface,originalNext)
    curtain.remove()
   }
   waveAnimations.forEach(animation=>animation.cancel())
   depthAnimations.forEach(animation=>animation.cancel())
   delete surface.dataset.bgWave
   delete screen.dataset.stageChoreography
   for(const el of animated){
    el.style.removeProperty('transform')
    el.style.removeProperty('opacity')
   }
   current?.remove()
   retire?.()
   screen.dispatchEvent(new Event('detail-stage-ready'))
   const next=pending
   pending=undefined
   if(next)queueMicrotask(next)
  }
  const track=(nodes:HTMLElement[])=>{nodes.forEach(el=>animated.add(el));return nodes}
  const show=(nodes:HTMLElement[],from:gsap.TweenVars,to:gsap.TweenVars,at:number)=>{
   if(nodes.length)timeline.fromTo(track(nodes),from,{...to,clearProps:pose},at)
  }
  const hide=(nodes:HTMLElement[],to:gsap.TweenVars,at=0)=>{
   if(nodes.length)timeline.to(track(nodes),to,at)
  }
  // Keep the oversized poster's slide/fade on compositor-friendly properties,
  // independent of the per-frame work for the other stage elements.
  function depth(node:HTMLElement,selector:string,frames:Keyframe[],timing:KeyframeAnimationOptions){
   for(const el of all(node,selector)){
    const animation=el.animate(frames,{...timing,fill:'both'})
    const now=document.timeline.currentTime
    if(typeof now==='number')animation.startTime=now
    depthAnimations.push(animation)
   }
  }
  if(reduce.matches){
   surface.dataset.bgWave='fade'
   show([surface],{opacity:0},{opacity:1,duration:.2,ease:'power1.out'},0)
   show(all(screen,'.detail-stage,.product-intro,.purchase'),{opacity:0},{opacity:1,duration:.2,ease:'power1.out'},0)
   if(outgoing)hide(all(outgoing,'.detail-stage,.product-intro,.purchase'),{opacity:0,duration:.2,ease:'power1.in'})
  }else{
   surface.dataset.bgWave=edge
   screen.dataset.stageChoreography=''
   curtain=document.createElement('div')
   curtain.className='detail-curtain'
   curtain.setAttribute('aria-hidden','true')
   surface.before(curtain)
   curtain.append(surface)
   const scene=curtain
   const translate=(axis:string,value:number)=>axis==='X'
    ? `translate3d(${value}px,0,0)` : `translate3d(0,${value}px,0)`
   function prepare(){
    const {path,axis,offset}=detailWaveCurtain(scene.clientWidth,scene.clientHeight,edge)
    scene.style.clipPath=`path("${path}")`
    const time=waveAnimations[0]?.currentTime
    waveAnimations.forEach(animation=>animation.cancel())
    const timing={duration:duration*1000,easing:'cubic-bezier(.52,.08,.24,1)',fill:'both' as const}
    waveAnimations=[[scene,offset],[surface,-offset]].map(([el,start])=>
     (el as HTMLElement).animate([{transform:translate(axis,start as number)},{transform:translate(axis,0)}],timing))
    // One origin keeps the paint still inside the moving aperture.
    const now=document.timeline.currentTime
    if(typeof now==='number')waveAnimations.forEach(animation=>{animation.startTime=now-(typeof time==='number'?time:0)})
   }
   prepare()
   if(typeof ResizeObserver!=='undefined'){
    let width=scene.clientWidth,height=scene.clientHeight
    observer=new ResizeObserver(()=>{
     if(scene.clientWidth===width&&scene.clientHeight===height)return
     width=scene.clientWidth;height=scene.clientHeight
     prepare()
    })
    observer.observe(scene)
   }
   // Keep the previous surface mounted until the directional curtain covers it.
   timeline.to({}, {duration},0)
   if(outgoing){
    hide(all(outgoing,packSelector),{x:-direction*12,y:28,scale:.94,opacity:0,duration:.22,ease:'power2.in'})
    depth(outgoing,'.detail-depth',[{opacity:1,transform:'translate3d(0,0,0)'},{opacity:0,transform:'translate3d(0,-12px,0)'}],
     {duration:260,easing:'cubic-bezier(.37,0,.63,1)'})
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
   depth(screen,'.detail-depth-ink',[{opacity:0,transform:'translate3d(0,-20px,0)'},{opacity:1,transform:'translate3d(0,0,0)'}],
    {delay:200,duration:460,easing:'cubic-bezier(.39,.575,.565,1)'})
  }
  const motion={x:0,y:0}
  function paintPointer(){
   const values=[-motion.x*8,-motion.y*8,motion.x*4,motion.y*4,motion.x*3,motion.y*3]
   for(let i=0;i<pointerVars.length;i++)stage.style.setProperty(pointerVars[i],values[i]+'px')
  }
  let pointerFrame=0
  let bounds:DOMRect|undefined
  const queuePointerPaint=()=>{
   if(pointerFrame)return
   pointerFrame=requestAnimationFrame(()=>{pointerFrame=0;paintPointer()})
  }
  const options={duration:.6,ease:'power2.out',onUpdate:queuePointerPaint}
  let x:ReturnType<typeof gsap.quickTo>|undefined, y:ReturnType<typeof gsap.quickTo>|undefined
  const reset=(holdPose=false)=>{
   x?.tween.kill();y?.tween.kill();x=y=undefined
   if(pointerFrame)cancelAnimationFrame(pointerFrame)
   pointerFrame=0
   bounds=undefined
   motion.x=motion.y=0
   if(!holdPose)for(const name of pointerVars)stage.style.removeProperty(name)
  }
  const clamp=(n:number)=>Math.max(-1,Math.min(n,1))
  function move(event:PointerEvent){
   if(running||sharedFlight()||reduce.matches||!hover.matches||event.pointerType!=='mouse')return
   const box=bounds??=stage.getBoundingClientRect()
   if(!box.width||!box.height)return
   x??=gsap.quickTo(motion,'x',options)
   y??=gsap.quickTo(motion,'y',options)
   x(clamp((event.clientX-box.left)/box.width*2-1))
   y(clamp((event.clientY-box.top)/box.height*2-1))
  }
  const invalidate=()=>{bounds=undefined}
  const leave=()=>{invalidate();x?.(0);y?.(0)}
  const preferences=()=>{reset();if(reduce.matches&&running)settle()}
  function settle(){
   // Promote the newest backdrop before starting a new wave or measuring a
   // shared element. No lingering clip paths, outgoing screens, or tweens.
   timeline.kill()
   finish()
  }
  stage.addEventListener('pointermove',move,{passive:true})
  stage.addEventListener('pointerleave',leave,{passive:true})
  window.addEventListener('resize',invalidate,{passive:true})
  window.addEventListener('scroll',invalidate,{passive:true})
  reduce.addEventListener('change',preferences)
  hover.addEventListener('change',preferences)
  dispose=holdPose=>{
   settle()
   reset(holdPose)
   stage.removeEventListener('pointermove',move)
   stage.removeEventListener('pointerleave',leave)
   window.removeEventListener('resize',invalidate)
   window.removeEventListener('scroll',invalidate)
   reduce.removeEventListener('change',preferences)
   hover.removeEventListener('change',preferences)
  }
  timeline.play()
 }
 return {enter,deactivate,queue}
}
