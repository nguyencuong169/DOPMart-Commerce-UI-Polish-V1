import { showroomApproach } from './motionTiming.ts'

const entryEase = 'cubic-bezier(.16,.76,.22,1)'
export const settledFrame = { opacity: 1, transform: 'none', filter: 'blur(0px)' }

export function animate(element: Element | null, frames: Keyframe[], duration: number, delay = 0,
 easing = entryEase, fill: FillMode = 'backwards') {
 if (!element?.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return
 return element.animate(frames, { duration, delay, easing, fill })
}

export function rise(element: Element | null, distance: string, delay: number, duration = 420, blur = 5) {
 return animate(element, [
  { opacity: 0, transform: 'translateY('+distance+')', filter: 'blur('+blur+'px)' },
  { opacity: 1, offset: .55 },
  settledFrame,
 ], duration, delay)
}

export function settleShowroomArt(element:Element|null,distance:number,duration:number,delay=0,opacity=0){
 return animate(element,[{opacity,...showroomApproach(distance)},{opacity:1,transform:'translate3d(0,0,0)'}],duration,delay)
}

/** Switch the pack and its floor together. Only the latest variant may move. */
export function settleDetailUnit(element: Element | null) {
 if(!element)return
 for(const effect of element.getAnimations()){
  if(effect.id==='showroom-unit-change')effect.cancel()
 }
 const effect=animate(element,[
  {opacity:.86,transform:'translate3d(0,7px,0)'},
  {opacity:1,transform:'translate3d(0,0,0)'},
 ],205)
 if(effect)effect.id='showroom-unit-change'
}

export function enterProduct(screen: Element) {
 rise(screen.querySelector('.product-intro'), '10px', 0, 260, 0)
 rise(screen.querySelector('.purchase'), '8px', 65, 280, 0)
 // Pack, reflection and physical shadow land together; no independent blur.
 const travel=innerWidth<=560?12:20
 settleShowroomArt(screen.querySelector('.detail-stage .feature'),travel,300,35)
 screen.querySelectorAll('.combo-lineup .part-image').forEach((part,index)=>
  settleShowroomArt(part,travel,300,35+index*38))
}

export const sitesSweep = {duration:465,ease:'cubic-bezier(.48,.05,.42,.98)'} as const

/** Sites V36 keyframes: retain the curve and sample points exactly. */
export function productSweepFrames(fromRight: boolean) {
 return Array.from({ length: 25 }, (_, index) => {
  const progress = index / 24
  const anchor = fromRight ? '102%' : '-2%'
  const points = Array.from({ length: 33 }, (_, point) => {
   const phase = point / 32
   const travel = -16 + progress * 132 + 9 * Math.sin((phase - .5) * Math.PI * 1.3 + progress)
   const edge = fromRight ? 100 - travel : travel
   return edge.toFixed(2) + '% ' + (-1 + phase * 102).toFixed(2) + '%'
  })
  return { clipPath: 'polygon(' + [anchor+' -1%', ...points, anchor+' 101%'].join(',') + ')' }
 })
}
const revealFrames=[productSweepFrames(false),productSweepFrames(true)]

/** Reveal the entire new scene in the direction of the pressed control. */
export function sweepProduct(screen: HTMLElement, direction: number) {
 const reveal = animate(screen, revealFrames[direction >= 0 ? 1 : 0], sitesSweep.duration, 0, sitesSweep.ease)
 if (reveal) reveal.id = 'sites-v36-product-sweep'
 const surface = screen.querySelector('.surface')
 // The wash makes the reveal legible even when adjacent items share a palette.
 animate(surface, [
  { filter: 'brightness(1.25) saturate(1.3)' },
  { filter: 'brightness(1.15) saturate(1.15)', offset: .36 },
  { filter: 'brightness(1) saturate(1)' },
 ], sitesSweep.duration, 0, sitesSweep.ease)
 return reveal
}
