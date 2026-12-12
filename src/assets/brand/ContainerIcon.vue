<script setup lang="ts">
import { computed } from 'vue'
import type { ContainerKind } from '@/data/products'

/**
 * Container silhouette for the volume selector. The 0.33 L can is a rounded
 * rectangle; bottles grow with the volume so the row reads as a size ladder.
 */
const props = defineProps<{
  kind: ContainerKind
  liters: number
}>()

const VIEW_H = 56
const CX = 14

const path = computed(() => {
  const f = (n: number): string => n.toFixed(2)
  const b = VIEW_H

  if (props.kind === 'can') {
    // Rounded rectangle reading as a slim can.
    return `M${CX - 8} ${b - 30} Q${CX - 8} ${b - 33} ${CX - 5} ${b - 33} H${CX + 5} Q${CX + 8} ${b - 33} ${CX + 8} ${b - 30} V${b - 3} Q${CX + 8} ${b} ${CX + 5} ${b} H${CX - 5} Q${CX - 8} ${b} ${CX - 8} ${b - 3} Z`
  }

  const t = Math.min(1, Math.max(0, (props.liters - 0.3) / 1.7))
  const h = 30 + t * 24
  const w = 11 + t * 6
  const x0 = CX - w / 2
  const x1 = CX + w / 2
  const top = b - h
  const n = 2.6

  return [
    `M${f(CX - 3)} ${f(top)} h6 v${f(h * 0.07)} h-6 Z`,
    `M${f(CX - n)} ${f(top + h * 0.08)}`,
    `L${f(CX - n)} ${f(top + h * 0.15)}`,
    `C${f(CX - n)} ${f(top + h * 0.24)} ${f(x0)} ${f(top + h * 0.25)} ${f(x0)} ${f(top + h * 0.36)}`,
    `L${f(x0)} ${f(b - 2)}`,
    `Q${f(x0)} ${f(b)} ${f(x0 + 2)} ${f(b)}`,
    `L${f(x1 - 2)} ${f(b)}`,
    `Q${f(x1)} ${f(b)} ${f(x1)} ${f(b - 2)}`,
    `L${f(x1)} ${f(top + h * 0.36)}`,
    `C${f(x1)} ${f(top + h * 0.25)} ${f(CX + n)} ${f(top + h * 0.24)} ${f(CX + n)} ${f(top + h * 0.15)}`,
    `L${f(CX + n)} ${f(top + h * 0.08)} Z`,
  ].join(' ')
})
</script>

<template>
  <svg :viewBox="`0 0 28 ${VIEW_H}`" aria-hidden="true" fill="currentColor" preserveAspectRatio="xMidYMax meet">
    <path :d="path" />
  </svg>
</template>
