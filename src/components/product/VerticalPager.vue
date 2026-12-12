<script setup lang="ts">
import { computed } from 'vue'
import LineArrow from './LineArrow.vue'

/**
 * Vertical "01 ─ 03" pager. The knob rides the line; each segment is a button
 * so the whole rail is clickable. Optional up/down line arrows flank it.
 */
const props = withDefaults(
  defineProps<{
    count: number
    index: number
    arrows?: boolean
    label?: string
  }>(),
  { arrows: false, label: 'Page' },
)

const emit = defineEmits<{ go: [index: number] }>()

const pad = (n: number): string => String(n).padStart(2, '0')
const knobTop = computed(() => (props.count <= 1 ? 0 : (props.index / (props.count - 1)) * 100))
</script>

<template>
  <nav :aria-label="`${label} pager`" class="flex flex-col items-center gap-3 text-theme-ink">
    <button
      v-if="arrows"
      type="button"
      class="grid h-10 w-10 place-items-center opacity-70 transition hover:-translate-y-0.5 hover:opacity-100 disabled:opacity-25 disabled:hover:translate-y-0"
      :disabled="index <= 0"
      :aria-label="`Previous ${label.toLowerCase()}`"
      @click="emit('go', index - 1)"
    >
      <LineArrow dir="up" />
    </button>

    <span class="tabular font-display text-[11px] font-semibold tracking-[0.12em]">{{ pad(index + 1) }}</span>

    <div class="relative h-24 w-px bg-theme-ink/30 lg:h-[clamp(5rem,14dvh,8.5rem)]">
      <button
        v-for="n in count"
        :key="n"
        type="button"
        class="absolute left-1/2 z-10 h-6 w-6 -translate-x-1/2 -translate-y-1/2"
        :style="{ top: `${count <= 1 ? 0 : ((n - 1) / (count - 1)) * 100}%` }"
        :aria-label="`Go to ${label.toLowerCase()} ${n}`"
        :aria-current="n - 1 === index ? 'true' : undefined"
        @click="emit('go', n - 1)"
      />
      <span
        class="pointer-events-none absolute left-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-theme-ink shadow-[0_0_0_4px_rgb(255_255_255_/_0.18)] transition-[top] duration-500 ease-out-expo"
        :style="{ top: `${knobTop}%` }"
      />
    </div>

    <span class="tabular font-display text-[11px] font-semibold tracking-[0.12em] opacity-50">{{ pad(count) }}</span>

    <button
      v-if="arrows"
      type="button"
      class="grid h-10 w-10 place-items-center opacity-70 transition hover:translate-y-0.5 hover:opacity-100 disabled:opacity-25 disabled:hover:translate-y-0"
      :disabled="index >= count - 1"
      :aria-label="`Next ${label.toLowerCase()}`"
      @click="emit('go', index + 1)"
    >
      <LineArrow dir="down" />
    </button>
  </nav>
</template>
