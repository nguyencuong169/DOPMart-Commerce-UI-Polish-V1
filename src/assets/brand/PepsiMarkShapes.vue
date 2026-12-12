<script setup lang="ts">
/**
 * The rebrand mark in unit space: a filled disc, an offset ring that frames it
 * and a small ring tucked into the lower-left. Rendered as a `<g>` so it can
 * be dropped into any SVG (cans, bottles, tees, decks, the logo).
 */
withDefaults(
  defineProps<{
    disc?: string
    ring?: string
    /** Fill of the small ring; `null` keeps it hollow. */
    ringFill?: string | null
    stroke?: number
  }>(),
  { disc: '#E32934', ring: '#FFFFFF', ringFill: null, stroke: 0.1 },
)
</script>

<template>
  <g>
    <circle r="1" :fill="disc" />
    <circle cx="0.05" cy="-0.05" r="1.24" fill="none" :stroke="ring" :stroke-width="stroke" />
    <circle
      cx="-0.93"
      cy="0.9"
      r="0.44"
      :fill="ringFill ?? 'none'"
      :stroke="ring"
      :stroke-width="stroke"
    />
  </g>
</template>
