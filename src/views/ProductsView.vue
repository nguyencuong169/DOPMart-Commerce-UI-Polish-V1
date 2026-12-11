<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { FLAVORS } from '@/data/products'
import CanVisual from '@/components/product/CanVisual.vue'
</script>

<template>
  <div class="mx-auto flex min-h-dvh max-w-[1440px] flex-col justify-start px-5 pb-12 pt-24 sm:px-8 lg:justify-between lg:px-24 lg:pb-8 lg:pt-28 xl:px-28">
    <header class="sr-only">
      <h1>Pepsi Products Catalogue</h1>
    </header>

    <!-- 2x4 on mobile, 4x2 on desktop -->
    <div class="grid grid-cols-2 gap-x-4 gap-y-8 sm:gap-x-8 sm:gap-y-10 lg:my-auto lg:grid-cols-4 lg:gap-x-6 lg:gap-y-12">
      <RouterLink
        v-for="flavor in FLAVORS"
        :key="flavor.id"
        :to="`/products/${flavor.id}`"
        class="group relative flex flex-col items-center rounded-2xl px-2 py-2 text-center outline-none focus-visible:ring-2 focus-visible:ring-white"
        :aria-label="`Explore ${flavor.name} — ${flavor.tagline}`"
      >
        <!-- Stage: main can + hover-revealed secondary rotated side-can badge + floor shadow -->
        <div class="relative flex w-32 items-end justify-center pt-2 sm:w-44 lg:w-48">
          <!-- Soft ambient floor glow on hover -->
          <div
            aria-hidden="true"
            class="pointer-events-none absolute bottom-5 h-5 w-24 rounded-full bg-black/55 opacity-0 blur-lg transition-all duration-500 ease-out-expo group-hover:w-36 group-hover:opacity-90 group-focus-visible:opacity-90 sm:w-32"
          />

          <!-- Secondary tilted side-can with vertical typography (desktop hover / focus) -->
          <div
            aria-hidden="true"
            class="pointer-events-none absolute bottom-10 right-2 z-0 hidden h-[132px] w-[58px] origin-bottom-left translate-x-0 rotate-3 scale-90 overflow-hidden rounded-[12px] opacity-0 shadow-2xl ring-1 ring-white/15 transition-all duration-500 ease-out-expo group-hover:translate-x-5 group-hover:rotate-[10deg] group-hover:scale-100 group-hover:opacity-100 group-focus-visible:translate-x-5 group-focus-visible:rotate-[10deg] group-focus-visible:scale-100 group-focus-visible:opacity-100 lg:flex lg:flex-col lg:items-center lg:justify-center"
            :style="{
              background: `linear-gradient(90deg, ${flavor.can.metal[0]} 0%, ${flavor.can.metal[1]} 42%, ${flavor.can.metal[2]} 72%, ${flavor.can.metal[0]} 100%)`,
            }"
          >
            <!-- Aluminium top & bottom bands -->
            <span class="absolute inset-x-0 top-0 h-3 bg-gradient-to-r from-zinc-500 via-white to-zinc-500 opacity-90" />
            <span class="absolute inset-x-0 bottom-0 h-2 bg-gradient-to-r from-zinc-500 via-zinc-100 to-zinc-500 opacity-85" />
            <!-- Vertical bold typography -->
            <span
              class="select-none font-display text-[13px] font-black italic uppercase tracking-wider [writing-mode:vertical-rl] rotate-180"
              :style="{ color: flavor.can.labelColor }"
            >
              {{ flavor.sideLabel }}
            </span>
          </div>

          <!-- Primary front can -->
          <div
            class="relative z-10 w-24 origin-bottom transition-transform duration-500 ease-out-expo group-hover:-translate-x-3 group-hover:scale-105 group-focus-visible:-translate-x-3 group-focus-visible:scale-105 sm:w-28 lg:w-[116px]"
          >
            <CanVisual :flavor="flavor" reflection :condensation="true" />
          </div>
        </div>

        <h2 class="-mt-1 font-display text-xs font-bold tracking-tight text-white/90 transition-colors duration-300 group-hover:text-white sm:text-sm">
          {{ flavor.shortName }}
        </h2>
      </RouterLink>
    </div>

    <!-- Subtle desktop footer strip -->
    <footer class="mt-10 hidden items-center justify-between border-t border-white/10 pt-5 text-[11px] text-white/45 lg:flex">
      <p>© 2026 PepsiCo Concept. All Rights Reserved.</p>
      <nav aria-label="Footer" class="flex items-center gap-6">
        <RouterLink to="/shop" class="transition-colors hover:text-white">Pepsi Shop</RouterLink>
        <RouterLink to="/newsletter" class="transition-colors hover:text-white">Newsletter</RouterLink>
        <RouterLink to="/contact" class="transition-colors hover:text-white">Contact &amp; FAQ</RouterLink>
      </nav>
    </footer>
  </div>
</template>
