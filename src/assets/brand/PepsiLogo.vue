<script setup lang="ts">
import PepsiGlobe from './PepsiGlobe.vue'

withDefaults(defineProps<{ size?: 'sm' | 'md' }>(), { size: 'md' })
</script>

<template>
  <span class="inline-flex items-center gap-2.5">
    <PepsiGlobe ring :class="size === 'sm' ? 'h-7 w-7' : 'h-9 w-9'" />
    <span
      class="font-display font-black italic leading-none tracking-[-0.02em] text-theme-ink"
      :class="size === 'sm' ? 'text-lg' : 'text-[22px]'"
    >
      PEPSI
    </span>
  </span>
</template>
