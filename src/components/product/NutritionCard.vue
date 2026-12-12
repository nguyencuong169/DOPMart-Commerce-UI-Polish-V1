<script setup lang="ts">
import { computed } from 'vue'
import { useTweenedNumber } from '@/composables/useTweenedNumber'

/**
 * Compact center-aligned nutrition tile matching Reference Image 2, 4, 5:
 * centered label, centered value+unit (`0 cl`, `0g`, `35mg`), centered % strip.
 */
const props = defineProps<{
  label: string
  value: number
  unit: string
  /** Add a space before the unit (`true` for `150 cl`, `false` for `35mg` / `0g`). */
  spaceUnit?: boolean
  percent: number
  highlight?: boolean
  decimals?: number
}>()

const shown = useTweenedNumber(() => props.value, 360)
const valueText = computed(() => shown.value.toFixed(props.decimals ?? 0).replace(/\.0$/, ''))
const percentText = computed(() => `${Number.isInteger(props.percent) ? props.percent : props.percent.toFixed(1)}%`)
</script>

<template>
  <div
    class="flex min-w-0 flex-col overflow-hidden text-center text-white transition-colors duration-300"
    :class="highlight ? 'bg-theme-surface' : 'bg-white/[0.11]'"
  >
    <div class="flex flex-1 flex-col items-center justify-between px-1.5 pb-2 pt-2.5">
      <p class="whitespace-pre-line text-[8.5px] font-medium leading-[1.2] text-white/75">
        {{ label }}
      </p>
      <p class="tabular mt-1.5 font-display text-[17px] font-bold leading-none tracking-[-0.01em] text-white">
        <span>{{ valueText }}</span><span class="text-[14px] font-semibold">{{ spaceUnit ? ` ${unit}` : unit }}</span>
      </p>
    </div>
    <p
      class="tabular py-[3.5px] text-center text-[8.5px] font-semibold text-white/90 transition-colors duration-300"
      :class="highlight ? 'bg-theme-strip' : 'bg-theme-cell'"
    >
      {{ percentText }}
    </p>
  </div>
</template>
