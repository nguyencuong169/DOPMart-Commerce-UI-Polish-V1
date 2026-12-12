<script setup lang="ts">
import PepsiMarkShapes from './PepsiMarkShapes.vue'

/** Stand-alone Pepsi rebrand mark (red disc + offset ring + small ring). */
withDefaults(
  defineProps<{
    disc?: string
    ring?: string
    ringFill?: string | null
    title?: string
  }>(),
  { disc: '#E32934', ring: '#FFFFFF', ringFill: null, title: undefined },
)
</script>

<template>
  <svg viewBox="-1.5 -1.4 2.9 2.9" :role="title ? 'img' : undefined" :aria-hidden="title ? undefined : 'true'">
    <title v-if="title">{{ title }}</title>
    <PepsiMarkShapes :disc="disc" :ring="ring" :ring-fill="ringFill" />
  </svg>
</template>
