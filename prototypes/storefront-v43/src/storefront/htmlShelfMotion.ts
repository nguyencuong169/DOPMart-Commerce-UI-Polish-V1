import { animate, rise, settledFrame } from './productEntry.ts'

/** Port of startShelf() and the shelf branch of leave() from DOP-Mart.htm.
 * The sample groups by four DOM slots even when the mobile grid has two columns.
 */
export function shelfEntryTiming(index: number) {
 const column = index % 4
 const afterFirstRow = index >= 4
 return {
  distance: -(40 + column * 18),
  artDelay: (3 - column) * 35 + (afterFirstRow ? 80 : 0),
  titleDelay: 380 + column * 22 + (afterFirstRow ? 50 : 0),
 }
}

export const shelfExitDuration = 450
export const shelfExitDelay = (index: number) => (index < 4 ? 95 : 0) + (3 - index % 4) * 34

/** One owner for list motion. Filter changes cancel the previous entrance;
 * native scrolling never starts a second animation on a card. */
export function createHtmlShelfMotion(screen: HTMLElement, reduce: MediaQueryList) {
 const active = new Set<Animation>()
 let exitStarted: number | undefined

 function track(effect: Animation | undefined, id: string) {
  if (!effect) return
  effect.id = id
  active.add(effect)
  const remove = () => { active.delete(effect) }
  // Forward-filled exits must remain owned until the shelf is removed.
  void effect.finished.then(id === 'html-shelf-exit' ? undefined : remove, remove)
 }
 function reset() {
  active.forEach(effect => effect.cancel())
  active.clear()
  exitStarted = undefined
 }
 function enter(filtering = false) {
  reset()
  screen.querySelectorAll('.shelf-grid .item').forEach((card, index) => {
   const { distance, artDelay, titleDelay } = shelfEntryTiming(index)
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
 function leave() {
  if (reduce.matches) return 0
  if (exitStarted !== undefined) {
   // Multiple route intents share one exit rather than restarting or stacking it.
   if ([...active].some(effect => effect.id === 'html-shelf-exit' && effect.playState !== 'idle'))
    return Math.max(0, shelfExitDuration - (performance.now() - exitStarted))
   exitStarted = undefined
  }
  exitStarted = performance.now()
  function drop(element: Element | null, delay: number, transform = 'translateY(100vh)', duration = 290) {
   track(animate(element, [
    settledFrame,
    { opacity: 1, offset: .36 },
    { opacity: 0, transform, filter: 'blur(10px)' },
   ], duration, delay, 'cubic-bezier(.6,.01,.68,.42)', 'forwards'), 'html-shelf-exit')
  }
  screen.querySelectorAll('.shelf-grid .item').forEach((card, index) => drop(card, shelfExitDelay(index)))
  drop(screen.querySelector('.shelf-links'), 0, 'translateY(12vh)', 180)
  drop(screen.querySelector('.pages'), 0, 'translateY(12vh)', 175)
  return shelfExitDuration
 }
 const preferences = () => { if (reduce.matches) reset() }
 reduce.addEventListener('change', preferences)
 return { enter, leave, destroy() {
  reset()
  reduce.removeEventListener('change', preferences)
 } }
}
