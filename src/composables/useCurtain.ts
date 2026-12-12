import { ref } from 'vue'

/**
 * Route curtain state. A gradient panel (tinted with the destination theme)
 * slides up to cover the viewport, the route swaps underneath, then the panel
 * lifts away — the user never sees an abrupt reload.
 */
export type CurtainPhase = 'idle' | 'covering' | 'covered' | 'lifting'

export const COVER_MS = 420
export const LIFT_MS = 560

export const curtainPhase = ref<CurtainPhase>('covered')
export const curtainColors = ref<{ from: string; to: string }>({ from: '#004B93', to: '#005CB9' })

const reduceMotion = (): boolean =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

const wait = (ms: number): Promise<void> => new Promise((resolve) => window.setTimeout(resolve, ms))

let liftTimer: number | undefined

export async function coverCurtain(from: string, to: string): Promise<void> {
  if (reduceMotion()) return
  window.clearTimeout(liftTimer)
  curtainColors.value = { from, to }
  if (curtainPhase.value === 'covered') return
  curtainPhase.value = 'covering'
  await wait(COVER_MS)
  curtainPhase.value = 'covered'
}

export function liftCurtain(delay = 0): void {
  if (curtainPhase.value === 'idle') return
  window.clearTimeout(liftTimer)
  liftTimer = window.setTimeout(() => {
    curtainPhase.value = 'lifting'
    liftTimer = window.setTimeout(() => {
      curtainPhase.value = 'idle'
    }, LIFT_MS)
  }, delay)
}
