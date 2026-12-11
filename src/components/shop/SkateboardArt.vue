<script setup lang="ts">
import { computed, useId } from 'vue'
import type { MerchVariant } from '@/data/products'

/**
 * Skateboard deck seen from the graphic side. `wide` switches to the 8.25"
 * deck, which is slightly wider and shorter.
 */
const props = withDefaults(defineProps<{ variant: MerchVariant; wide?: boolean }>(), { wide: false })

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
      <clipPath :id="id('globe')"><circle r="1" /></clipPath>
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

    <!-- wheels peeking out -->
    <g fill="#E8E2D2">
      <rect :x="deck.x - 5" :y="deck.y + 52" width="10" height="20" rx="4" />
      <rect :x="deck.x + deck.w - 5" :y="deck.y + 52" width="10" height="20" rx="4" />
      <rect :x="deck.x - 5" :y="deck.y + deck.h - 72" width="10" height="20" rx="4" />
      <rect :x="deck.x + deck.w - 5" :y="deck.y + deck.h - 72" width="10" height="20" rx="4" />
    </g>

    <g :clip-path="`url(#${id('clip')})`">
      <rect width="120" height="380" :fill="variant.base" class="transition-[fill] duration-500" />
      <!-- diagonal speed stripes -->
      <g opacity="0.16" :fill="variant.print">
        <rect x="-40" y="40" width="200" height="10" transform="rotate(-24 60 45)" />
        <rect x="-40" y="62" width="200" height="4" transform="rotate(-24 60 64)" />
        <rect x="-40" y="300" width="200" height="10" transform="rotate(-24 60 305)" />
      </g>
      <!-- globe -->
      <g transform="translate(60 74) scale(22)">
        <g :clip-path="`url(#${id('globe')})`">
          <rect x="-1" y="-1" width="2" height="2" fill="#fff" />
          <path d="M-1,-1 H1 V-0.28 C0.55,0.02 -0.2,0.12 -1,-0.04 Z" fill="#E32934" />
          <path d="M-1,0.16 C-0.2,0.34 0.5,0.3 1,0.02 V1 H-1 Z" fill="#004B93" />
        </g>
      </g>
      <!-- MORE vertical type -->
      <text
        x="0"
        y="0"
        transform="translate(76 300) rotate(-90)"
        font-family="Montserrat, system-ui, sans-serif"
        font-weight="900"
        font-style="italic"
        font-size="54"
        letter-spacing="-1"
        :fill="variant.print"
      >
        MORE
      </text>
      <rect width="120" height="380" :fill="`url(#${id('shade')})`" />
    </g>
  </svg>
</template>
