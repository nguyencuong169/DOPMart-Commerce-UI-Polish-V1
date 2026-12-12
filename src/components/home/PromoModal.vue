<script setup lang="ts">
import { onBeforeUnmount, ref, toRef, watch } from 'vue'
import { X, Play, Pause, ArrowRight } from 'lucide-vue-next'
import { RouterLink } from 'vue-router'
import { useOverlay } from '@/composables/useOverlay'
import { FLAVORS } from '@/data/products'
import CanVisual from '@/components/product/CanVisual.vue'

const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{ close: [] }>()

const panel = ref<HTMLElement | null>(null)
useOverlay(toRef(props, 'open'), () => emit('close'), panel)

const playing = ref(true)
const slide = ref(0)
let timer: number | undefined

const REEL = [
  {
    eyebrow: '01 · THE REBRAND',
    title: 'For The Love Of It.',
    copy: 'A sharper globe, deeper cobalt aluminum, and bold geometric typography across every can.',
    flavor: FLAVORS[0]!,
  },
  {
    eyebrow: '02 · ZERO SUGAR',
    title: 'Maximum Taste. Zero Compromise.',
    copy: 'Matte obsidian aluminum paired with high-contrast crimson detailing.',
    flavor: FLAVORS[1]!,
  },
  {
    eyebrow: '03 · HERITAGE SINCE 1893',
    title: 'From Brad’s Drink To Global Icon.',
    copy: 'Crafted in New Bern, North Carolina — reimagined for a new generation.',
    flavor: FLAVORS[3]!,
  },
] as const

function startTimer(): void {
  window.clearInterval(timer)
  timer = window.setInterval(() => {
    if (playing.value) slide.value = (slide.value + 1) % REEL.length
  }, 3800)
}

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      slide.value = 0
      playing.value = true
      startTimer()
    } else {
      window.clearInterval(timer)
    }
  },
)

onBeforeUnmount(() => window.clearInterval(timer))
</script>

<template>
  <Teleport to="body">
    <Transition name="fade">
      <div
        v-if="open"
        class="fixed inset-0 z-[65] flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
        @click.self="emit('close')"
      >
        <div
          ref="panel"
          tabindex="-1"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reel-title"
          class="relative w-full max-w-3xl overflow-hidden rounded-3xl bg-[#071E3D] text-white shadow-2xl ring-1 ring-white/15 outline-none"
        >
          <div class="flex items-center justify-between border-b border-white/10 px-6 py-4">
            <span class="eyebrow text-white/70">Pepsi Brand Reel · Concept Film</span>
            <button
              type="button"
              class="flex h-9 w-9 items-center justify-center rounded-full text-white/75 transition hover:bg-white/10 hover:text-white"
              aria-label="Close promo reel"
              @click="emit('close')"
            >
              <X class="h-5 w-5" />
            </button>
          </div>

          <div
            class="relative grid items-center gap-6 px-7 py-10 transition-colors duration-700 sm:grid-cols-[1.2fr_0.8fr] sm:px-10"
            :style="{ background: `radial-gradient(80% 90% at 80% 45%, ${REEL[slide]!.flavor.theme.bg2}, ${REEL[slide]!.flavor.theme.bg})` }"
          >
            <div>
              <p class="eyebrow text-white/70">{{ REEL[slide]!.eyebrow }}</p>
              <h2 id="reel-title" class="text-display mt-3 text-3xl sm:text-4xl">{{ REEL[slide]!.title }}</h2>
              <p class="mt-4 max-w-[38ch] text-sm leading-relaxed text-white/80">{{ REEL[slide]!.copy }}</p>

              <div class="mt-8 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  class="pill border-2 border-white bg-white px-5 py-2.5 text-black hover:bg-transparent hover:text-white"
                  @click="playing = !playing"
                >
                  <Pause v-if="playing" class="h-3.5 w-3.5" />
                  <Play v-else class="h-3.5 w-3.5" />
                  {{ playing ? 'Pause Reel' : 'Play Reel' }}
                </button>
                <RouterLink
                  :to="`/products/${REEL[slide]!.flavor.id}`"
                  class="pill border-2 border-white/40 px-5 py-2.5 text-white hover:border-white"
                  @click="emit('close')"
                >
                  Explore {{ REEL[slide]!.flavor.shortName }}
                  <ArrowRight class="h-3.5 w-3.5" />
                </RouterLink>
              </div>
            </div>

            <div class="mx-auto w-36 sm:w-44">
              <Transition name="fade" mode="out-in">
                <CanVisual :key="REEL[slide]!.flavor.id" :flavor="REEL[slide]!.flavor" shadow="cast" interactive />
              </Transition>
            </div>
          </div>

          <div class="flex items-center justify-between gap-4 bg-black/35 px-6 py-4">
            <div class="flex flex-1 gap-2">
              <button
                v-for="(item, idx) in REEL"
                :key="item.eyebrow"
                type="button"
                class="h-1.5 flex-1 overflow-hidden rounded-full bg-white/20 transition"
                :aria-label="`Jump to chapter ${idx + 1}: ${item.title}`"
                @click="slide = idx"
              >
                <span
                  class="block h-full rounded-full bg-white transition-all duration-500"
                  :class="idx === slide ? 'w-full' : idx < slide ? 'w-full opacity-50' : 'w-0'"
                />
              </button>
            </div>
            <span class="tabular text-xs font-semibold text-white/60">0{{ slide + 1 }} / 0{{ REEL.length }}</span>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
