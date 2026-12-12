<script setup lang="ts">
import { computed } from 'vue'
import PepsiGlobe from '@/assets/brand/PepsiGlobe.vue'
import { curtainColors, curtainPhase } from '@/composables/useCurtain'

/**
 * Full-screen blue gradient panel that slides over the page during route
 * changes and during the first load (with a pulsing mark), so the user never
 * sees an abrupt swap.
 */
const style = computed(() => ({
  backgroundColor: curtainColors.value.from,
  backgroundImage: `radial-gradient(80% 70% at 70% 30%, ${curtainColors.value.to} 0%, transparent 70%)`,
}))
</script>

<template>
  <div
    class="curtain pointer-events-none fixed inset-0 z-[80] grid place-items-center"
    :class="{ 'pointer-events-auto': curtainPhase !== 'idle' }"
    :style="style"
    :data-phase="curtainPhase"
    aria-hidden="true"
  >
    <PepsiGlobe class="mark-pulse h-16 w-16" />
  </div>
</template>
