import { animate, settleShowroomArt } from './productEntry.ts'

/** The side branch of wave(el, side) in Sites public/DOP-Mart.html. */
export const htmlProductWave = {duration:345,ease:'cubic-bezier(.48,.05,.46,.98)'} as const
export function htmlProductWaveFrames(fromRight = false) {
 const frames:Keyframe[]=[]
 for(let f=0;f<=24;f++){
  const progress=f/24
  const anchor=fromRight?'101%':'-1%'
  const points=[anchor+' -1%']
  for(let n=0;n<=48;n++){
   const u=n/48,axis=-1+u*102
   const edge=-18+progress*136+9*Math.sin((u-.5)*Math.PI*1.28+(progress-.5)*1.4)
   points.push(`${(fromRight?100-edge:edge).toFixed(2)}% ${axis}%`)
  }
  points.push(anchor+' 101%')
  frames.push({clipPath:'polygon('+points.join(',')+')'})
 }
 return frames
}
const previousFrames=htmlProductWaveFrames()
const nextFrames=htmlProductWaveFrames(true)

export function revealHtmlProduct(screen: HTMLElement, direction: number) {
 // Preserve the HTML wave exactly for Previous; mirror its geometry for Next.
 const fromRight=direction>0
 const reveal=animate(screen,fromRight?nextFrames:previousFrames,htmlProductWave.duration,0,htmlProductWave.ease)
 if(reveal){
  reveal.id='dop-mart-html-wave'
  // The curtain keeps the requested navigation direction. Only the art's
  // short settling move follows the fixed studio light, for both controls.
  const art=settleShowroomArt(screen.querySelector('.detail-stage .feature'),innerWidth<=560?8:13,285,24,.86)
  if(art)art.id='showroom-stage-settle'
 }
 return reveal
}
