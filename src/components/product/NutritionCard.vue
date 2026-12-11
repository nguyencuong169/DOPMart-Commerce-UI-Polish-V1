<script setup lang="ts">
import { computed } from 'vue'
import { useTweenedNumber } from '@/composables/useTweenedNumber'

const props = defineProps<{
  label: string
  value: number
  unit: string
  percent: number
  highlight?: boolean
}>()

const tweened = useTweenedNumber(() => props.value)
const tweenedPct = useTweenedNumber(() => props.percent)
const shown = computed(() => Math.round(tweened.value).toLocaleString('en-US'))
</script>

<template>
  <div
    class="flex h-full flex-col overflow-hidden rounded-sm text-center transition-colors duration-500 ease-out"
    :class="highlight ? 'bg-theme-surface text-white shadow-card' : 'bg-white/10 text-theme-ink backdrop-blur-sm'"
  >
    <div class="flex flex-1 flex-col justify-between gap-1 px-2 pb-2 pt-2.5">
      <span class="min-h-[2.4em] text-[10px] font-medium leading-tight opacity-75">{{ label }}</span>
      <span class="tabular font-display text-xl font-extrabold leading-none sm:text-2xl">
        {{ shown }}<span class="ml-0.5 text-sm font-bold">{{ unit }}</span>
      </span>
    </div>
    <div class="relative h-5 bg-black/20">
      <div
        class="absolute inset-y-0 left-0 bg-white/25 transition-[width] duration-500 ease-out-expo"
        :style="{ width: `${Math.max(tweenedPct, 0)}%` }"
      />
      <span class="tabular relative text-[10px] font-semibold leading-5">{{ Math.round(tweenedPct) }}%</span>
    </div>
  </div>
</template>
