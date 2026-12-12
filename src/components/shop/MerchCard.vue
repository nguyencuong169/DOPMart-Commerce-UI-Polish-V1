<script setup lang="ts">
import { ref, watch } from 'vue'
import { ChevronLeft, ChevronRight } from 'lucide-vue-next'
import type { MerchItem } from '@/data/products'
import { usePepsiStore } from '@/stores/usePepsiStore'
import TShirtArt from './TShirtArt.vue'
import SkateboardArt from './SkateboardArt.vue'

/**
 * Split photo + Pepsi-blue panel merch showcase matching Reference Image 10:
 * - Light studio stage with artwork and a black square price tag flush bottom-right
 * - Blue gradient panel with top-right blue `< >` product-switch squares,
 *   title, copy, tile/text size selector, and outlined ADD TO CART pill.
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

function addToCart(): void {
  store.addMerchToCart(props.item.id, selectedOption.value)
}
</script>

<template>
  <article class="overflow-hidden shadow-[0_32px_80px_-24px_rgba(0,0,0,0.75)] lg:grid lg:grid-cols-[1fr_1.05fr]">
    <!-- Top (mobile) / Left (desktop): light studio photo stage + flush bottom-right black price tag -->
    <div
      class="relative flex min-h-[290px] items-center justify-center overflow-hidden bg-gradient-to-br from-[#F3F6FB] via-[#E2EAF5] to-[#CCD9EC] px-8 py-10 sm:min-h-[340px] lg:min-h-[470px]"
    >
      <Transition
        mode="out-in"
        enter-active-class="transition duration-500 ease-out-expo"
        :enter-from-class="(direction ?? 1) === 1 ? 'translate-x-10 scale-95 opacity-0' : '-translate-x-10 scale-95 opacity-0'"
        leave-active-class="transition duration-200 ease-in"
        :leave-to-class="(direction ?? 1) === 1 ? '-translate-x-8 scale-95 opacity-0' : 'translate-x-8 scale-95 opacity-0'"
      >
        <div
          :key="item.id"
          :class="
            item.id === 'skateboard'
              ? 'w-28 rotate-[16deg] sm:w-32 lg:w-36'
              : 'w-52 sm:w-60 lg:w-64'
          "
          class="max-w-[260px] transition-transform duration-500 ease-out-expo"
        >
          <SkateboardArt v-if="item.id === 'skateboard'" :wide="selectedOption.startsWith('8.25')" />
          <TShirtArt v-else />
        </div>
      </Transition>

      <!-- Black square price badge flush to bottom-right of photo stage -->
      <div
        class="tabular absolute bottom-0 right-0 grid h-14 w-16 place-items-center bg-[#0A0B0E] font-display text-base font-bold text-white sm:h-16 sm:w-20 sm:text-lg"
      >
        ${{ item.price }}
      </div>
    </div>

    <!-- Bottom (mobile) / Right (desktop): Pepsi-blue panel + top-right < > product-switch squares -->
    <div
      class="relative flex flex-col justify-between bg-gradient-to-br from-[#136CE0] via-[#0557BE] to-[#004496] px-6 pb-8 pt-12 text-white sm:px-9 sm:pb-10 lg:px-11 lg:py-12"
    >
      <!-- Two blue square < > product-switch buttons flush at top-right of the blue panel -->
      <div class="absolute right-0 top-0 flex">
        <button
          type="button"
          class="grid h-11 w-11 place-items-center bg-[#237CEB] text-white transition hover:bg-[#358CF7]"
          aria-label="Previous merchandise item"
          @click="emit('prev')"
        >
          <ChevronLeft class="h-4 w-4" :stroke-width="2" />
        </button>
        <button
          type="button"
          class="grid h-11 w-11 place-items-center border-l border-white/15 bg-[#2E85F2] text-white transition hover:bg-[#4195FC]"
          aria-label="Next merchandise item"
          @click="emit('next')"
        >
          <ChevronRight class="h-4 w-4" :stroke-width="2" />
        </button>
      </div>

      <div>
        <h2 class="font-display text-2xl font-semibold tracking-tight text-white sm:text-3xl">
          {{ item.name }}
        </h2>
        <p class="mt-3 max-w-[42ch] text-xs leading-relaxed text-white/80 sm:text-[13px]">
          {{ item.description }}
        </p>

        <!-- Size / Deck dimension selector -->
        <div class="mt-7" role="radiogroup" :aria-label="item.optionLabel">
          <div v-if="item.pillStyle === 'tile'" class="flex flex-wrap items-center gap-2">
            <button
              v-for="opt in item.options"
              :key="opt"
              type="button"
              role="radio"
              :aria-checked="selectedOption === opt"
              class="grid h-10 min-w-10 place-items-center px-3 font-display text-xs font-semibold transition"
              :class="
                selectedOption === opt
                  ? 'bg-[#2C84F0] text-white shadow-sm'
                  : 'bg-white/[0.12] text-white/75 hover:bg-white/20 hover:text-white'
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
              class="tabular px-4 py-2.5 font-display text-xs transition"
              :class="
                selectedOption === opt
                  ? 'bg-[#2C84F0] font-semibold text-white'
                  : 'font-medium text-white/65 hover:text-white'
              "
              @click="selectedOption = opt"
            >
              {{ opt }}
            </button>
          </div>
        </div>
      </div>

      <div class="mt-8">
        <button
          type="button"
          class="pill-outline w-full border-white py-3 text-white hover:bg-white hover:text-[#004B93] sm:w-auto sm:min-w-[210px] sm:px-10"
          @click="addToCart"
        >
          Add To Cart
        </button>
      </div>
    </div>
  </article>
</template>
