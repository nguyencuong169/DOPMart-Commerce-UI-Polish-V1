<script setup lang="ts">
import { computed } from 'vue'
import { useTweenedNumber } from '@/composables/useTweenedNumber'

/**
 * Serving-size spec box matching Reference Image 2 (desktop) & Mobile Detail:
 * - Desktop: compact portrait box (`~136px × 166px`) flush to `bottom: 0` and
 *   aligned to `right: 5.5%` (right edge of `BUY PRODUCTS`), with 2-line
 *   `1 serving / per container` caption and `17px` bottom color strip.
 * - Mobile: two compact stacked boxes (`w-[92px]`) flush to the right edge.
 */
const props = defineProps<{
  ml: number
  calories: number
  servings: string
  variant: 'desktop' | 'mobile'
}>()

const mlShown = useTweenedNumber(() => props.ml, 360)
const calShown = useTweenedNumber(() => props.calories, 360)
const ml = computed(() => Math.round(mlShown.value))
const cal = computed(() => Math.round(calShown.value))

const formattedServings = computed(() =>
  props.servings === '1 serving per container' ? '1 serving\nper container' : props.servings,
)
</script>

<template>
  <div
    v-if="variant === 'desktop'"
    class="flex h-[clamp(9.4rem,20.5dvh,10.8rem)] w-[clamp(7.8rem,9.6vw,8.9rem)] flex-col overflow-hidden bg-theme-badge text-white transition-colors duration-300"
  >
    <div class="flex flex-1 flex-col justify-center px-5">
      <p class="tabular font-display text-[clamp(1.2rem,1.55vw,1.45rem)] font-bold leading-none tracking-[-0.01em]">
        {{ ml }}<span class="ml-1 text-[0.86em] font-bold">ml</span>
      </p>
      <p class="mt-2 text-[9px] font-medium text-white/80">Serving Size,</p>
      <p class="mt-3 whitespace-pre-line text-[8.5px] leading-[1.35] text-white/70">
        {{ formattedServings }}
      </p>
    </div>
    <div class="h-[17px] bg-theme-badge-strip transition-colors duration-300" />
  </div>

  <div v-else class="flex flex-col items-stretch text-white">
    <div class="bg-theme-badge px-3.5 py-2 transition-colors duration-300">
      <p class="tabular font-display text-[14.5px] font-bold leading-none">
        {{ ml }}<span class="ml-0.5 text-[12.5px] font-semibold">ml</span>
      </p>
      <p class="mt-0.5 text-[8px] font-normal text-white/75">Serving Size</p>
    </div>
    <div class="bg-theme-badge-strip px-3.5 py-2 transition-colors duration-300">
      <p class="tabular font-display text-[14.5px] font-bold leading-none">
        {{ cal }}<span class="ml-0.5 text-[12.5px] font-semibold">cl</span>
      </p>
      <p class="mt-0.5 text-[8px] font-normal text-white/75">Per Serving</p>
    </div>
  </div>
</template>
