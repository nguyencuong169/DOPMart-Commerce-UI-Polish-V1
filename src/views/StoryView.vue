<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { ArrowUpRight } from 'lucide-vue-next'
import PepsiGlobe from '@/assets/brand/PepsiGlobe.vue'
import { FLAVORS } from '@/data/products'
import CanVisual from '@/components/product/CanVisual.vue'

const classic = FLAVORS[0]!
const diet = FLAVORS[3]!
</script>

<template>
  <div class="mx-auto min-h-dvh max-w-[1440px] px-6 pb-20 pt-20 sm:px-10 lg:px-[11.5%] lg:pt-28">
    <!-- Hero / Heritage intro -->
    <header class="rise grid items-center gap-7 border-b border-white/15 pb-10 lg:grid-cols-[1.15fr_0.85fr]" style="--i: 0">
      <div>
        <div class="flex items-center gap-3">
          <PepsiGlobe class="h-9 w-9" />
          <span class="eyebrow text-white/60">Est. 1893 · Design Philosophy</span>
        </div>
        <h1 class="techno mt-5 text-3xl leading-[1.12] text-white sm:text-5xl">
          Pepsi History &amp; Rebrand Vision
        </h1>
        <p class="mt-5 max-w-[56ch] max-w-[58ch] text-sm leading-relaxed text-white/90 sm:text-base">
          Pepsi was first introduced as “Brad’s Drink” in New Bern, N.C., in 1893 by Caleb Bradham, who made and sold
          it at his drugstore. More than a century later, this UI/UX concept reimagines how that heritage lives across
          every screen.
        </p>
      </div>

      <div class="flex items-end justify-center gap-6">
        <div class="w-24 sm:w-28">
          <CanVisual :flavor="classic" shadow="cast" />
        </div>
        <div class="w-20 sm:w-24">
          <CanVisual :flavor="diet" shadow="cast" />
        </div>
      </div>
    </header>

    <!-- MORE EXPERIENCE & OUTCOME (Reference Images 10 & 11 philosophy sections) -->
    <section aria-label="Design philosophy" class="rise mt-14 grid gap-4 lg:grid-cols-2" style="--i: 1">
      <article class="bg-white/[0.08] p-6 sm:p-8">
        <p class="eyebrow text-white/50">Design system</p>
        <h2 class="techno mt-3 text-2xl text-white sm:text-3xl">One Pepsi Experience</h2>
        <p class="mt-4 text-xs leading-relaxed text-white/80 sm:text-sm">
          Presented UI/UX designs are only the concept, although very detailed. The general vision of the user
          experience design update is to build a consistent network of Pepsi digital products for every region and
          language — so each local department no longer needs to develop fragmented websites on its own.
        </p>
        <p class="mt-3 max-w-[58ch] text-sm leading-relaxed text-white/85 sm:text-base">
          Every product flavor dynamically drives the color palette, nutrition facts, container volume ladder, and
          motion choreography without abrupt page reloads.
        </p>
      </article>

      <article class="bg-[#072B5E] p-6 sm:p-8">
        <p class="eyebrow text-white/50">Brand identity</p>
        <h2 class="techno mt-3 text-2xl text-white sm:text-3xl">A Flexible Visual Identity</h2>
        <p class="mt-4 text-xs leading-relaxed text-white/80 sm:text-sm">
          A fresh and minimalistic design was developed that retained the legacy of the brand while becoming more
          flexible and modern. Bold geometric typography, iconic disc-and-ring proportions, directional studio shadows,
          and tactile transitions keep users engaged from loading time through every product interaction.
        </p>
        <div class="mt-7 flex flex-wrap gap-3">
          <RouterLink to="/products" class="pill-outline pill-sm px-6 py-2.5">
            Explore Catalogue <ArrowUpRight class="h-3.5 w-3.5" />
          </RouterLink>
          <RouterLink to="/shop" class="pill-solid pill-sm px-6 py-2.5">
            Pepsi Shop
          </RouterLink>
        </div>
      </article>
    </section>

    <!-- Pillars: Mobile App + Motion + Merch -->
    <section aria-label="System pillars" class="rise mt-10 grid gap-4 sm:grid-cols-3" style="--i: 2">
      <div class="bg-white/[0.06] p-6">
        <h3 class="techno text-base text-white">Dynamic Palette</h3>
        <p class="mt-2 text-xs leading-relaxed text-white/70">
          CSS custom properties interpolate smoothly across 8 flavors and the dark obsidian Pepsi Shop surface.
        </p>
      </div>
      <div class="bg-white/[0.06] p-6">
        <h3 class="techno text-base text-white">Fluid Motion</h3>
        <p class="mt-2 text-xs leading-relaxed text-white/70">
          Gradient curtain transitions and tweened serving metrics ensure the user never sees abrupt page reloads.
        </p>
      </div>
      <div class="bg-white/[0.06] p-6">
        <h3 class="techno text-base text-white">Mobile First</h3>
        <p class="mt-2 text-xs leading-relaxed text-white/70">
          Dedicated one-screen mobile product views with instant info sheets and quick flavor drawers.
        </p>
      </div>
    </section>
  </div>
</template>
