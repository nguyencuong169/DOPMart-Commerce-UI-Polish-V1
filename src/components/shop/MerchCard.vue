<script setup lang="ts">
import { computed, ref } from 'vue'
import { ChevronLeft, ChevronRight, ShoppingBag, Check } from 'lucide-vue-next'
import type { MerchItem } from '@/data/products'
import { usePepsiStore } from '@/stores/usePepsiStore'
import TShirtArt from './TShirtArt.vue'
import SkateboardArt from './SkateboardArt.vue'

const props = defineProps<{ item: MerchItem }>()
const store = usePepsiStore()

const variantIndex = ref(0)
const option = ref(props.item.defaultOption)
const direction = ref<1 | -1>(1)
const justAdded = ref(false)

const variant = computed(() => props.item.variants[variantIndex.value]!)
const isWideDeck = computed(() => props.item.id === 'skateboard' && option.value === props.item.options[1])

function cycle(delta: 1 | -1): void {
  direction.value = delta
  const n = props.item.variants.length
  variantIndex.value = (variantIndex.value + delta + n) % n
}

function add(): void {
  store.addMerchToCart(props.item.id, option.value, variant.value.id)
  justAdded.value = true
  setTimeout(() => (justAdded.value = false), 1400)
}

const headingId = `merch-${props.item.id}`
</script>

<template>
  <article
    :aria-labelledby="headingId"
    class="group/card flex flex-col overflow-hidden rounded-[28px] bg-[#13151A] ring-1 ring-white/[0.06] transition-shadow duration-500 hover:shadow-[0_40px_80px_-40px_rgba(0,0,0,0.9)]"
  >
    <!-- Preview stage -->
    <div class="relative flex aspect-[5/4] items-center justify-center overflow-hidden bg-[radial-gradient(70%_70%_at_50%_45%,#24272F_0%,#13151A_70%)]">
      <span
        class="pointer-events-none absolute -bottom-6 left-1/2 -translate-x-1/2 select-none font-display text-[120px] font-black italic leading-none tracking-tighter text-white/[0.03]"
        aria-hidden="true"
      >
        {{ item.id === 'skateboard' ? 'MORE' : 'PEPSI' }}
      </span>

      <Transition
        mode="out-in"
        enter-active-class="transition duration-500 ease-out-expo"
        :enter-from-class="direction === 1 ? 'translate-x-10 opacity-0' : '-translate-x-10 opacity-0'"
        leave-active-class="transition duration-200 ease-in"
        :leave-to-class="direction === 1 ? '-translate-x-10 opacity-0' : 'translate-x-10 opacity-0'"
      >
        <div
          :key="variant.id"
          class="transition-transform duration-700 ease-out-expo group-hover/card:-translate-y-1"
          :class="item.id === 'skateboard' ? 'w-[24%] rotate-[28deg] group-hover/card:rotate-[24deg]' : 'w-[58%]'"
        >
          <SkateboardArt v-if="item.id === 'skateboard'" :variant="variant" :wide="isWideDeck" />
          <TShirtArt v-else :variant="variant" />
        </div>
      </Transition>

      <!-- floating price tag -->
      <div class="absolute right-5 top-5 rounded-full bg-black px-4 py-2 font-display text-lg font-extrabold text-white shadow-card ring-1 ring-white/10">
        <span class="tabular">${{ item.price }}</span>
      </div>

      <!-- carousel -->
      <div class="absolute inset-x-4 bottom-4 flex items-center justify-between">
        <button
          type="button"
          class="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white backdrop-blur transition hover:bg-white hover:text-black active:scale-95"
          :aria-label="`Previous colorway for ${item.name}`"
          @click="cycle(-1)"
        >
          <ChevronLeft class="h-5 w-5" />
        </button>
        <p class="text-[11px] font-medium text-white/70" aria-live="polite">
          {{ variant.label }}
          <span class="tabular text-white/40">· {{ variantIndex + 1 }}/{{ item.variants.length }}</span>
        </p>
        <button
          type="button"
          class="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white backdrop-blur transition hover:bg-white hover:text-black active:scale-95"
          :aria-label="`Next colorway for ${item.name}`"
          @click="cycle(1)"
        >
          <ChevronRight class="h-5 w-5" />
        </button>
      </div>
    </div>

    <!-- Details -->
    <div class="flex flex-1 flex-col gap-5 p-6 sm:p-7">
      <div>
        <h3 :id="headingId" class="font-display text-2xl font-extrabold tracking-tight text-white">{{ item.name }}</h3>
        <p class="mt-2 text-sm leading-relaxed text-white/60">{{ item.description }}</p>
      </div>

      <fieldset>
        <legend class="eyebrow mb-3 text-white/50">{{ item.optionLabel }}</legend>
        <div class="flex flex-wrap gap-2">
          <label
            v-for="opt in item.options"
            :key="opt"
            class="tabular relative cursor-pointer rounded-full px-4 py-2 text-xs font-semibold ring-1 transition-[background-color,color,box-shadow] duration-150 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-white"
            :class="option === opt ? 'bg-white text-black ring-white' : 'bg-transparent text-white/75 ring-white/25 hover:ring-white/60'"
          >
            <input v-model="option" type="radio" :name="`opt-${item.id}`" :value="opt" class="sr-only" />
            {{ opt }}
          </label>
        </div>
      </fieldset>

      <button
        type="button"
        class="pill mt-auto w-full border-2 border-[#E32934] bg-[#E32934] py-4 text-white hover:bg-[#F0323E]"
        @click="add"
      >
        <Transition name="fade" mode="out-in">
          <span v-if="justAdded" key="added" class="inline-flex items-center gap-2"><Check class="h-4 w-4" /> Added</span>
          <span v-else key="add" class="inline-flex items-center gap-2"><ShoppingBag class="h-4 w-4" /> Add to cart</span>
        </Transition>
      </button>
    </div>
  </article>
</template>
