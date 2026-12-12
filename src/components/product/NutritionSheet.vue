<script setup lang="ts">
import { ref, toRef } from 'vue'
import { X } from 'lucide-vue-next'
import type { Flavor, VolumeOption } from '@/data/products'
import { useOverlay } from '@/composables/useOverlay'
import NutritionBar from './NutritionBar.vue'

/** Mobile bottom sheet opened by the "i" button: ingredients + nutrition. */
const props = defineProps<{ open: boolean; flavor: Flavor; volume: VolumeOption }>()
const emit = defineEmits<{ close: [] }>()

const panel = ref<HTMLElement | null>(null)
useOverlay(toRef(props, 'open'), () => emit('close'), panel)
</script>

<template>
  <Teleport to="body">
    <Transition name="fade">
      <div v-if="open" class="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm lg:hidden" aria-hidden="true" @click="emit('close')" />
    </Transition>
    <Transition
      enter-active-class="transition-transform duration-500 ease-out-expo"
      enter-from-class="translate-y-full"
      leave-active-class="transition-transform duration-300 ease-in"
      leave-to-class="translate-y-full"
    >
      <section
        v-if="open"
        ref="panel"
        tabindex="-1"
        role="dialog"
        aria-modal="true"
        :aria-label="`${flavor.name} ingredients and nutrition`"
        class="fixed inset-x-0 bottom-0 z-50 max-h-[86dvh] overflow-y-auto rounded-t-3xl bg-theme-bg px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-4 text-theme-ink shadow-2xl outline-none ring-1 ring-white/10 lg:hidden"
      >
        <div class="mx-auto mb-4 h-1 w-10 rounded-full bg-white/30" aria-hidden="true" />
        <div class="mb-4 flex items-start justify-between gap-4">
          <h2 class="font-display text-2xl font-semibold">{{ flavor.name }}</h2>
          <button type="button" class="icon-btn -mr-2 -mt-1" aria-label="Close" @click="emit('close')">
            <X class="h-5 w-5" />
          </button>
        </div>
        <p class="mb-5 text-xs leading-relaxed text-white/75">{{ flavor.ingredients }}</p>
        <NutritionBar :flavor="flavor" :volume="volume" stacked />
      </section>
    </Transition>
  </Teleport>
</template>
