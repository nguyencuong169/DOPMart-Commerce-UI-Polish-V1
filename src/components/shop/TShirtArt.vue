<script setup lang="ts">
import { computed, useId } from 'vue'
import type { MerchVariant } from '@/data/products'

const props = defineProps<{ variant: MerchVariant }>()

const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
const id = (name: string): string => `tee-${uid}-${name}`

const TEE =
  'M62 22 L84 14 C90 26 110 26 116 14 L138 22 L178 46 L160 80 L144 72 L144 184 C120 190 80 190 56 184 L56 72 L40 80 L22 46 Z'

/** Light fabrics get a darker globe band so the print stays legible. */
const isLight = computed(() => props.variant.base.toUpperCase() === '#ECECEA')
</script>

<template>
  <svg viewBox="0 0 200 200" class="block h-auto w-full overflow-visible" aria-hidden="true">
    <defs>
      <linearGradient :id="id('fold')" x1="0" x2="1">
        <stop offset="0" stop-color="#000" stop-opacity="0.35" />
        <stop offset="0.25" stop-color="#fff" stop-opacity="0.06" />
        <stop offset="0.5" stop-color="#000" stop-opacity="0" />
        <stop offset="0.78" stop-color="#fff" stop-opacity="0.05" />
        <stop offset="1" stop-color="#000" stop-opacity="0.4" />
      </linearGradient>
      <linearGradient :id="id('vfold')" x1="0" x2="0" y1="0" y2="1">
        <stop offset="0" stop-color="#fff" stop-opacity="0.08" />
        <stop offset="1" stop-color="#000" stop-opacity="0.25" />
      </linearGradient>
      <clipPath :id="id('clip')"><path :d="TEE" /></clipPath>
      <clipPath :id="id('globe')"><circle r="1" /></clipPath>
      <filter :id="id('soft')" x="-20%" y="-20%" width="140%" height="160%">
        <feGaussianBlur stdDeviation="6" />
      </filter>
    </defs>

    <ellipse cx="100" cy="192" rx="62" ry="5" fill="#000" opacity="0.5" :filter="`url(#${id('soft')})`" />

    <g :clip-path="`url(#${id('clip')})`">
      <rect width="200" height="200" :fill="variant.base" class="transition-[fill] duration-500" />
      <!-- fabric folds -->
      <path d="M70 100 C80 130 76 160 72 190" stroke="#000" stroke-opacity="0.12" stroke-width="5" fill="none" />
      <path d="M132 96 C124 126 128 160 130 190" stroke="#000" stroke-opacity="0.1" stroke-width="4" fill="none" />
      <path d="M40 60 L58 74" stroke="#000" stroke-opacity="0.2" stroke-width="2" />
      <path d="M160 60 L142 74" stroke="#000" stroke-opacity="0.2" stroke-width="2" />

      <!-- chest print -->
      <g transform="translate(100 80) scale(17)">
        <g :clip-path="`url(#${id('globe')})`">
          <rect x="-1" y="-1" width="2" height="2" :fill="isLight ? '#F5F5F3' : '#FFFFFF'" />
          <path d="M-1,-1 H1 V-0.28 C0.55,0.02 -0.2,0.12 -1,-0.04 Z" fill="#E32934" />
          <path d="M-1,0.16 C-0.2,0.34 0.5,0.3 1,0.02 V1 H-1 Z" fill="#005CB9" />
        </g>
      </g>
      <text
        x="100"
        y="120"
        text-anchor="middle"
        font-family="Montserrat, system-ui, sans-serif"
        font-weight="900"
        font-style="italic"
        font-size="15"
        letter-spacing="0.5"
        :fill="variant.print"
      >
        PEPSI
      </text>
      <text
        x="100"
        y="132"
        text-anchor="middle"
        font-family="Inter, system-ui, sans-serif"
        font-weight="600"
        font-size="4"
        letter-spacing="1.1"
        :fill="variant.print"
        opacity="0.72"
      >
        GET MORE · EST. 1893
      </text>

      <rect width="200" height="200" :fill="`url(#${id('fold')})`" />
      <rect width="200" height="200" :fill="`url(#${id('vfold')})`" />
    </g>

    <!-- collar rib -->
    <path d="M84 14 C90 28 110 28 116 14" fill="none" stroke="#000" stroke-opacity="0.35" stroke-width="3.5" />
    <path d="M84 14 C90 26 110 26 116 14" fill="none" :stroke="variant.base" stroke-width="2" />
  </svg>
</template>
