import { onBeforeUnmount, ref, watch, type Ref } from 'vue'

/**
 * Smoothly tweens a numeric source (easeOutCubic) so nutrition figures count
 * up/down when the flavor or serving volume changes.
 */
export function useTweenedNumber(source: () => number, duration = 520): Ref<number> {
  const display = ref(source())
  let frame = 0
  const reduce =
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

  watch(source, (to) => {
    cancelAnimationFrame(frame)
    if (reduce) {
      display.value = to
      return
    }
    const from = display.value
    const start = performance.now()
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration)
      const eased = 1 - Math.pow(1 - t, 3)
      display.value = from + (to - from) * eased
      if (t < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
  })

  onBeforeUnmount(() => cancelAnimationFrame(frame))
  return display
}
