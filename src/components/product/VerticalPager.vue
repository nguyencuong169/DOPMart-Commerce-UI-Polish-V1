<script setup lang="ts">
import { computed } from 'vue'
import LineArrow from './LineArrow.vue'

/**
 * Razor-thin vertical "01 ─ 02" / "01 ─ 03" progress pager matching the Home
 * and Catalogue references (a thin sliding white bar segment over a dim track,
 * NO bulky glowing circle ball), optionally flanked by delicate up/down line arrows.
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
const segHeightPct = computed(() => 100 / Math.max(1, props.count))
const segTopPct = computed(() => (props.count <= 1 ? 0 : (props.index / props.count) * 100))

function step(delta: 1 | -1): void {
  const next = (props.index + delta + props.count) % props.count
  emit('go', next)
}
</script>

<template>
  <nav :aria-label="`${label} pager`" class="flex flex-col items-center gap-2.5 text-theme-ink">
    <button
      v-if="arrows"
      type="button"
      class="grid h-7 w-7 place-items-center opacity-55 transition hover:-translate-y-0.5 hover:opacity-100"
      :aria-label="`Previous ${label.toLowerCase()}`"
      @click="step(-1)"
    >
      <LineArrow dir="up" />
    </button>

    <span class="tabular font-display text-[9px] font-semibold tracking-[0.14em] text-theme-ink/80">
      {{ pad(index + 1) }}
    </span>

    <div class="relative h-[clamp(6.5rem,18dvh,9.5rem)] w-px bg-theme-ink/25">
      <button
        v-for="n in count"
        :key="n"
        type="button"
        class="absolute left-1/2 z-10 w-6 -translate-x-1/2"
        :style="{
          top: `${((n - 1) / count) * 100}%`,
          height: `${segHeightPct}%`,
        }"
        :aria-label="`Go to ${label.toLowerCase()} ${n}`"
        :aria-current="n - 1 === index ? 'true' : undefined"
        @click="emit('go', n - 1)"
      />
      <span
        class="pointer-events-none absolute left-1/2 w-[1.5px] -translate-x-1/2 bg-theme-ink transition-[top] duration-300 ease-out"
        :style="{
          top: `${segTopPct}%`,
          height: `${segHeightPct}%`,
        }"
      />
    </div>

    <span class="tabular font-display text-[9px] font-semibold tracking-[0.14em] text-theme-ink/45">
      {{ pad(count) }}
    </span>

    <button
      v-if="arrows"
      type="button"
      class="grid h-7 w-7 place-items-center opacity-55 transition hover:translate-y-0.5 hover:opacity-100"
      :aria-label="`Next ${label.toLowerCase()}`"
      @click="step(1)"
    >
      <LineArrow dir="down" />
    </button>
  </nav>
</template>
