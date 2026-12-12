<script setup lang="ts">
import LineArrow from './LineArrow.vue'
import { FLAVORS, type Flavor, type FlavorId } from '@/data/products'

/**
 * Right-hand quick switch on the product page: "NEXT NAME ──→" plus a vertical
 * tick ruler (one long tick = current flavor). Every tick jumps to a flavor.
 */
defineProps<{ activeId: FlavorId; next: Flavor }>()
const emit = defineEmits<{ go: [id: FlavorId] }>()
</script>

<template>
  <div class="flex flex-col items-end gap-[clamp(1.5rem,5dvh,3rem)] text-theme-ink">
    <button
      type="button"
      class="group flex items-center gap-3 font-display text-[11px] font-semibold uppercase tracking-[0.2em] opacity-80 transition hover:opacity-100"
      :aria-label="`Next flavor: ${next.name}`"
      @click="emit('go', next.id)"
    >
      <span>{{ next.shortName.replace(/^Pepsi /, '') }}</span>
      <LineArrow dir="right" class="transition-transform duration-300 group-hover:translate-x-1" />
    </button>

    <ul class="flex flex-col items-end gap-[3px]" role="list">
      <li v-for="f in FLAVORS" :key="f.id">
        <button
          type="button"
          class="group flex h-[clamp(0.9rem,2.4dvh,1.25rem)] w-12 items-center justify-end"
          :aria-label="f.name"
          :aria-current="f.id === activeId ? 'true' : undefined"
          @click="emit('go', f.id)"
        >
          <span
            class="h-px bg-current transition-all duration-500 ease-out-expo group-hover:w-6 group-hover:opacity-100"
            :class="f.id === activeId ? 'w-9 opacity-100' : 'w-3 opacity-45'"
          />
        </button>
      </li>
    </ul>
  </div>
</template>
