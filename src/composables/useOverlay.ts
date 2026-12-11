import { nextTick, onBeforeUnmount, watch, type Ref } from 'vue'

let lockCount = 0

/**
 * Shared overlay behavior for drawers and modals: locks body scroll,
 * closes on Escape, moves focus into the panel and restores it on close.
 */
export function useOverlay(open: Ref<boolean>, close: () => void, panel: Ref<HTMLElement | null>): void {
  let returnFocus: HTMLElement | null = null

  function onKey(e: KeyboardEvent): void {
    if (e.key === 'Escape') close()
    if (e.key !== 'Tab' || !panel.value) return
    const focusables = panel.value.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])',
    )
    if (focusables.length === 0) return
    const first = focusables[0]!
    const last = focusables[focusables.length - 1]!
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault()
      first.focus()
    }
  }

  function lock(): void {
    lockCount++
    document.documentElement.style.overflow = 'hidden'
  }

  function unlock(): void {
    lockCount = Math.max(0, lockCount - 1)
    if (lockCount === 0) document.documentElement.style.overflow = ''
  }

  watch(open, async (isOpen, wasOpen) => {
    if (isOpen) {
      returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
      lock()
      document.addEventListener('keydown', onKey)
      await nextTick()
      panel.value?.focus()
    } else if (wasOpen) {
      unlock()
      document.removeEventListener('keydown', onKey)
      returnFocus?.focus()
    }
  })

  onBeforeUnmount(() => {
    if (open.value) unlock()
    document.removeEventListener('keydown', onKey)
  })
}
