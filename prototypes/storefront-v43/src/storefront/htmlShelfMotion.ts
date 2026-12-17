import { animate, rise, settledFrame } from './productEntry.ts'
import { decodeArtwork } from './motionArtwork.ts'

/** Port of startShelf() and the shelf branch of leave() from DOP-Mart.htm.
 * The sample groups by four DOM slots even when the mobile grid has two columns.
 */
export function shelfEntryTiming(index: number, columns = 4) {
 // Widen the wave without stretching its duration. The narrow reference
 // keeps its original four-slot timing even when it renders fewer columns.
 const column = (index % columns) * 3 / (columns - 1)
 const afterFirstRow = index >= columns
 return {
  distance: -(40 + column * 18),
  artDelay: (3 - column) * 35 + (afterFirstRow ? 80 : 0),
  titleDelay: 380 + column * 22 + (afterFirstRow ? 50 : 0),
 }
}

export const shelfExitDuration = 450
export const shelfDropDuration = 290
export const shelfExitDelay = (index: number, columns = 4) =>
 (index < columns ? 95 : 0) + (3 - (index % columns) * 3 / (columns - 1)) * 34
// Wait for the last fully animated card only when opening a detail stage.
export const shelfDetailExitDuration = shelfExitDelay(0) + shelfDropDuration

/** One owner for list motion. Filter changes cancel the previous entrance;
 * native scrolling never starts a second animation on a card. */
export function createHtmlShelfMotion(screen: HTMLElement, reduce: MediaQueryList) {
 const active = new Set<Animation>()
 let arrivals: IntersectionObserver | undefined
 let exitStarted: number | undefined
 let breathTimer: number | undefined
 let session: AbortController | undefined
 const readColumns = () => Math.max(4, Math.min(6, Number(getComputedStyle(screen.querySelector('.shelf-grid') ?? screen).getPropertyValue('--cols')) || 4))
 const syncVisibility = () => screen.classList.toggle('shelf-motion-hidden', document.hidden)
 const imageSelector = '.main-pack img, .ensemble img'
 document.addEventListener('visibilitychange', syncVisibility)
 syncVisibility()

 function track(effect: Animation | undefined, id: string) {
  if (!effect) return
  effect.id = id
  active.add(effect)
  const remove = () => { active.delete(effect) }
  // Forward-filled exits must remain owned until the shelf is removed.
  void effect.finished.then(id === 'html-shelf-exit' ? undefined : remove, remove)
 }
 function reset() {
  arrivals?.disconnect()
  arrivals = undefined
  window.clearTimeout(breathTimer)
  session?.abort()
  session = undefined
  screen.classList.remove('shelf-motion-busy')
  screen.querySelectorAll('.shelf-grid .item').forEach(card => {
   card.classList.remove('in-view')
   card.removeAttribute('data-shelf-art-ready')
  })
  active.forEach(effect => effect.cancel())
  active.clear()
  exitStarted = undefined
 }
 function enter(filtering = false) {
  reset()
  const cards = screen.querySelectorAll('.shelf-grid .item')
  const columns = readColumns()
  if (!reduce.matches && 'IntersectionObserver' in window) {
   const current = session = new AbortController()
   const { signal } = current
   screen.classList.add('shelf-motion-busy')
   breathTimer = window.setTimeout(() => {
    if (!signal.aborted && exitStarted === undefined) screen.classList.remove('shelf-motion-busy')
   }, 750)
   function prepare(card: Element) {
    const images = [...card.querySelectorAll<HTMLImageElement>(imageSelector)]
    if (!images.length) {
     card.toggleAttribute('data-shelf-art-ready', Boolean(card.querySelector('.pack:not(.api-pack-empty)')))
     return
    }
    if (images.some(img => !img.complete || !img.naturalWidth)) return
    const paths = images.map(img => img.currentSrc)
    void Promise.all(images.map(decodeArtwork)).then(ready => {
     if (!signal.aborted && screen.contains(card) && ready.every(Boolean) &&
       images.every((img, i) => card.contains(img) && img.currentSrc === paths[i])) {
      card.setAttribute('data-shelf-art-ready', '')
     }
    })
   }
   screen.addEventListener('load', event => {
    if (!(event.target instanceof HTMLImageElement) || !event.target.matches(imageSelector)) return
    const card = event.target.closest('.shelf-grid .item')
    if (card) prepare(card)
   }, { capture: true, signal })
   // The HTML entrance owns the opening sweep; only later scrolling
   // into cards beyond the initial frame gets the existing one-shot cue.
   const later = new WeakSet<Element>()
   const afterEntry = performance.now() + 750
   arrivals = new IntersectionObserver(entries => {
    if (signal.aborted) return
    for (const { target, isIntersecting, intersectionRatio } of entries) {
     const visible = isIntersecting && intersectionRatio >= .24
     target.classList.toggle('in-view', visible)
     if (!visible || !later.has(target)) continue
     later.delete(target)
     if (reduce.matches || screen.inert || performance.now() < afterEntry) continue
     const art = target.querySelector('.shop-art')
     track(animate(art, [
      { scale: '.976', opacity: .78 },
      { scale: '1', opacity: 1 },
     ], 360, 0, 'cubic-bezier(.23,.62,.18,1)', 'none'), 'showcase-scroll-focus')
    }
   }, { threshold: .24, rootMargin: '-64px 0px 0px' })
   for (const card of cards) {
    if (card.getBoundingClientRect().top >= innerHeight) later.add(card)
    prepare(card)
    arrivals.observe(card)
   }
  }
  cards.forEach((card, index) => {
   const { distance, artDelay, titleDelay } = shelfEntryTiming(index, columns)
   track(animate(card.querySelector('.shop-art > :is(.pair,.ensemble)'), [
    { transform: `translateX(${distance}vw)`, opacity: 0, filter: 'blur(13px)' },
    { offset: .36, opacity: 1, filter: 'blur(5px)' },
    settledFrame,
   ], 555, artDelay, 'cubic-bezier(.23,.62,.18,1)'), 'html-shelf-art')
   track(rise(card.querySelector('strong'), '14px', titleDelay, 215, 2), 'html-shelf-title')
   track(rise(card.querySelector('.price-line'), '10px', titleDelay + 25, 200, 1), 'html-shelf-price')
  })
  if (!filtering) {
   track(rise(screen.querySelector('.shelf-links'), '3vh', 220, 225), 'html-shelf-heading')
   track(rise(screen.querySelector('.pages'), '6vh', 330, 245), 'html-shelf-pages')
  }
 }
 function leave(complete = false) {
  const duration = complete ? shelfDetailExitDuration : shelfExitDuration
  if (reduce.matches) return 0
  if (exitStarted !== undefined) {
   // Multiple route intents share one exit rather than restarting or stacking it.
   if ([...active].some(effect => effect.id === 'html-shelf-exit' && effect.playState !== 'idle'))
    return Math.max(0, duration - (performance.now() - exitStarted))
   exitStarted = undefined
  }
  exitStarted = performance.now()
  screen.classList.add('shelf-motion-busy')
  const columns = readColumns()
  function drop(element: Element | null, delay: number, transform = 'translateY(100vh)', duration = shelfDropDuration) {
   track(animate(element, [
    settledFrame,
    { opacity: 1, offset: .36 },
    { opacity: 0, transform, filter: 'blur(10px)' },
   ], duration, delay, 'cubic-bezier(.6,.01,.68,.42)', 'forwards'), 'html-shelf-exit')
  }
  screen.querySelectorAll('.shelf-grid .item').forEach((card, index) => drop(card, shelfExitDelay(index, columns)))
  drop(screen.querySelector('.shelf-links'), 0, 'translateY(12vh)', 180)
  drop(screen.querySelector('.pages'), 0, 'translateY(12vh)', 175)
  return duration
 }
 const preferences = () => { if (reduce.matches) reset() }
 reduce.addEventListener('change', preferences)
 return { enter, leave, destroy() {
  reset()
  reduce.removeEventListener('change', preferences)
  document.removeEventListener('visibilitychange', syncVisibility)
  screen.classList.remove('shelf-motion-hidden')
 } }
}
