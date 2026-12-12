<script setup lang="ts">
import LineArrow from './LineArrow.vue'
import { FLAVORS, type Flavor, type FlavorId } from '@/data/products'

/**
 * Right-hand quick switch on the product page: "NEXT NAME →" plus a fine
 * 15-tick vertical precision scale (8 clickable flavor slots with intermediate
 * minor ticks, and one longer 18px active tick) matching Reference Image 2.
 */
defineProps<{ activeId: FlavorId; next: Flavor }>()
const emit = defineEmits<{ go: [id: FlavorId] }>()
</script>

<template>
  <div class="flex flex-col items-end gap-[clamp(1.75rem,5.5dvh,3.25rem)] text-theme-ink">
    <button
      type="button"
      class="group flex items-center gap-2.5 font-display text-[8.5px] font-semibold uppercase tracking-[0.15em] text-theme-ink/70 transition hover:text-theme-ink"
      :aria-label="`Next flavor: ${next.name}`"
      @click="emit('go', next.id)"
    >
      <span>{{ next.shortName.replace(/^Pepsi /, '') }}</span>
      <LineArrow dir="right" class="transition-transform duration-200 group-hover:translate-x-0.5" />
    </button>

    <ul class="flex flex-col items-end" role="list">
      <template v-for="(f, idx) in FLAVORS" :key="f.id">
        <li>
          <button
            type="button"
            class="group flex h-[11px] w-9 items-center justify-end"
            :aria-label="f.name"
            :aria-current="f.id === activeId ? 'true' : undefined"
            @click="emit('go', f.id)"
          >
            <span
              class="h-px bg-current transition-all duration-300 ease-out group-hover:w-3.5 group-hover:opacity-90"
              :class="f.id === activeId ? 'w-[18px] opacity-90' : 'w-[5.5px] opacity-35'"
            />
          </button>
        </li>
        <!-- Decorative intermediate precision tick between flavor slots -->
        <li v-if="idx < FLAVORS.length - 1" aria-hidden="true" class="flex h-[9px] items-center justify-end">
          <span class="h-px w-[5px] bg-current opacity-25" />
        </li>
      </template>
    </ul>
  </div>
</template>
