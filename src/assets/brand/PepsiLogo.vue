<script setup lang="ts">
import PepsiGlobe from './PepsiGlobe.vue'

withDefaults(defineProps<{ size?: 'sm' | 'md' }>(), { size: 'md' })
</script>

<template>
  <span class="inline-flex items-center gap-2">
    <PepsiGlobe :class="size === 'sm' ? 'h-6 w-6' : 'h-[31px] w-[31px]'" />
    <span
      class="font-display font-extrabold italic leading-none tracking-[-0.01em] text-theme-ink"
      :class="size === 'sm' ? 'text-base' : 'text-[19px]'"
    >
      PEPSI
    </span>
  </span>
</template>
