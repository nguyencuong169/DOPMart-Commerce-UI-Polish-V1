<script setup lang="ts">
import { ref, toRef } from 'vue'
import { RouterLink } from 'vue-router'
import { X, ArrowRight } from 'lucide-vue-next'
import { FLAVORS, type FlavorId } from '@/data/products'
import { useOverlay } from '@/composables/useOverlay'
import CanVisual from '@/components/product/CanVisual.vue'

const props = defineProps<{
  open: boolean
  activeId: FlavorId
}>()

const emit = defineEmits<{
  close: []
  select: [id: FlavorId]
}>()

const panel = ref<HTMLElement | null>(null)
useOverlay(toRef(props, 'open'), () => emit('close'), panel)

function choose(id: FlavorId): void {
  emit('select', id)
  emit('close')
}
</script>

<template>
  <Teleport to="body">
    <Transition name="fade">
      <div v-if="open" class="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm lg:hidden" aria-hidden="true" @click="emit('close')" />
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
        aria-label="All Pepsi flavors"
        class="fixed inset-x-0 bottom-0 z-50 max-h-[82dvh] overflow-y-auto rounded-t-3xl bg-[#003F80] px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-4 text-white shadow-2xl outline-none lg:hidden"
      >
        <div class="mx-auto mb-4 h-1 w-10 rounded-full bg-white/30" aria-hidden="true" />
        <div class="mb-5 flex items-center justify-between">
          <div>
            <p class="eyebrow text-white/60">Pepsi Lineup</p>
            <h2 class="font-display text-xl font-extrabold">All 8 Flavors</h2>
          </div>
          <div class="flex items-center gap-2">
            <RouterLink
              to="/products"
              class="inline-flex items-center gap-1 rounded-full bg-white/10 px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-white/90"
              @click="emit('close')"
            >
              Full grid <ArrowRight class="h-3 w-3" />
            </RouterLink>
            <button type="button" class="flex h-9 w-9 items-center justify-center rounded-full bg-white/10" aria-label="Close flavors drawer" @click="emit('close')">
              <X class="h-4 w-4" />
            </button>
          </div>
        </div>

        <div class="grid grid-cols-2 gap-3">
          <button
            v-for="flavor in FLAVORS"
            :key="flavor.id"
            type="button"
            class="flex flex-col items-center rounded-2xl p-3 text-center ring-1 transition"
            :class="flavor.id === activeId ? 'bg-white/15 ring-white' : 'bg-black/20 ring-white/10 hover:bg-white/10'"
            @click="choose(flavor.id)"
          >
            <CanVisual :flavor="flavor" :condensation="false" class="w-16" />
            <span class="mt-2 font-display text-xs font-bold">{{ flavor.shortName }}</span>
          </button>
        </div>
      </section>
    </Transition>
  </Teleport>
</template>
