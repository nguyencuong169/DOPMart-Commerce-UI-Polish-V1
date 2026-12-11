<script setup lang="ts">
import { useId } from 'vue'

/**
 * Pepsi "smile" globe drawn in unit space (viewBox -1..1).
 * Colors are overridable so the mark can be re-tinted per flavor.
 */
withDefaults(
  defineProps<{
    top?: string
    bottom?: string
    band?: string
    /** Draw a thin outer ring (used in the nav and on dark surfaces). */
    ring?: boolean
    title?: string
  }>(),
  {
    top: '#E32934',
    bottom: '#005CB9',
    band: '#FFFFFF',
    ring: false,
    title: undefined,
  },
)

const clipId = `globe-${useId()}`
</script>

<template>
  <svg viewBox="-1.08 -1.08 2.16 2.16" :role="title ? 'img' : undefined" :aria-hidden="title ? undefined : 'true'">
    <title v-if="title">{{ title }}</title>
    <defs>
      <clipPath :id="clipId">
        <circle r="1" />
      </clipPath>
    </defs>
    <g :clip-path="`url(#${clipId})`">
      <rect x="-1" y="-1" width="2" height="2" :fill="band" />
      <path d="M-1,-1 H1 V-0.28 C0.55,0.02 -0.2,0.12 -1,-0.04 Z" :fill="top" />
      <path d="M-1,0.16 C-0.2,0.34 0.5,0.3 1,0.02 V1 H-1 Z" :fill="bottom" />
    </g>
    <circle v-if="ring" r="1.02" fill="none" :stroke="band" stroke-width="0.07" />
  </svg>
</template>
