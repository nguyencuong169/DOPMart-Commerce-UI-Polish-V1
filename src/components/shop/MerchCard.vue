<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ChevronLeft, ChevronRight } from 'lucide-vue-next'
import type { MerchItem } from '@/data/products'
import { usePepsiStore } from '@/stores/usePepsiStore'
import TShirtArt from './TShirtArt.vue'
import SkateboardArt from './SkateboardArt.vue'

/**
 * Split studio stage + Pepsi-blue panel merch showcase matching Reference Image 3:
 * - Full-bleed top studio stage on mobile with flush bottom-right black price box
 * - Blue panel below/right with top-right `< >` product-switch squares, 2-line
 *   product heading, 5-column uniform size tiles (or deck dimension tiles), and
 *   slim outlined ADD TO CART pill.
 */
const props = defineProps<{
  item: MerchItem
  direction?: 1 | -1
}>()

const emit = defineEmits<{
  prev: []
  next: []
}>()

const store = usePepsiStore()
const selectedOption = ref(props.item.defaultOption)

watch(
  () => props.item.id,
  () => {
    selectedOption.value = props.item.defaultOption
  },
)

const twoLineTitle = computed(() =>
  props.item.id === 'tshirt' ? 'New Pepsi\nT-Shirt' : 'Pepsi\nSkateboard',
)

function addToCart(): void {
  store.addMerchToCart(props.item.id, selectedOption.value)
}
</script>

<template>
  <article class="flex min-h-dvh flex-col overflow-hidden sm:min-h-0 sm:shadow-[0_32px_80px_-24px_rgba(0,0,0,0.75)] lg:grid lg:grid-cols-[1fr_1.05fr]">
    <!-- Top (mobile) / Left (desktop): studio stage + flush bottom-right black price tag -->
    <div
      class="merch-stage relative flex min-h-[280px] flex-1 items-center justify-center overflow-hidden px-8 pb-8 pt-12 transition-colors duration-300 sm:min-h-[360px] lg:min-h-[470px]"
      :class="
        item.id === 'skateboard'
          ? 'bg-gradient-to-b from-[#69707A] via-[#545A63] to-[#3F444C]'
          : 'bg-gradient-to-b from-[#ECEEF2] via-[#E2E6EC] to-[#D4DAE3]'
      "
    >
      <Transition :name="(direction ?? 1) === 1 ? 'slide-next' : 'slide-prev'" mode="out-in">
        <div
          :key="item.id"
          class="merch-art relative z-10"
          :class="item.id === 'skateboard' ? 'w-24 sm:w-28 lg:w-32' : 'w-[min(64vw,260px)] sm:w-64 lg:w-72'"
        >
          <SkateboardArt v-if="item.id === 'skateboard'" :wide="selectedOption.startsWith('8.25')" />
          <TShirtArt v-else />
        </div>
      </Transition>

      <!-- Black price rectangle flush to bottom-right of studio stage -->
      <div
        class="tabular absolute bottom-0 right-0 z-20 grid h-12 w-20 place-items-center bg-[#08090C] font-display text-[17px] font-bold text-white sm:h-14 sm:w-24 sm:text-lg"
      >
        ${{ item.price }}
      </div>
    </div>

    <!-- Bottom (mobile) / Right (desktop): Pepsi-blue panel + top-right < > product-switch squares -->
    <div
      class="relative flex flex-col justify-between bg-gradient-to-b from-[#1659B4] via-[#104999] to-[#0A3778] px-7 pb-9 pt-7 text-white sm:px-9 sm:pb-10 lg:px-11 lg:py-11"
    >
      <!-- Two bright-blue square < > product-switch buttons flush at top-right of the blue panel -->
      <div class="absolute right-0 top-0 flex">
        <button
          type="button"
          class="grid h-11 w-11 place-items-center bg-[#104489] text-white transition hover:bg-[#1A589F] focus-visible:z-10 focus-visible:outline focus-visible:outline-white"
          aria-label="Previous merchandise item"
          @click="emit('prev')"
        >
          <ChevronLeft class="h-4 w-4" :stroke-width="1.8" />
        </button>
        <button
          type="button"
          class="grid h-11 w-11 place-items-center border-l border-white/15 bg-[#104489] text-white transition hover:bg-[#1A589F] focus-visible:z-10 focus-visible:outline focus-visible:outline-white"
          aria-label="Next merchandise item"
          @click="emit('next')"
        >
          <ChevronRight class="h-4 w-4" :stroke-width="1.8" />
        </button>
      </div>

      <div>
        <h2 class="whitespace-pre-line pr-20 font-display text-[21px] font-bold leading-[1.18] tracking-[-0.01em] text-white sm:text-[26px]">
          {{ twoLineTitle }}
        </h2>
        <p class="mt-3 max-w-[38ch] font-sans text-[10.5px] font-normal leading-[1.58] text-white/70 sm:text-xs">
          {{ item.description }}
        </p>

        <!-- Size / Deck dimension selector -->
        <div class="mt-6" role="radiogroup" :aria-label="item.optionLabel">
          <div v-if="item.pillStyle === 'tile'" class="grid max-w-[290px] grid-cols-5 gap-2">
            <button
              v-for="opt in item.options"
              :key="opt"
              type="button"
              role="radio"
              :aria-checked="selectedOption === opt"
              class="grid h-11 place-items-center font-display text-[11px] transition"
              :class="
                selectedOption === opt
                  ? 'bg-[#2D84F4] font-bold text-white'
                  : 'bg-white/[0.08] font-medium text-white/65 hover:bg-white/[0.15] hover:text-white'
              "
              @click="selectedOption = opt"
            >
              {{ opt }}
            </button>
          </div>

          <div v-else class="flex flex-wrap items-center gap-3">
            <button
              v-for="opt in item.options"
              :key="opt"
              type="button"
              role="radio"
              :aria-checked="selectedOption === opt"
              class="tabular h-10 px-4 font-display text-[11px] transition"
              :class="
                selectedOption === opt
                  ? 'bg-[#2D84F4] font-bold text-white'
                  : 'font-medium text-white/65 hover:text-white'
              "
              @click="selectedOption = opt"
            >
              {{ opt }}
            </button>
          </div>
        </div>
      </div>

      <div class="mt-6">
        <button
          type="button"
          class="pill-outline !h-11 !text-xs w-full max-w-[290px] border-white/85 text-white hover:bg-white hover:text-[#0A3778]"
          @click="addToCart"
        >
          Add to Cart
        </button>
      </div>
    </div>
  </article>
</template>

<style scoped>
.merch-stage::before {
  content: "";
  position: absolute;
  inset: 0;
  background: radial-gradient(ellipse at 44% 33%, rgb(255 255 255 / 55%), transparent 65%);
  pointer-events: none;
}
.merch-art {
  filter: drop-shadow(5px 9px 6px rgb(12 26 44 / 24%)) drop-shadow(12px 17px 18px rgb(12 26 44 / 21%));
}
</style>
