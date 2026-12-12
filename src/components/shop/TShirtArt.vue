<script setup lang="ts">
import { useId } from 'vue'

/**
 * Pepsi T-Shirt artwork matching Reference Image 3:
 * Royal blue tee with large crimson upper-right graphic field, bold white
 * swooping '6'-ribbon loop, and centered white PEPSI wordmark inside the disc.
 */
const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
const id = (name: string): string => `tee-${uid}-${name}`

const TEE =
  'M60 22 L82 13 C90 25 110 25 118 13 L140 22 L180 50 L161 84 L145 74 L146 188 C118 193 82 193 54 188 L55 74 L39 84 L20 50 Z'
</script>

<template>
  <svg viewBox="0 0 200 198" class="block h-auto w-full" aria-hidden="true">
    <defs>
      <clipPath :id="id('clip')"><path :d="TEE" /></clipPath>
      <linearGradient :id="id('fold')" x1="0" x2="1">
        <stop offset="0" stop-color="#000" stop-opacity="0.28" />
        <stop offset="0.24" stop-color="#fff" stop-opacity="0.08" />
        <stop offset="0.5" stop-color="#000" stop-opacity="0" />
        <stop offset="0.76" stop-color="#fff" stop-opacity="0.07" />
        <stop offset="1" stop-color="#000" stop-opacity="0.32" />
      </linearGradient>
    </defs>

    <g :clip-path="`url(#${id('clip')})`">
      <!-- Royal blue cotton body -->
      <rect width="200" height="198" fill="#135CC5" />

      <!-- Crimson upper-right shoulder & sleeve color-block (matching Image 3 T-shirt) -->
      <path d="M104 0 H200 V116 C158 118 116 98 104 54 Z" fill="#C81D2B" />

      <!-- Bold white swooping '6'-ribbon + offset smaller lower-left loop -->
      <circle cx="116" cy="78" r="34" fill="#C81D2B" />
      <path d="M104 8 C92 36 84 62 86 84" fill="none" stroke="#F4F7FB" stroke-width="10" stroke-linecap="round" />
      <circle cx="116" cy="78" r="34" fill="none" stroke="#F4F7FB" stroke-width="9.5" />
      <circle cx="101" cy="113" r="18" fill="none" stroke="#F4F7FB" stroke-width="8.5" />

      <!-- Small PEPSI chest print inside the crimson circle -->
      <text
        x="116"
        y="81"
        text-anchor="middle"
        font-family="Orbitron, Montserrat, system-ui, sans-serif"
        font-weight="800"
        font-size="8.5"
        letter-spacing="0.8"
        fill="#FFFFFF"
      >
        PEPSI
      </text>

      <!-- Subtle fabric folds -->
      <path d="M56 72 L42 82" stroke="#000" stroke-opacity="0.18" stroke-width="2" />
      <path d="M144 72 L158 82" stroke="#000" stroke-opacity="0.18" stroke-width="2" />
      <path d="M72 108 C78 138 74 164 70 190" stroke="#000" stroke-opacity="0.1" stroke-width="4" fill="none" />
      <rect width="200" height="198" :fill="`url(#${id('fold')})`" />
    </g>

    <!-- Ribbed crew collar -->
    <path d="M82 13 C90 27 110 27 118 13" fill="none" stroke="#0D47A1" stroke-width="4" />
  </svg>
</template>
