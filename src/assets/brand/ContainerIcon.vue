<script setup lang="ts">
import { computed } from 'vue'
import type { ContainerKind } from '@/data/products'

/**
 * Bottle / can silhouette for the volume selector. Height grows with the
 * volume so the row reads as a size ladder (0.3 L can → 2 L bottle).
 */
const props = defineProps<{
  kind: ContainerKind
  liters: number
}>()

const VIEW_H = 52
const CX = 12

const dims = computed(() => {
  if (props.kind === 'can') return { w: 11, h: 19 }
  if (props.kind === 'slim-can') return { w: 9, h: 23 }
  // Bottles: 0.5 → 1 → 1.5 → 2 L
  const t = Math.min(1, Math.max(0, (props.liters - 0.5) / 1.5))
  return { w: 9 + t * 7, h: 29 + t * 21 }
})

const path = computed(() => {
  const { w, h } = dims.value
  const x0 = CX - w / 2
  const x1 = CX + w / 2
  const top = VIEW_H - h
  const b = VIEW_H
  const f = (n: number) => n.toFixed(2)

  if (props.kind !== 'bottle') {
    return [
      `M${f(x0 + w * 0.14)} ${f(top)}`,
      `L${f(x1 - w * 0.14)} ${f(top)}`,
      `L${f(x1)} ${f(top + h * 0.1)}`,
      `L${f(x1)} ${f(b - h * 0.06)}`,
      `L${f(x1 - w * 0.12)} ${f(b)}`,
      `L${f(x0 + w * 0.12)} ${f(b)}`,
      `L${f(x0)} ${f(b - h * 0.06)}`,
      `L${f(x0)} ${f(top + h * 0.1)} Z`,
    ].join(' ')
  }

  const n = w * 0.17
  return [
    // cap
    `M${f(CX - w * 0.2)} ${f(top)} h${f(w * 0.4)} v${f(h * 0.07)} h${f(-w * 0.4)} Z`,
    // body
    `M${f(CX - n)} ${f(top + h * 0.08)}`,
    `L${f(CX - n)} ${f(top + h * 0.14)}`,
    `C${f(CX - n)} ${f(top + h * 0.22)} ${f(x0)} ${f(top + h * 0.24)} ${f(x0)} ${f(top + h * 0.34)}`,
    `L${f(x0)} ${f(top + h * 0.55)}`,
    `Q${f(x0 + w * 0.07)} ${f(top + h * 0.62)} ${f(x0)} ${f(top + h * 0.69)}`,
    `L${f(x0)} ${f(b - 1.5)}`,
    `Q${f(x0)} ${f(b)} ${f(x0 + 1.5)} ${f(b)}`,
    `L${f(x1 - 1.5)} ${f(b)}`,
    `Q${f(x1)} ${f(b)} ${f(x1)} ${f(b - 1.5)}`,
    `L${f(x1)} ${f(top + h * 0.69)}`,
    `Q${f(x1 - w * 0.07)} ${f(top + h * 0.62)} ${f(x1)} ${f(top + h * 0.55)}`,
    `L${f(x1)} ${f(top + h * 0.34)}`,
    `C${f(x1)} ${f(top + h * 0.24)} ${f(CX + n)} ${f(top + h * 0.22)} ${f(CX + n)} ${f(top + h * 0.14)}`,
    `L${f(CX + n)} ${f(top + h * 0.08)} Z`,
  ].join(' ')
})
</script>

<template>
  <svg :viewBox="`0 0 24 ${VIEW_H}`" aria-hidden="true" fill="currentColor">
    <path :d="path" />
  </svg>
</template>
