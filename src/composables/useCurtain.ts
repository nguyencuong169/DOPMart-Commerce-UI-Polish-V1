import { ref } from 'vue'

/**
 * Initial loading curtain state ("Motion design help to keep user during loading
 * time and get seamless user experience"). Cross-route SPA clicks are never
 * blocked — they glide immediately via GPU transforms + background morphing.
 */
export type CurtainPhase = 'idle' | 'covered' | 'lifting'

export const LIFT_MS = 540

export const curtainPhase = ref<CurtainPhase>('covered')
export const curtainColors = ref<{ from: string; to: string }>({ from: '#004B93', to: '#1D75DE' })

let liftTimer: number | undefined

export function liftCurtain(delay = 0): void {
  if (curtainPhase.value === 'idle') return
  if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    curtainPhase.value = 'idle'
    return
  }
  window.clearTimeout(liftTimer)
  liftTimer = window.setTimeout(() => {
    curtainPhase.value = 'lifting'
    liftTimer = window.setTimeout(() => {
      curtainPhase.value = 'idle'
    }, LIFT_MS)
  }, delay)
}
