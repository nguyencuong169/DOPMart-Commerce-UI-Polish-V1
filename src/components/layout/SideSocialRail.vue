<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { ArrowRight } from 'lucide-vue-next'
import { RAIL_STEPS } from '@/router'
import { usePepsiStore } from '@/stores/usePepsiStore'
import SocialLinks from './SocialLinks.vue'

/**
 * Desktop-only chrome: left social rail with a vertical progress track,
 * right "next product" rail that always points to the following flavor.
 */
const route = useRoute()
const store = usePepsiStore()

const step = computed(() => route.meta.railIndex ?? 0)
const progress = computed(() => ((step.value + 1) / RAIL_STEPS) * 100)

const next = computed(() => store.nextFlavor)
const nextLabel = computed(() => next.value.shortName.replace(/^Pepsi /, ''))
</script>

<template>
  <div class="hidden lg:block">
    <!-- Left rail -->
    <aside
      aria-label="Social and page progress"
      class="fixed left-6 top-1/2 z-30 flex -translate-y-1/2 flex-col items-center gap-8 text-theme-ink xl:left-9"
    >
      <SocialLinks vertical />
      <div class="flex flex-col items-center gap-3" aria-hidden="true">
        <span class="tabular font-display text-[10px] font-bold text-theme-ink/70">0{{ step + 1 }}</span>
        <div class="relative h-24 w-px bg-theme-ink/20">
          <div
            class="absolute left-0 top-0 w-px bg-theme-ink transition-[height] duration-700 ease-out-expo"
            :style="{ height: `${progress}%` }"
          />
          <div
            class="absolute -left-[3px] h-[7px] w-[7px] rounded-full bg-theme-accent transition-[top] duration-700 ease-out-expo"
            :style="{ top: `calc(${progress}% - 3px)` }"
          />
        </div>
        <span class="tabular font-display text-[10px] font-bold text-theme-ink/40">0{{ RAIL_STEPS }}</span>
      </div>
    </aside>

    <!-- Right rail -->
    <RouterLink
      :to="`/products/${next.id}`"
      class="group fixed right-5 top-1/2 z-30 flex -translate-y-1/2 flex-col items-center gap-4 rounded-full py-3 text-theme-ink/70 transition-colors hover:text-theme-ink xl:right-8"
      :aria-label="`Next product: ${next.name}`"
    >
      <span class="h-12 w-px bg-current opacity-40 transition-[height] duration-500 ease-out-expo group-hover:h-16" />
      <Transition name="fade" mode="out-in">
        <span :key="next.id" class="eyebrow [writing-mode:vertical-rl]">{{ nextLabel }}</span>
      </Transition>
      <ArrowRight class="h-4 w-4 rotate-90 transition-transform duration-300 group-hover:translate-y-1" />
    </RouterLink>
  </div>
</template>
