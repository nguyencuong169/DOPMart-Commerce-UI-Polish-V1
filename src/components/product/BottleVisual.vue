<script setup lang="ts">
import { useId } from 'vue'

/** Classic PET cola bottle used in the "Never go out of style" promo. */
withDefaults(defineProps<{ capColor?: string; labelColor?: string }>(), {
  capColor: '#004B93',
  labelColor: '#005CB9',
})

const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
const id = (name: string): string => `bottle-${uid}-${name}`

const OUTLINE =
  'M33 20 L33 34 C33 48 14 56 12 76 L12 118 C12 126 16 130 16 136 C16 142 12 146 12 154 L12 204 C12 212 18 216 26 216 L54 216 C62 216 68 212 68 204 L68 154 C68 146 64 142 64 136 C64 130 68 126 68 118 L68 76 C66 56 47 48 47 34 L47 20 Z'
</script>

<template>
  <svg viewBox="0 0 80 232" class="block h-auto w-full overflow-visible" aria-hidden="true">
    <defs>
      <clipPath :id="id('clip')"><path :d="OUTLINE" /></clipPath>
      <linearGradient :id="id('cola')" x1="0" x2="1">
        <stop offset="0" stop-color="#140904" />
        <stop offset="0.3" stop-color="#4A2414" />
        <stop offset="0.55" stop-color="#2A130A" />
        <stop offset="1" stop-color="#0E0603" />
      </linearGradient>
      <linearGradient :id="id('shine')" x1="0" x2="1">
        <stop offset="0" stop-color="#000" stop-opacity="0.45" />
        <stop offset="0.22" stop-color="#fff" stop-opacity="0" />
        <stop offset="0.3" stop-color="#fff" stop-opacity="0.5" />
        <stop offset="0.36" stop-color="#fff" stop-opacity="0.05" />
        <stop offset="0.85" stop-color="#000" stop-opacity="0.2" />
        <stop offset="0.93" stop-color="#fff" stop-opacity="0.18" />
        <stop offset="1" stop-color="#000" stop-opacity="0.5" />
      </linearGradient>
      <clipPath :id="id('globe')"><circle r="1" /></clipPath>
      <filter :id="id('blur')" x="-30%" y="-200%" width="160%" height="500%">
        <feGaussianBlur stdDeviation="3" />
      </filter>
    </defs>

    <ellipse cx="40" cy="218" rx="32" ry="4.5" fill="#000" opacity="0.45" :filter="`url(#${id('blur')})`" />

    <g :clip-path="`url(#${id('clip')})`">
      <rect width="80" height="232" fill="#D9E4EE" opacity="0.35" />
      <rect y="44" width="80" height="190" :fill="`url(#${id('cola')})`" />
      <rect y="84" width="80" height="44" :fill="labelColor" />
      <rect y="84" width="80" height="3" fill="#E32934" />
      <rect y="125" width="80" height="3" fill="#E32934" />
      <g transform="translate(40 101) scale(11)">
        <g :clip-path="`url(#${id('globe')})`">
          <rect x="-1" y="-1" width="2" height="2" fill="#fff" />
          <path d="M-1,-1 H1 V-0.28 C0.55,0.02 -0.2,0.12 -1,-0.04 Z" fill="#E32934" />
          <path d="M-1,0.16 C-0.2,0.34 0.5,0.3 1,0.02 V1 H-1 Z" fill="#004B93" />
        </g>
      </g>
      <text
        x="40"
        y="121"
        text-anchor="middle"
        font-family="Montserrat, system-ui, sans-serif"
        font-weight="900"
        font-style="italic"
        font-size="8"
        fill="#fff"
      >
        PEPSI
      </text>
      <rect width="80" height="232" :fill="`url(#${id('shine')})`" />
    </g>

    <rect x="31" y="6" width="18" height="15" rx="2.5" :fill="capColor" />
    <rect x="31" y="6" width="18" height="15" rx="2.5" :fill="`url(#${id('shine')})`" />
    <rect x="30" y="19" width="20" height="3" rx="1.5" :fill="capColor" />
  </svg>
</template>
