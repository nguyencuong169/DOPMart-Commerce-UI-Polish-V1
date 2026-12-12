<script setup lang="ts">
import { ref } from 'vue'
import { RouterLink } from 'vue-router'
import { ArrowUpRight, Play } from 'lucide-vue-next'
import { FLAVORS, MERCH } from '@/data/products'
import BottleVisual from '@/components/product/BottleVisual.vue'
import CanVisual from '@/components/product/CanVisual.vue'
import TShirtArt from '@/components/shop/TShirtArt.vue'
import SkateboardArt from '@/components/shop/SkateboardArt.vue'
import PromoModal from '@/components/home/PromoModal.vue'

const reelOpen = ref(false)
const zeroFlavor = FLAVORS[1]!
</script>

<template>
  <div class="mx-auto min-h-dvh max-w-[1440px] px-6 pb-16 pt-20 sm:px-10 lg:px-[11.5%] lg:pb-20 lg:pt-28">
    <header class="rise flex flex-col justify-between gap-6 sm:flex-row sm:items-end" style="--i: 0">
      <div>
        <p class="eyebrow text-white/55">What's New · 2026 Concept</p>
        <h1 class="mt-2 font-display text-3xl font-semibold tracking-tight text-white sm:text-5xl">
          Brand Stories &amp; Drops
        </h1>
        <p class="mt-3 max-w-[50ch] text-sm leading-relaxed text-white/75 sm:text-sm">
          Explore the updated Pepsi identity system, zero-sugar lineup, brand heritage since 1893, and capsule merchandise.
        </p>
      </div>
      <button type="button" class="pill-outline w-fit gap-2.5" @click="reelOpen = true">
        <Play class="h-3.5 w-3.5 fill-current" />
        Watch Concept Film
      </button>
    </header>

    <!-- Bento highlights grid -->
    <section aria-label="Featured stories" class="rise mt-10 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-[1.25fr_1fr_1fr]" style="--i: 1">
      <RouterLink
        to="/shop"
        class="group flex items-center justify-between gap-4 bg-white p-6 md:col-span-2 lg:col-span-1 lg:p-7 text-[#0D1E3A] transition hover:-translate-y-0.5"
      >
        <div class="max-w-[24ch]">
          <p class="eyebrow text-[#004B93]">Culture</p>
          <h2 class="mt-2 font-display text-xl font-bold text-[#111827]">Never Go Out Of Style</h2>
          <p class="mt-2 text-sm leading-relaxed text-slate-500">
            Enjoy a taste of Pepsi's world with an exclusive look into music, sports, and entertainment.
          </p>
        </div>
        <div class="w-16 shrink-0 transition-transform duration-500 group-hover:-translate-y-1">
          <BottleVisual />
        </div>
      </RouterLink>

      <RouterLink
        to="/products/diet"
        class="group relative flex flex-col justify-between overflow-hidden bg-[#0A0B0E] p-7 text-white transition hover:-translate-y-0.5"
      >
        <div class="relative z-10 max-w-[28ch]">
          <p class="eyebrow text-[#E32934]">Zero Calories</p>
          <h2 class="mt-2 font-display text-base font-bold uppercase">Diet Pepsi</h2>
          <p class="mt-2 text-sm leading-relaxed text-white/65">
            A no-calorie carbonated cola soft drink produced by PepsiCo, introduced in 1964 as a variant of Pepsi with no sugar.
          </p>
        </div>
        <span
          aria-hidden="true"
          class="pointer-events-none absolute -bottom-5 right-3 select-none font-display text-[96px] font-bold leading-none text-white/[0.08]"
        >
          0<span class="text-xl">cal</span>
        </span>
      </RouterLink>

      <RouterLink
        to="/story"
        class="group relative flex flex-col justify-between overflow-hidden bg-[#195DA8] p-7 text-white transition hover:-translate-y-0.5"
      >
        <div class="relative z-10 max-w-[28ch]">
          <p class="eyebrow text-white/75">Heritage &amp; Design</p>
          <h2 class="mt-2 font-display text-base font-bold uppercase">Pepsi History &amp; Design</h2>
          <p class="mt-2 text-sm leading-relaxed text-white/85">
            From Caleb Bradham's 1893 New Bern drugstore recipe to a unified global digital design system.
          </p>
        </div>
        <span class="mt-5 inline-flex items-center gap-1 font-display text-[11px] font-semibold uppercase tracking-[0.16em]">
          Read Design Story <ArrowUpRight class="h-3.5 w-3.5" />
        </span>
      </RouterLink>
    </section>

    <!-- Merch & Zero Sugar teasers -->
    <section aria-labelledby="drops-title" class="rise mt-10 grid grid-cols-1 gap-4 md:grid-cols-3" style="--i: 2">
      <h2 id="drops-title" class="font-display text-2xl font-semibold text-white md:col-span-3">Shop the Drop</h2>
      <RouterLink
        v-for="item in MERCH"
        :key="item.id"
        to="/shop"
        class="group relative flex flex-col justify-between overflow-hidden bg-white/[0.08] p-7 transition hover:bg-white/[0.14]"
      >
        <div class="flex h-44 items-center justify-center">
          <div :class="item.id === 'skateboard' ? 'w-16 rotate-[16deg]' : 'w-36'" class="transition-transform duration-500 group-hover:scale-105">
            <SkateboardArt v-if="item.id === 'skateboard'" />
            <TShirtArt v-else />
          </div>
        </div>
        <div class="mt-4 flex items-end justify-between">
          <div>
            <p class="eyebrow text-white/55">Pepsi Shop</p>
            <h3 class="mt-1 font-display text-lg font-semibold text-white">{{ item.name }}</h3>
          </div>
          <span class="tabular bg-[#0A0B0E] px-3 py-1.5 font-display text-sm font-bold text-white">
            ${{ item.price }}
          </span>
        </div>
      </RouterLink>

      <RouterLink
        :to="`/products/${zeroFlavor.id}`"
        class="group relative flex flex-col justify-between overflow-hidden bg-[#0D0E11] p-7 text-white transition hover:bg-[#15171D]"
      >
        <div class="flex h-44 items-center justify-center">
          <div class="w-24 transition-transform duration-500 group-hover:scale-105">
            <CanVisual :flavor="zeroFlavor" shadow="cast" />
          </div>
        </div>
        <div class="mt-4 flex items-end justify-between">
          <div>
            <p class="eyebrow text-[#E32934]">Zero Sugar</p>
            <h3 class="mt-1 font-display text-lg font-semibold">{{ zeroFlavor.name }}</h3>
          </div>
          <ArrowUpRight class="h-5 w-5 text-white/60 transition group-hover:text-white" />
        </div>
      </RouterLink>
    </section>

    <PromoModal :open="reelOpen" @close="reelOpen = false" />
  </div>
</template>
