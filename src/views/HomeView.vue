<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { ChevronLeft, ChevronRight, Play } from 'lucide-vue-next'
import { FLAVORS } from '@/data/products'
import CanVisual from '@/components/product/CanVisual.vue'
import BottleVisual from '@/components/product/BottleVisual.vue'
import PromoModal from '@/components/home/PromoModal.vue'

const FEATURED = [FLAVORS[0]!, FLAVORS[1]!, FLAVORS[2]!, FLAVORS[4]!]
const heroIdx = ref(0)
const direction = ref<1 | -1>(1)
const reelOpen = ref(false)

const heroFlavor = computed(() => FEATURED[heroIdx.value]!)

function stepHero(delta: 1 | -1): void {
  direction.value = delta
  heroIdx.value = (heroIdx.value + delta + FEATURED.length) % FEATURED.length
}
</script>

<template>
  <div class="relative flex min-h-dvh flex-col justify-between pt-16 lg:pt-24">
    <!-- Hero stage -->
    <section
      aria-labelledby="home-hero-title"
      class="relative mx-auto flex w-full max-w-[1440px] flex-1 items-center overflow-hidden px-6 pb-10 pt-8 lg:overflow-visible lg:px-24 lg:pb-6 lg:pt-6 xl:px-28"
    >
      <!-- Mobile text contrast scrim so copy never gets lost over the right-side globe -->
      <div
        aria-hidden="true"
        class="pointer-events-none absolute inset-y-0 left-0 z-[5] w-[76%] bg-gradient-to-r from-[#004B93] via-[#004B93]/92 to-transparent lg:hidden"
      />

      <div class="relative z-10 max-w-[235px] sm:max-w-sm lg:max-w-[440px]">
        <h1 id="home-hero-title" class="text-display text-[2.25rem] leading-[1.03] text-white sm:text-5xl lg:text-[4.15rem]">
          Get More
          <br />
          With Pepsi
        </h1>
        <p class="mt-4 max-w-[30ch] text-xs leading-relaxed text-white/85 sm:max-w-[34ch] sm:text-[15px]">
          All Your Favorite Flavors. The gang's all here. Compare flavors, get nutritional facts and check out ingredients for all Pepsi products.
        </p>
        <div class="mt-7 flex flex-wrap items-center gap-3 sm:mt-9">
          <RouterLink to="/products" class="pill-outline">View Products</RouterLink>
          <RouterLink
            to="/shop"
            class="pill border-2 border-white/25 text-white/85 hover:border-white hover:text-white"
          >
            Merch Shop
          </RouterLink>
        </div>
      </div>

      <!-- Oversized hero can (offset right on mobile; monumental right-center on desktop clear of top header) -->
      <div
        class="pointer-events-none absolute -right-20 top-[56%] w-52 -translate-y-1/2 sm:-right-8 sm:w-64 lg:pointer-events-auto lg:right-[13%] lg:top-[58%] lg:w-[clamp(275px,28vw,395px)]"
      >
        <Transition
          mode="out-in"
          enter-active-class="transition duration-500 ease-out-expo"
          :enter-from-class="direction === 1 ? 'translate-x-10 scale-95 opacity-0' : '-translate-x-10 scale-95 opacity-0'"
          leave-active-class="transition duration-250 ease-in"
          :leave-to-class="direction === 1 ? '-translate-x-8 scale-95 opacity-0' : 'translate-x-8 scale-95 opacity-0'"
        >
          <RouterLink
            :key="heroFlavor.id"
            :to="`/products/${heroFlavor.id}`"
            class="block focus-visible:outline-none"
            :aria-label="`Inspect ${heroFlavor.name}`"
          >
            <CanVisual :flavor="heroFlavor" interactive :shadow="false" class="drop-shadow-[0_32px_50px_rgba(0,0,0,0.45)]" />
          </RouterLink>
        </Transition>
      </div>
    </section>

    <!-- Bottom 3-column bento strip -->
    <section aria-label="Brand highlights" class="relative z-20 mx-auto w-full max-w-[1440px] lg:px-24 xl:px-28">
      <div class="grid grid-cols-1 lg:grid-cols-12">
        <!-- 1. Never Go Out Of Style (white card + bottle) -->
        <div class="relative flex items-center justify-between gap-4 bg-white px-6 py-8 text-[#0C2042] lg:col-span-5 lg:px-8 lg:py-8">
          <div class="max-w-[24ch]">
            <h2 class="font-display text-lg font-extrabold uppercase leading-tight tracking-tight text-[#004B93] sm:text-xl">
              Never Go Out Of Style
            </h2>
            <p class="mt-2.5 text-xs leading-relaxed text-slate-600">
              Enjoy a taste of Pepsi's world with an exclusive look into music, sports, and entertainment.
            </p>
            <RouterLink
              to="/shop"
              class="mt-4 inline-flex items-center gap-1 font-display text-[10px] font-extrabold uppercase tracking-nav text-[#004B93] hover:text-[#E32934]"
            >
              Explore Pepsi Shop →
            </RouterLink>
          </div>
          <div class="-mb-2 -mt-12 w-20 shrink-0 sm:w-24 lg:-mt-16 lg:w-[88px]">
            <BottleVisual />
          </div>
        </div>

        <!-- 2. Diet Pepsi (black card + 0 cal watermark + < > controls) -->
        <div class="relative flex flex-col justify-between overflow-hidden bg-[#0A0B0E] px-6 py-8 text-white lg:col-span-4 lg:px-7 lg:py-8">
          <!-- Hero slide arrows overlapping top-left corner -->
          <div class="mb-4 flex items-center gap-0.5 lg:mb-0 lg:self-start">
            <button
              type="button"
              class="flex h-8 w-8 items-center justify-center bg-white text-[#0A0B0E] transition hover:bg-[#E32934] hover:text-white"
              aria-label="Previous hero flavor"
              @click="stepHero(-1)"
            >
              <ChevronLeft class="h-4 w-4" :stroke-width="2.5" />
            </button>
            <button
              type="button"
              class="flex h-8 w-8 items-center justify-center bg-white/90 text-[#0A0B0E] transition hover:bg-[#E32934] hover:text-white"
              aria-label="Next hero flavor"
              @click="stepHero(1)"
            >
              <ChevronRight class="h-4 w-4" :stroke-width="2.5" />
            </button>
            <span class="ml-3 font-display text-[10px] font-bold uppercase tracking-nav text-white/45">
              {{ heroFlavor.shortName }}
            </span>
          </div>

          <RouterLink to="/products/diet" class="group relative z-10 mt-1 block">
            <h2 class="font-display text-lg font-extrabold uppercase tracking-tight text-white transition-colors group-hover:text-[#E32934]">
              Diet Pepsi
            </h2>
            <p class="mt-2 max-w-[30ch] text-xs leading-relaxed text-white/65">
              A no-calorie carbonated cola soft drink produced by PepsiCo, introduced in 1964 as a variant of Pepsi with no sugar.
            </p>
          </RouterLink>

          <span
            aria-hidden="true"
            class="pointer-events-none absolute -bottom-5 right-3 select-none font-display text-[84px] font-black leading-none tracking-tighter text-white/[0.11] sm:text-[96px]"
          >
            0<span class="text-[36px] font-extrabold tracking-normal">cal</span>
          </span>
        </div>

        <!-- 3. Pepsi History (light blue card + play promo button) -->
        <div class="relative flex flex-col justify-between bg-[#1D75CE] px-6 py-8 text-white lg:col-span-3 lg:px-7 lg:py-8">
          <button
            type="button"
            class="absolute -top-6 right-6 z-20 flex h-12 w-12 items-center justify-center rounded-full bg-[#005CB9] text-white shadow-xl ring-4 ring-white/20 transition hover:scale-105 hover:bg-[#E32934]"
            aria-label="Play Pepsi rebranding concept film"
            @click="reelOpen = true"
          >
            <Play class="ml-0.5 h-5 w-5 fill-current" />
          </button>

          <div class="relative z-10 pr-6">
            <h2 class="font-display text-lg font-extrabold uppercase tracking-tight text-white">Pepsi History</h2>
            <p class="mt-2.5 text-xs leading-relaxed text-white/85">
              Pepsi was first introduced as "Brad's Drink" in New Bern, N.C., in 1893 by Caleb Bradham, who made and sold it at his drugstore.
            </p>
          </div>

          <!-- Subtle faceted ice crystals along bottom edge -->
          <svg viewBox="0 0 260 44" class="pointer-events-none -mx-6 -mb-8 mt-4 w-[calc(100%+3rem)] opacity-35 lg:-mx-7 lg:w-[calc(100%+3.5rem)]" aria-hidden="true">
            <polygon points="0,44 26,18 58,44" fill="#A6D4FF" />
            <polygon points="34,44 74,10 112,44" fill="#E3F2FF" />
            <polygon points="88,44 134,16 174,44" fill="#7AB8F5" />
            <polygon points="150,44 196,8 232,44" fill="#D4EBFF" />
            <polygon points="205,44 244,20 260,44" fill="#92C7FA" />
          </svg>
        </div>
      </div>
    </section>

    <PromoModal :open="reelOpen" @close="reelOpen = false" />
  </div>
</template>
