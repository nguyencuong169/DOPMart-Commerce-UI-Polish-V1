<script setup lang="ts">
import { computed } from 'vue'
import { useTweenedNumber } from '@/composables/useTweenedNumber'

/** One nutrition tile: label, tweened value + unit and a daily-value strip. */
const props = defineProps<{
  label: string
  value: number
  unit: string
  /** Percent of the daily value; shown with one decimal only when fractional. */
  percent: number
  highlight?: boolean
  decimals?: number
}>()

const shown = useTweenedNumber(() => props.value)
const valueText = computed(() => shown.value.toFixed(props.decimals ?? 0).replace(/\.0$/, ''))
const percentText = computed(() => `${Number.isInteger(props.percent) ? props.percent : props.percent.toFixed(1)}%`)
</script>

<template>
  <div
    class="flex min-w-0 flex-col overflow-hidden text-white transition-colors duration-500"
    :class="highlight ? 'bg-theme-surface' : 'bg-white/[0.12]'"
  >
    <div class="flex flex-1 flex-col justify-between gap-2 px-[clamp(0.55rem,0.8vw,0.9rem)] pb-2 pt-[clamp(0.55rem,1.1dvh,0.9rem)]">
      <p class="text-[clamp(0.55rem,0.62vw,0.7rem)] font-medium leading-tight text-white/75">{{ label }}</p>
      <p class="tabular flex items-baseline gap-1 font-display font-semibold leading-none">
        <span class="text-[clamp(1.2rem,1.9vw,1.9rem)]">{{ valueText }}</span>
        <span class="text-[clamp(0.6rem,0.7vw,0.75rem)] font-medium text-white/80">{{ unit }}</span>
      </p>
    </div>
    <p
      class="tabular px-[clamp(0.55rem,0.8vw,0.9rem)] py-[3px] text-[clamp(0.55rem,0.65vw,0.7rem)] font-semibold transition-colors duration-500"
      :class="highlight ? 'bg-theme-strip' : 'bg-theme-cell'"
    >
      {{ percentText }}
    </p>
  </div>
</template>
