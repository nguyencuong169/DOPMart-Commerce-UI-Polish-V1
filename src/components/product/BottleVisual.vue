<script setup lang="ts">
import { useId } from 'vue'
import PepsiMarkShapes from '@/assets/brand/PepsiMarkShapes.vue'

/**
 * Realistic stubby-shoulder PET cola bottle matching the "Never Go Out Of Style"
 * white promo card on both Desktop and Mobile (designed to crop cleanly at the bottom).
 */
withDefaults(defineProps<{ capColor?: string; labelColor?: string }>(), {
  capColor: '#1557B8',
  labelColor: '#125EC7',
})

const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
const id = (name: string): string => `bottle-${uid}-${name}`

const OUTLINE =
  'M36 22 L36 33 C36 46 12 52 10 76 L10 158 C10 165 13 170 13 176 L11 218 L85 218 L83 176 C83 170 86 165 86 158 L86 76 C84 52 60 46 60 33 L60 22 Z'
</script>

<template>
  <svg viewBox="0 0 96 206" class="block h-auto w-full" aria-hidden="true">
    <defs>
      <clipPath :id="id('clip')"><path :d="OUTLINE" /></clipPath>
      <linearGradient :id="id('cola')" x1="10" x2="86" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#130703" />
        <stop offset="0.26" stop-color="#4D2212" />
        <stop offset="0.54" stop-color="#250E06" />
        <stop offset="0.82" stop-color="#3B180B" />
        <stop offset="1" stop-color="#0E0502" />
      </linearGradient>
      <linearGradient :id="id('label')" x1="10" x2="86" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#083B82" />
        <stop offset="0.28" :stop-color="labelColor" />
        <stop offset="0.7" stop-color="#1E74E0" />
        <stop offset="1" stop-color="#07316E" />
      </linearGradient>
      <linearGradient :id="id('shine')" x1="10" x2="86" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#000" stop-opacity="0.42" />
        <stop offset="0.18" stop-color="#fff" stop-opacity="0.06" />
        <stop offset="0.28" stop-color="#fff" stop-opacity="0.44" />
        <stop offset="0.36" stop-color="#fff" stop-opacity="0.04" />
        <stop offset="0.76" stop-color="#fff" stop-opacity="0.22" />
        <stop offset="0.88" stop-color="#000" stop-opacity="0.2" />
        <stop offset="1" stop-color="#000" stop-opacity="0.48" />
      </linearGradient>
    </defs>

    <g :clip-path="`url(#${id('clip')})`">
      <!-- Clear PET plastic neck -->
      <rect width="96" height="60" fill="#DCE6F2" opacity="0.55" />
      <ellipse cx="48" cy="49" rx="28" ry="3.5" fill="#5A2A16" opacity="0.55" />

      <!-- Dark cola liquid -->
      <rect y="49" width="96" height="170" :fill="`url(#${id('cola')})`" />

      <!-- Wide wrap-around blue Pepsi label -->
      <rect y="84" width="96" height="74" :fill="`url(#${id('label')})`" />
      <rect y="84" width="96" height="1.5" fill="#93C5FD" opacity="0.45" />
      <rect y="156.5" width="96" height="1.5" fill="#062859" opacity="0.65" />

      <g transform="translate(49 115) scale(14.5)">
        <PepsiMarkShapes :stroke="0.12" />
      </g>
      <text
        x="48"
        y="146"
        text-anchor="middle"
        font-family="Orbitron, Montserrat, system-ui, sans-serif"
        font-weight="800"
        font-size="8.2"
        letter-spacing="0.8"
        fill="#fff"
      >
        PEPSI
      </text>

      <!-- Cylindrical plastic highlights -->
      <rect width="96" height="218" :fill="`url(#${id('shine')})`" />
    </g>

    <!-- Ribbed blue bottle cap & neck ring -->
    <rect x="33" y="4" width="30" height="17" rx="2.5" :fill="capColor" />
    <rect x="33" y="4" width="30" height="17" rx="2.5" :fill="`url(#${id('shine')})`" opacity="0.55" />
    <rect x="31.5" y="19.5" width="33" height="3.2" rx="1.2" fill="#0D47A1" />
    <rect x="34" y="25" width="28" height="2" rx="1" fill="#B8C7D9" opacity="0.8" />
  </svg>
</template>
