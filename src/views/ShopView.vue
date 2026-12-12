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
  <div class="mx-auto flex min-h-dvh max-w-[1220px] flex-col justify-center px-0 pb-12 pt-14 sm:px-8 sm:pt-20 lg:px-16 lg:pb-16 lg:pt-28">
    <!-- Desktop / Tablet header + quick item tabs -->
    <header class="mb-6 hidden items-end justify-between gap-4 px-5 sm:flex sm:px-0">
      <div>
        <p class="eyebrow text-white/50">Pepsi Shop · Capsule</p>
        <h1 class="mt-1.5 font-display text-3xl font-semibold tracking-tight text-white lg:text-4xl">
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
          class="px-4 py-2 font-display text-[11px] font-semibold uppercase tracking-[0.14em] transition"
          :class="
            idx === activeIdx
              ? 'bg-[#136CE0] text-white'
              : 'bg-white/[0.06] text-white/60 hover:bg-white/[0.12] hover:text-white'
          "
          @click="selectIdx(idx)"
        >
          {{ m.name }} · ${{ m.price }}
        </button>
      </div>
    </header>

    <h1 class="sr-only sm:hidden">Pepsi Shop</h1>

    <div class="rise" style="--i: 1">
      <MerchCard
        :item="activeItem"
        :direction="direction"
        @prev="stepItem(-1)"
        @next="stepItem(1)"
      />
    </div>

    <div class="mt-6 flex items-center justify-between px-5 text-xs text-white/55 sm:px-0">
      <span class="tabular font-display text-[11px] font-semibold uppercase tracking-[0.18em]">
        0{{ activeIdx + 1 }} / 0{{ MERCH.length }} · {{ activeItem.name }}
      </span>
      <RouterLink to="/products" class="font-display text-[11px] font-semibold uppercase tracking-[0.16em] text-white/75 hover:text-white">
        Explore Drinks →
      </RouterLink>
    </div>
  </div>
</template>
