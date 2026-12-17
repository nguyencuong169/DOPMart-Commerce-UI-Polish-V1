import { animate, rise, settledFrame } from './productEntry.ts'

/** A separate opening act. Relative to the end of the shelf's exit. */
export const shelfDetailTiming = {
 title: { delay: 0, duration: 140 },
 wave: { delay: 35, duration: 300 },
 art: { delay: 105, duration: 330 },
 purchase: { delay: 235, duration: 275 },
} as const

/** One monotonic, shallow curved front rises from below; the right leads.
 * Each polygon has identical topology so WAAPI can interpolate smoothly. */
export function shelfBackdropFrames(): Keyframe[] {
 return Array.from({ length: 25 }, (_, frame) => {
  const progress = frame / 24
  const points = Array.from({ length: 49 }, (_, point) => {
   const u = point / 48
   const edge = 112 - 124 * progress + 7 * Math.cos(u * Math.PI) +
    1.5 * Math.sin(u * Math.PI * 2) * Math.sin(progress * Math.PI)
   return `${(-1 + 102 * u).toFixed(2)}% ${edge.toFixed(2)}%`
  })
  return { clipPath: 'polygon(-1% 112%, ' + points.join(', ') + ', 101% 112%)' }
 })
}
const waveFrames = shelfBackdropFrames()

/** Animate the material surface, never the whole section. The snapshot and
 * all effects are owned by this entry, including cancellation on Back. */
export function enterShelfDetail(screen: HTMLElement, oldPaint: string) {
 const effects: Animation[] = []
 const track = (effect: Animation | undefined, id: string) => {
  if (effect) { effect.id = id; effects.push(effect) }
  return effect
 }
 const surface = screen.querySelector<HTMLElement>('.surface')
 const underlay = document.createElement('div')
 underlay.className = 'detail-bg-current shelf-stage-underlay'
 underlay.setAttribute('aria-hidden', 'true')
 underlay.style.background = oldPaint
 surface?.before(underlay)
 screen.dataset.shelfReveal = ''
 const { title, wave, art, purchase } = shelfDetailTiming
 track(rise(screen.querySelector('.product-intro'), '6px', title.delay, title.duration, 0), 'shelf-detail-title')
 const curtain = track(animate(surface, waveFrames, wave.duration, wave.delay,
  'cubic-bezier(.46,.07,.44,.98)'), 'shelf-detail-background')
 const clearWave = () => {
  underlay.remove()
  delete screen.dataset.shelfReveal
  delete screen.dataset.stageFromLight
  delete screen.dataset.stageMixed
 }
 if (curtain) void curtain.finished.then(clearWave, clearWave)
 else clearWave()

 // The entire product system (pack, floor, reflection, shadow) moves once.
 // Start beneath the visible portrait, then decelerate directly into place.
 const tall = matchMedia('(max-width: 800px), (max-aspect-ratio: 11/10)').matches
 track(animate(screen.querySelector('.detail-stage .feature'), [
  { transform: `translate3d(0,${tall ? 36 : 48}vh,0)`, opacity: 0, filter: 'blur(7px)' },
  { offset: .45, opacity: 1, filter: 'blur(2px)' },
  settledFrame,
 ], art.duration, art.delay, 'cubic-bezier(.19,.72,.24,1)'), 'shelf-detail-art')
 // Secondary editorial layers never travel with the foreground pack.
 track(rise(screen.querySelector('.detail-depth'), '12px', 160, 255, 0), 'shelf-detail-depth')
 track(rise(screen.querySelector('.detail-amount'), '12px', 230, 235, 0), 'shelf-detail-amount')
 track(rise(screen.querySelector('.purchase'), '16px', purchase.delay, purchase.duration, 0), 'shelf-detail-purchase')
 track(rise(screen.querySelector('.detail-switcher'), '10px', 250, 220, 0), 'shelf-detail-controls')
 track(rise(screen.querySelector('.return-list-heading'), '6px', 65, 175, 0), 'shelf-detail-return')
 const preference = matchMedia('(prefers-reduced-motion: reduce)')
 const onPreference = () => { if (preference.matches) cancel() }
 function cancel() {
  preference.removeEventListener('change', onPreference)
  effects.forEach(effect => effect.cancel())
  clearWave()
 }
 preference.addEventListener('change', onPreference)
 const finished = Promise.allSettled(effects.map(effect => effect.finished)).then(result => {
  preference.removeEventListener('change', onPreference)
  return result
 })
 return { finished, cancel }
}
