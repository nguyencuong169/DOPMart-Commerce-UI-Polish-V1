<script setup lang="ts">
import { useId } from 'vue'
import PepsiMarkShapes from '@/assets/brand/PepsiMarkShapes.vue'

const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
const id = (name: string): string => `tee-${uid}-${name}`

const BODY = 'M62 22 L84 14 C90 26 110 26 116 14 L138 22 L144 72 L144 184 C120 190 80 190 56 184 L56 72 Z'
const SLEEVE_L = 'M62 22 L22 46 L40 80 L56 72 Z'
const SLEEVE_R = 'M138 22 L178 46 L160 80 L144 72 Z'
</script>

<template>
  <svg viewBox="0 0 200 200" class="block h-auto w-full overflow-visible" aria-hidden="true">
    <defs>
      <linearGradient :id="id('fold')" x1="0" x2="1">
        <stop offset="0" stop-color="#000" stop-opacity="0.35" />
        <stop offset="0.25" stop-color="#fff" stop-opacity="0.07" />
        <stop offset="0.5" stop-color="#000" stop-opacity="0" />
        <stop offset="0.78" stop-color="#fff" stop-opacity="0.06" />
        <stop offset="1" stop-color="#000" stop-opacity="0.4" />
      </linearGradient>
      <linearGradient :id="id('vfold')" x1="0" x2="0" y1="0" y2="1">
        <stop offset="0" stop-color="#fff" stop-opacity="0.08" />
        <stop offset="1" stop-color="#000" stop-opacity="0.25" />
      </linearGradient>
      <clipPath :id="id('clip')">
        <path :d="BODY" />
        <path :d="SLEEVE_L" />
        <path :d="SLEEVE_R" />
      </clipPath>
      <filter :id="id('soft')" x="-20%" y="-20%" width="140%" height="160%">
        <feGaussianBlur stdDeviation="6" />
      </filter>
    </defs>

    <ellipse cx="100" cy="192" rx="62" ry="5" fill="#000" opacity="0.5" :filter="`url(#${id('soft')})`" />

    <g :clip-path="`url(#${id('clip')})`">
      <path :d="BODY" fill="#1565C8" />
      <path :d="SLEEVE_L" fill="#D81F2D" />
      <path :d="SLEEVE_R" fill="#D81F2D" />
      <path d="M70 100 C80 130 76 160 72 190" stroke="#000" stroke-opacity="0.12" stroke-width="5" fill="none" />
      <path d="M132 96 C124 126 128 160 130 190" stroke="#000" stroke-opacity="0.1" stroke-width="4" fill="none" />

      <g transform="translate(100 88) scale(19)">
        <PepsiMarkShapes :stroke="0.12" />
      </g>
      <text
        x="100"
        y="132"
        text-anchor="middle"
        font-family="Montserrat, system-ui, sans-serif"
        font-weight="800"
        font-style="italic"
        font-size="14"
        fill="#fff"
      >
        PEPSI
      </text>

      <rect width="200" height="200" :fill="`url(#${id('fold')})`" />
      <rect width="200" height="200" :fill="`url(#${id('vfold')})`" />
    </g>

    <path d="M84 14 C90 28 110 28 116 14" fill="none" stroke="#000" stroke-opacity="0.35" stroke-width="3.5" />
    <path d="M84 14 C90 26 110 26 116 14" fill="none" stroke="#0E4FA6" stroke-width="2" />
  </svg>
</template>
