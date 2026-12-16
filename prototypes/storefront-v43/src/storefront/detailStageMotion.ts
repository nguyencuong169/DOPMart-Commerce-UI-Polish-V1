import { gsap } from 'gsap'
import { detailWaveCurtain, type WaveEdge } from '../domain/detailWave'
import { detailMotionPreset, showroomTiming } from './motionTiming'
import { decodeArtwork, freezeArtwork } from './motionArtwork'
import { refreshStageContrast, usesLightStage } from './stageContrast'

type Entry = {
 edge:WaveEdge
 direction:number
 previousBackground?:string
 outgoing?:HTMLElement
 retire?:()=>void
 shared:boolean
 artwork?:HTMLImageElement
}
const pose='transform,opacity'
const sec=(ms:number)=>ms/1000
const all=(node:HTMLElement,selector:string)=>Array.from(node.querySelectorAll<HTMLElement>(selector))
const packSelector='.detail-stage .feature>.pack'
const pointerVars=['--stage-text-x','--stage-text-y','--stage-art-x','--stage-art-y','--stage-cast-x','--stage-cast-y']

export function createDetailStageMotion(reduce:MediaQueryList, sharedFlight:()=>boolean) {
 const compact=matchMedia(showroomTiming.compactQuery)
 const hover=matchMedia('(width > 800px) and (aspect-ratio > 11/10) and (hover:hover) and (pointer:fine)')
 let dispose:((holdPose:boolean)=>void)|undefined
 let pending:{delta:number;action:(delta:number)=>void}|undefined
 let busy=false
 function queue(direction:number,action:(delta:number)=>void){
  if(!busy)return false
  const delta=(pending?.delta??0)+direction
  pending=delta?{delta,action}:undefined
  return true
 }
 function deactivate(holdPose=false){
  pending=undefined
  const cleanup=dispose
  dispose=undefined
  cleanup?.(holdPose)
 }
 function enter(screen:HTMLElement,{edge,direction,previousBackground,outgoing,retire,shared,artwork}:Entry){
  deactivate()
  const studio=screen.querySelector<HTMLElement>('.detail-stage')
  const incoming=screen.querySelector<HTMLElement>(':scope > .surface')
  if(!studio||!incoming){retire?.();return}
  const stage=studio, surface=incoming
  const pack=stage.querySelector<HTMLElement>('.feature>.pack')
  const packImage=pack instanceof HTMLImageElement?pack:pack?.querySelector('img')
  if(!shared&&pack&&packImage&&!(packImage.complete&&packImage.naturalWidth)){
   const cropped=pack!==packImage
   const warm=artwork&&artwork.src===packImage.src?freezeArtwork(artwork,cropped?packImage:undefined):null
   if(warm){
    if(cropped){
     warm.className='stage-pack-bridge stage-pack-bridge-cropped'
     pack.append(warm)
    }else{
     warm.className='pack stage-pack-bridge stage-pack-bridge-absolute'
     pack.after(warm)
    }
    const visibility=packImage.style.visibility
    packImage.style.visibility='hidden'
    void decodeArtwork(packImage).then(()=>{
     packImage.style.visibility=visibility
     warm.remove()
    })
   }else{
    stage.dataset.stageArtPending=''
    void decodeArtwork(packImage).then(()=>{delete stage.dataset.stageArtPending})
   }
  }
  const timing=showroomTiming.detail
  const cue=detailMotionPreset(compact.matches)
  const wave=outgoing?cue.wave:cue.entryWave
  const reduced=sec(timing.reduced)
  screen.dataset.stageFromLight=String(usesLightStage(outgoing))
  screen.dataset.stageWaveMs=String(reduce.matches?timing.reduced:wave)
  refreshStageContrast(screen)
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
   delete screen.dataset.stageFromLight
   delete screen.dataset.stageMixed
   for(const el of animated){
    el.style.removeProperty('transform')
    el.style.removeProperty('opacity')
   }
   current?.remove()
   retire?.()
   screen.dispatchEvent(new Event('detail-stage-ready'))
   const next=pending
   pending=undefined
   if(next)queueMicrotask(()=>next.action(next.delta))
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
   show([surface],{opacity:0},{opacity:1,duration:reduced,ease:'power1.out'},0)
   show(all(screen,'.detail-stage,.product-intro,.purchase'),{opacity:0},{opacity:1,duration:reduced,ease:'power1.out'},0)
   if(outgoing)hide(all(outgoing,'.detail-stage,.product-intro,.purchase'),{opacity:0,duration:reduced,ease:'power1.in'})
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
    const timing={duration:wave,easing:showroomTiming.ease.curtain,fill:'both' as const}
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
   timeline.to({}, {duration:sec(wave)},0)
   if(outgoing){
    // Keep the physical pack on stage until the next one has already begun entering.
    const cross=sec(cue.oldDelay), old=sec(cue.oldOut)
    hide(all(outgoing,packSelector),{x:-direction*cue.oldDistance,y:4,scale:.99,opacity:0,duration:old,ease:'power1.in'},cross)
    depth(outgoing,'.detail-depth',[{opacity:1,transform:'translate3d(0,0,0)'},{opacity:0,transform:'translate3d(0,-10px,0)'}],
     {delay:cue.oldDelay,duration:cue.oldOut,easing:'cubic-bezier(.37,0,.63,1)'})
    hide(all(outgoing,'.detail-stage .shade,.detail-cast-shadow'),{x:-direction*cue.oldDistance,opacity:0,duration:old,ease:'power1.in'},cross)
    hide(all(outgoing,'.detail-amount'),{opacity:0,duration:old,ease:'power1.in'},cross)
    hide(all(outgoing,'.product-intro,.purchase'),{opacity:0,duration:old,ease:'power1.inOut'},sec(cue.infoDelay/2))
   }
   if(!shared){
    const start=sec(cue.packDelay), length=sec(cue.packIn)
    // The pack and physical shadows now start together; text and price follow once.
    const x=outgoing?direction*cue.packDistance:0
    const y=outgoing?5:18
    show(all(screen,packSelector),{x,y,scale:.98,opacity:0},
     {x:0,y:0,scale:1,opacity:1,duration:length,ease:'power3.out'},start)
    show(all(screen,'.detail-amount'),{opacity:0},{opacity:1,duration:length*.65,ease:'power2.out'},start+.04)
    const shadows=all(screen,'.detail-stage :is(.shade,.detail-cast-shadow)')
    const opacity=shadows.map(el=>Number(getComputedStyle(el).opacity))
    show(shadows,{x,scaleX:.85,opacity:0},{x:0,scaleX:1,opacity:(i:number)=>opacity[i],duration:length,ease:'power3.out'},start)
    show(all(screen,'.product-intro>*,.current-price,.purchase .variant-label,.purchase .sizes,.purchase-line'),
     {x:outgoing?direction*(compact.matches?5:9):0,y:8,opacity:0},{x:0,y:0,opacity:1,duration:sec(cue.infoIn),stagger:{amount:compact.matches?.065:.09},ease:'power2.out'},sec(cue.infoDelay))
   }
   depth(screen,'.detail-depth-ink',[{opacity:0,transform:'translate3d(0,-14px,0)'},{opacity:1,transform:'translate3d(0,0,0)'}],
    {delay:cue.posterDelay,duration:cue.posterIn,easing:showroomTiming.ease.poster})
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
