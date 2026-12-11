<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { MERCH } from '@/data/products'
import MerchCard from '@/components/shop/MerchCard.vue'
</script>

<template>
  <div class="mx-auto min-h-dvh max-w-[1440px] px-5 pb-16 pt-20 sm:px-8 lg:px-24 lg:pb-20 lg:pt-28 xl:px-28">
    <header class="mb-10 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div>
        <p class="eyebrow text-theme-accent">What's New · Limited Capsule</p>
        <h1 class="text-display mt-2 text-4xl text-white sm:text-5xl">Pepsi Shop</h1>
        <p class="mt-3 max-w-[48ch] text-sm leading-relaxed text-white/60">
          Streetwear and hardware built around the updated Pepsi globe and “MORE” rebrand graphics.
        </p>
      </div>
      <RouterLink
        to="/products"
        class="pill w-fit border-2 border-white/25 text-white/85 hover:border-white hover:text-white"
      >
        Explore Drinks
      </RouterLink>
    </header>

    <div class="grid grid-cols-1 gap-8 md:grid-cols-2 xl:gap-10">
      <MerchCard v-for="item in MERCH" :key="item.id" :item="item" />
    </div>
  </div>
</template>
