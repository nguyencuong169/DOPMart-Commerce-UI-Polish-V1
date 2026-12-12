<script setup lang="ts">
import { computed, useId } from 'vue'
import PepsiMarkShapes from '@/assets/brand/PepsiMarkShapes.vue'

/**
 * Skateboard deck seen from the graphic side. `wide` switches to the 8.25"
 * deck, which is slightly shorter.
 */
const props = withDefaults(defineProps<{ wide?: boolean }>(), { wide: false })

const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
const id = (name: string): string => `deck-${uid}-${name}`

const deck = computed(() => {
  const w = props.wide ? 86 : 80
  const h = props.wide ? 334 : 342
  return { x: 60 - w / 2, y: 180 - h / 2, w, h }
})
</script>

<template>
  <svg viewBox="0 0 120 380" class="block h-auto w-full overflow-visible" aria-hidden="true">
    <defs>
      <clipPath :id="id('clip')">
        <rect
          :x="deck.x"
          :y="deck.y"
          :width="deck.w"
          :height="deck.h"
          :rx="deck.w / 2"
          class="transition-all duration-500 ease-out-expo"
        />
      </clipPath>
      <linearGradient :id="id('shade')" x1="0" x2="1">
        <stop offset="0" stop-color="#000" stop-opacity="0.4" />
        <stop offset="0.18" stop-color="#fff" stop-opacity="0.12" />
        <stop offset="0.3" stop-color="#fff" stop-opacity="0" />
        <stop offset="0.85" stop-color="#000" stop-opacity="0.1" />
        <stop offset="1" stop-color="#000" stop-opacity="0.45" />
      </linearGradient>
      <filter :id="id('blur')" x="-40%" y="-40%" width="180%" height="180%">
        <feGaussianBlur stdDeviation="7" />
      </filter>
    </defs>

    <rect
      :x="deck.x + 8"
      :y="deck.y + 14"
      :width="deck.w"
      :height="deck.h"
      :rx="deck.w / 2"
      fill="#000"
      opacity="0.55"
      :filter="`url(#${id('blur')})`"
    />

    <g fill="#E8E2D2">
      <rect :x="deck.x - 5" :y="deck.y + 52" width="10" height="20" rx="4" />
      <rect :x="deck.x + deck.w - 5" :y="deck.y + 52" width="10" height="20" rx="4" />
      <rect :x="deck.x - 5" :y="deck.y + deck.h - 72" width="10" height="20" rx="4" />
      <rect :x="deck.x + deck.w - 5" :y="deck.y + deck.h - 72" width="10" height="20" rx="4" />
    </g>

    <g :clip-path="`url(#${id('clip')})`">
      <rect width="120" height="380" fill="#0F5FC4" />
      <rect y="0" width="120" height="110" fill="#0A4FA8" />
      <g transform="translate(62 70) scale(20)">
        <PepsiMarkShapes :stroke="0.12" />
      </g>
      <text
        transform="translate(78 310) rotate(-90)"
        font-family="Montserrat, system-ui, sans-serif"
        font-weight="800"
        font-style="italic"
        font-size="56"
        letter-spacing="-1"
        fill="#fff"
      >
        MORE
      </text>
      <rect width="120" height="380" :fill="`url(#${id('shade')})`" />
    </g>
  </svg>
</template>
