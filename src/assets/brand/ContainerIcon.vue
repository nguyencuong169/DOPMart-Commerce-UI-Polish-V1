<script setup lang="ts">
import { computed } from 'vue'
import type { ContainerKind } from '@/data/products'

/**
 * Container silhouette for the volume selector matching Reference Image 2 & Mobile:
 * - `0,33` can is a compact short cylinder (visibly shorter than the `0,3` bottle!)
 * - Bottles (`0,3` -> `0,5` -> `1` -> `1,5` -> `2`) grow smoothly in height and width.
 */
const props = defineProps<{
  kind: ContainerKind
  liters: number
}>()

const VIEW_H = 46
const CX = 11

const path = computed(() => {
  const f = (n: number): string => n.toFixed(2)
  const b = VIEW_H

  if (props.kind === 'can') {
    // Compact 0,33 can cylinder (shorter than 0,3 bottle, matching reference)
    const w = 9.6
    const h = 17.5
    const x0 = CX - w / 2
    const x1 = CX + w / 2
    const top = b - h
    return `M${f(x0)} ${f(top + 1.4)} Q${f(x0)} ${f(top)} ${f(x0 + 1.4)} ${f(top)} H${f(x1 - 1.4)} Q${f(x1)} ${f(top)} ${f(x1)} ${f(top + 1.4)} V${f(b - 1.4)} Q${f(x1)} ${f(b)} ${f(x1 - 1.4)} ${f(b)} H${f(x0 + 1.4)} Q${f(x0)} ${f(b)} ${f(x0)} ${f(b - 1.4)} Z`
  }

  // Bottles: 0.3 -> 0.5 -> 1 -> 1.5 -> 2 L
  const steps: Record<string, { w: number; h: number }> = {
    '0.3': { w: 7.4, h: 22.5 },
    '0.5': { w: 8.6, h: 27 },
    '1': { w: 10.2, h: 32 },
    '1.5': { w: 11.6, h: 37.5 },
    '2': { w: 13.2, h: 43 },
  }
  const { w, h } = steps[String(props.liters)] ?? { w: 10, h: 32 }
  const x0 = CX - w / 2
  const x1 = CX + w / 2
  const top = b - h
  const neck = Math.max(1.6, w * 0.17)
  const capW = neck * 2.2

  return [
    // Cap
    `M${f(CX - capW / 2)} ${f(top)} h${f(capW)} v${f(Math.max(1.8, h * 0.06))} h${f(-capW)} Z`,
    // Neck + shoulder + straight body
    `M${f(CX - neck)} ${f(top + h * 0.075)}`,
    `L${f(CX - neck)} ${f(top + h * 0.18)}`,
    `C${f(CX - neck)} ${f(top + h * 0.27)} ${f(x0)} ${f(top + h * 0.29)} ${f(x0)} ${f(top + h * 0.41)}`,
    `L${f(x0)} ${f(b - 1.4)}`,
    `Q${f(x0)} ${f(b)} ${f(x0 + 1.4)} ${f(b)}`,
    `L${f(x1 - 1.4)} ${f(b)}`,
    `Q${f(x1)} ${f(b)} ${f(x1)} ${f(b - 1.4)}`,
    `L${f(x1)} ${f(top + h * 0.41)}`,
    `C${f(x1)} ${f(top + h * 0.29)} ${f(CX + neck)} ${f(top + h * 0.27)} ${f(CX + neck)} ${f(top + h * 0.18)}`,
    `L${f(CX + neck)} ${f(top + h * 0.075)} Z`,
  ].join(' ')
})
</script>

<template>
  <svg :viewBox="`0 0 22 ${VIEW_H}`" aria-hidden="true" fill="currentColor" preserveAspectRatio="xMidYMax meet">
    <path :d="path" />
  </svg>
</template>
