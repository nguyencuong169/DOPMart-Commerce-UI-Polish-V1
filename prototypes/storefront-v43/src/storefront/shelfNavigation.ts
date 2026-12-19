/** Gesture math for V43. No layout, animation or navigation side effects. */
export type ShelfDirection = -1 | 1
export type Point = { clientX: number; clientY: number }
const dominance = 1.8
export const shelfSwipeThreshold = 60

export function horizontalSwipe(start: Point, end: Point): ShelfDirection | 0 {
 const dx = end.clientX - start.clientX, dy = end.clientY - start.clientY
 return Math.abs(dx) > shelfSwipeThreshold && Math.abs(dx) > Math.abs(dy) * dominance
  ? dx < 0 ? 1 : -1 : 0
}

// Once movement has committed to vertical/diagonal scrolling, do not convert
// that same contact into a catalog swipe later (even if its final dx is large).
export function leavesSwipeAxis(start: Point, point: Point) {
 const dx = Math.abs(point.clientX - start.clientX), dy = Math.abs(point.clientY - start.clientY)
 return dy >= 12 && dx <= dy * dominance
}

type TouchPoint = Point & { identifier: number }

/** Single-contact state. Always consume the captured contact on touchend,
 * including invalid/blocked ends, so a later event cannot reuse its start. */
export function createShelfTouch() {
 let contact: (TouchPoint & { revision:number }) | null = null
 function cancel() { contact = null }
 function start(touches: ArrayLike<TouchPoint>, allowed:boolean, revision:number) {
  cancel()
  if (!allowed || touches.length !== 1) return
  const { identifier, clientX, clientY } = touches[0]
  contact = {identifier,clientX,clientY,revision}
 }
 function move(touches: ArrayLike<TouchPoint>, allowed:boolean, revision:number) {
  if (!contact) return false
  const touch = Array.from(touches).find(t=>t.identifier===contact?.identifier)
  if (!allowed || contact.revision!==revision || touches.length!==1 || !touch || leavesSwipeAxis(contact,touch)) {
   cancel()
   return false
  }
  // Reserve a clearly horizontal move before Chromium converts subsequent
  // touch events to non-cancelable native scroll events. Do not navigate yet.
  const dx=Math.abs(touch.clientX-contact.clientX),dy=Math.abs(touch.clientY-contact.clientY)
  return dx>=8&&dx>dy*dominance
 }
 function end(changed: ArrayLike<TouchPoint>, remaining:number, allowed:boolean, revision:number):ShelfDirection|0 {
  const start=contact
  cancel()
  if (!start || !allowed || remaining!==0 || start.revision!==revision) return 0
  const touch=Array.from(changed).find(t=>t.identifier===start.identifier)
  return touch ? horizontalSwipe(start,touch) : 0
 }
 return {start,move,end,cancel}
}

const epsilon = 4
export function shelfRowStops(rowOffsets: readonly number[], maxScroll: number): number[] {
 const max = Math.max(0, maxScroll)
 if (!rowOffsets.length || max <= epsilon) return [0]
 const rows = [...new Set(rowOffsets.map(Math.round))].sort((a,b) => a-b)
 const stops = [0]
 for (const row of rows.slice(1)) {
  const y = Math.min(max, Math.max(0, row - rows[0]))
  if (y > stops[stops.length-1] + epsilon) stops.push(y)
 }
 // End exactly at the real scroll limit, including any bottom safe area.
 if (max - stops[stops.length-1] > epsilon) stops.push(max)
 else if (stops.length > 1) stops[stops.length-1] = max
 const rowHeight = rows.length > 1 ? rows[1]-rows[0] : 0
 // The last stop can be clamped by a few pixels of safe-area/card padding.
 // Merge that tiny tail into the final row rather than making an extra notch.
 if (stops.length > 2 && max-stops[stops.length-2] <= Math.min(72,rowHeight/4))
  stops.splice(stops.length-2,1)
 return stops
}

export function nextShelfRow(stops: readonly number[], y: number, direction: ShelfDirection) {
 // A keyboard/native scroll can leave us between rows. Move to the first
 // stop strictly in that direction instead of skipping the adjacent row.
 return direction > 0
  ? stops.find(stop => stop > y + epsilon) ?? stops[stops.length-1] ?? y
  : [...stops].reverse().find(stop => stop < y - epsilon) ?? stops[0] ?? y
}

export const wheelIdleMs = 180
type WheelSample = { x:number; y:number; mode:number; shift:boolean; time:number; height:number }
type WheelAction = { consume:boolean; row?:ShelfDirection; category?:ShelfDirection }

/** Pixel-mode trackpads have no standardized "gesture finished" event.
 * Treat a continuous burst as a single action; line/page-mode wheel notches
 * are discrete. Idle gaps discard partial movement and momentum never changes axis.
 */
export function createShelfWheel() {
 let last = -Infinity, x = 0, y = 0, spent: 'consume' | 'native' | null = null
 const active = (time: number) => time - last < wheelIdleMs
 function reset() { last = -Infinity; x = y = 0; spent = null }
 function interrupt(time:number) {
  if (!active(time)) { reset(); return false }
  last = time; spent = 'consume'
  return true
 }
 function sample(event:WheelSample, desktop:boolean):WheelAction {
  const discrete = event.mode !== 0
  if (discrete || !active(event.time)) reset()
  const factor = event.mode === 1 ? 16 : event.mode === 2 ? event.height : 1
  // Browsers may already translate Shift+wheel into deltaX.
  const dx = event.shift ? (event.x || event.y) * factor : event.x * factor
  const dy = event.shift ? 0 : event.y * factor
  if (!dx && !dy) return {consume:false}
  last = event.time
  if (spent) return {consume:spent === 'consume'}
  x += dx; y += dy
  const ax = Math.abs(x), ay = Math.abs(y)
  if (ax >= (discrete ? 1 : 60) && ax > ay * dominance) {
   spent = 'consume'
   return {consume:true, category:x > 0 ? 1 : -1}
  }
  if (ay >= 12 && ay >= ax * 1.25) {
   spent = desktop ? 'consume' : 'native'
   return desktop ? {consume:true, row:y > 0 ? 1 : -1} : {consume:false}
  }
  if (ax + ay >= 90 && ax <= ay * dominance && ay < ax * 1.25) {
   // Ambiguous diagonals are not a category gesture.
   spent = desktop ? 'consume' : 'native'
   return {consume:desktop}
  }
  return {consume:desktop || ax > ay * dominance}
 }
 return {sample, interrupt, reset, active}
}
