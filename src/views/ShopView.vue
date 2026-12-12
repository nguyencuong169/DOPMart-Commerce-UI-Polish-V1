<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { MERCH } from '@/data/products'
import MerchCard from '@/components/shop/MerchCard.vue'

const activeIdx = ref(0)
const direction = ref<1 | -1>(1)

const activeItem = computed(() => MERCH[activeIdx.value]!)

function stepItem(delta: 1 | -1): void {
  direction.value = delta
  activeIdx.value = (activeIdx.value + delta + MERCH.length) % MERCH.length
}

function selectIdx(idx: number): void {
  if (idx === activeIdx.value) return
  direction.value = idx > activeIdx.value ? 1 : -1
  activeIdx.value = idx
}
</script>

<template>
  <div class="mx-auto flex min-h-dvh max-w-[1160px] flex-col justify-center px-0 sm:px-8 sm:pb-12 sm:pt-20 lg:px-14 lg:pb-14 lg:pt-24">
    <!-- Desktop / Tablet header + quick item tabs (hidden on mobile so mobile matches full-bleed Reference Image 3) -->
    <header class="mb-5 hidden items-end justify-between gap-4 sm:flex">
      <div>
        <p class="eyebrow text-white/45">Pepsi Shop · Capsule</p>
        <h1 class="mt-1 font-display text-2xl font-bold tracking-tight text-white lg:text-3xl">
          Brand Merchandise
        </h1>
      </div>

      <div class="flex items-center gap-2" role="tablist" aria-label="Merchandise items">
        <button
          v-for="(m, idx) in MERCH"
          :key="m.id"
          type="button"
          role="tab"
          :aria-selected="idx === activeIdx"
          class="px-3.5 py-2 font-display text-[10px] font-semibold uppercase tracking-[0.14em] transition"
          :class="
            idx === activeIdx
              ? 'bg-[#1659B4] text-white'
              : 'bg-white/[0.06] text-white/60 hover:bg-white/[0.12] hover:text-white'
          "
          @click="selectIdx(idx)"
        >
          {{ m.name }} · ${{ m.price }}
        </button>
      </div>
    </header>

    <h1 class="sr-only sm:hidden">Pepsi Shop</h1>

    <MerchCard
      :item="activeItem"
      :direction="direction"
      @prev="stepItem(-1)"
      @next="stepItem(1)"
    />

    <div class="mt-5 hidden items-center justify-between text-xs text-white/50 sm:flex">
      <span class="tabular font-display text-[10px] font-semibold uppercase tracking-[0.16em]">
        0{{ activeIdx + 1 }} / 0{{ MERCH.length }} · {{ activeItem.name }}
      </span>
      <RouterLink to="/products" class="font-display text-[10px] font-semibold uppercase tracking-[0.15em] text-white/75 hover:text-white">
        Explore Drinks →
      </RouterLink>
    </div>
  </div>
</template>
