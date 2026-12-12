<script setup lang="ts">
import { computed } from 'vue'
import { useTweenedNumber } from '@/composables/useTweenedNumber'

/**
 * Serving-size spec box. Desktop: one portrait box flush to the bottom-right
 * corner of the screen. Mobile: two stacked boxes flush to the right edge
 * ("330 ml / Serving Size" + "150 cl / Per Serving").
 */
const props = defineProps<{
  ml: number
  calories: number
  servings: string
  variant: 'desktop' | 'mobile'
}>()

const mlShown = useTweenedNumber(() => props.ml)
const calShown = useTweenedNumber(() => props.calories)
const ml = computed(() => Math.round(mlShown.value))
const cal = computed(() => Math.round(calShown.value))
</script>

<template>
  <div
    v-if="variant === 'desktop'"
    class="flex h-[clamp(13rem,28dvh,17rem)] w-[clamp(11rem,13vw,14rem)] flex-col overflow-hidden bg-theme-badge text-white"
  >
    <div class="flex flex-1 flex-col justify-center px-[clamp(1rem,1.5vw,1.5rem)]">
      <p class="tabular font-display text-[clamp(1.9rem,3vw,2.9rem)] font-semibold leading-none">
        {{ ml }}<span class="ml-1 text-[0.5em] font-medium">ml</span>
      </p>
      <p class="mt-3 text-[clamp(0.7rem,0.85vw,0.85rem)] font-semibold">Serving Size,</p>
      <p class="mt-1 text-[clamp(0.62rem,0.72vw,0.75rem)] leading-snug text-white/65">{{ servings }}</p>
    </div>
    <div class="h-[clamp(0.6rem,1.4dvh,0.9rem)] bg-theme-badge-strip" />
  </div>

  <div v-else class="flex flex-col items-stretch text-white">
    <div class="bg-theme-badge px-4 py-2.5">
      <p class="tabular font-display text-2xl font-semibold leading-none">
        {{ ml }}<span class="ml-1 text-sm font-medium">ml</span>
      </p>
      <p class="mt-1 text-[10px] font-medium text-white/80">Serving Size</p>
    </div>
    <div class="bg-theme-badge-strip px-4 py-2.5">
      <p class="tabular font-display text-2xl font-semibold leading-none">
        {{ cal }}<span class="ml-1 text-sm font-medium">cl</span>
      </p>
      <p class="mt-1 text-[10px] font-medium text-white/80">Per Serving</p>
    </div>
  </div>
</template>
