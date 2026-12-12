<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { ArrowUpRight, ChevronLeft, ChevronRight, Play, Plus } from 'lucide-vue-next'
import { CATALOG_CATEGORIES, DEFAULT_VOLUME, FLAVORS, getFlavor, getVolume } from '@/data/products'
import { usePepsiStore } from '@/stores/usePepsiStore'
import CanVisual from '@/components/product/CanVisual.vue'
import BottleVisual from '@/components/product/BottleVisual.vue'
import VerticalPager from '@/components/product/VerticalPager.vue'
import PromoModal from '@/components/home/PromoModal.vue'

const store = usePepsiStore()

const FEATURED = [FLAVORS[0]!, FLAVORS[1]!, FLAVORS[3]!, FLAVORS[4]!]
const heroIdx = ref(0)
const direction = ref<1 | -1>(1)
const reelOpen = ref(false)

const heroFlavor = computed(() => FEATURED[heroIdx.value]!)

function stepHero(delta: 1 | -1): void {
  direction.value = delta
  heroIdx.value = (heroIdx.value + delta + FEATURED.length) % FEATURED.length
}

/* ---------------- Vertical pager (01 Hero / 02 Collection) ---------------- */
const homeSection = ref(0)
const heroEl = ref<HTMLElement | null>(null)
const collectionEl = ref<HTMLElement | null>(null)
let observer: IntersectionObserver | null = null

function goSection(idx: number): void {
  const clamped = Math.max(0, Math.min(1, idx))
  homeSection.value = clamped
  const target = clamped === 0 ? heroEl.value : collectionEl.value
  target?.scrollIntoView({ behavior: 'smooth' })
}

onMounted(() => {
  if (typeof IntersectionObserver === 'undefined') return
  observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          homeSection.value = entry.target === collectionEl.value ? 1 : 0
        }
      }
    },
    { threshold: 0.45 },
  )
  if (heroEl.value) observer.observe(heroEl.value)
  if (collectionEl.value) observer.observe(collectionEl.value)
})

onBeforeUnmount(() => observer?.disconnect())

/* ---------------- Below-the-fold collection strip ---------------- */
const activeCatId = ref<string>(CATALOG_CATEGORIES[0]!.id)
const defaultVol = getVolume(DEFAULT_VOLUME)
const filteredFlavors = computed(() => {
  const cat = CATALOG_CATEGORIES.find((c) => c.id === activeCatId.value) ?? CATALOG_CATEGORIES[0]!
  return cat.flavors.map((id) => getFlavor(id))
})
</script>

<template>
  <div class="relative">
    <!-- Desktop right-edge pager (01 ── 02) matching Image 1 -->
    <div class="fixed right-[clamp(1.25rem,3.5vw,3.75rem)] top-[31dvh] z-30 hidden lg:block">
      <VerticalPager :count="2" :index="homeSection" label="Section" @go="goSection" />
    </div>

    <!-- ==================== FIRST VIEWPORT: HERO + FULL-BLEED BENTO ==================== -->
    <div ref="heroEl" class="relative flex min-h-dvh flex-col justify-between">
      <!-- Hero stage (~67dvh on desktop, crops oversized can cleanly at bento top) -->
      <section
        aria-labelledby="home-hero-title"
        class="relative flex flex-1 items-center overflow-hidden px-6 pb-12 pt-20 sm:px-10 lg:min-h-[66dvh] lg:px-[11.5%] lg:pb-10 lg:pt-24"
      >
        <!-- Mobile readability scrim -->
        <div
          aria-hidden="true"
          class="pointer-events-none absolute inset-y-0 left-0 z-[5] w-[72%] bg-gradient-to-r from-[#004B93] via-[#004B93]/88 to-transparent lg:hidden"
        />

        <!-- Left copy column -->
        <div class="relative z-10 max-w-[235px] sm:max-w-sm lg:max-w-[430px]">
          <h1
            id="home-hero-title"
            class="rise font-display text-[2.35rem] font-semibold leading-[1.06] tracking-[-0.02em] text-white sm:text-5xl lg:text-[clamp(2.8rem,4.3vw,4.15rem)]"
            style="--i: 0"
          >
            Get More
            <br />
            With Pepsi
          </h1>
          <p
            class="rise mt-4 max-w-[30ch] text-xs leading-relaxed text-white/80 sm:max-w-[36ch] sm:text-[13px] lg:mt-5"
            style="--i: 1"
          >
            All Your Favorite Flavors. The gang's all here. Compare flavors, get nutritional facts and check out
            ingredients for all Pepsi products.
          </p>
          <div class="rise mt-7 sm:mt-8 lg:mt-9" style="--i: 2">
            <RouterLink to="/products" class="pill-outline px-8 py-3">View Products</RouterLink>
          </div>
        </div>

        <!-- Monumental hero can: cropped at the right edge on mobile, cropped by the bento on desktop -->
        <div
          class="pointer-events-none absolute -right-24 top-[15%] w-52 sm:-right-10 sm:w-72 lg:pointer-events-auto lg:left-[60%] lg:right-auto lg:top-[11%] lg:w-[clamp(360px,37vw,550px)] lg:-translate-x-1/2"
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
              class="can-in block focus-visible:outline-none"
              :aria-label="`Inspect ${heroFlavor.name}`"
            >
              <CanVisual
                :flavor="heroFlavor"
                interactive
                shadow="none"
                class="drop-shadow-[-24px_24px_48px_rgba(0,0,0,0.38)]"
              />
            </RouterLink>
          </Transition>
        </div>
      </section>

      <!-- Full-bleed bottom bento strip (49% white · 25% black · 26% light blue) -->
      <section aria-label="Brand highlights" class="relative z-20 w-full">
        <div class="grid grid-cols-1 lg:grid-cols-[49fr_25fr_26fr]">
          <!-- 1. Never Go Out Of Style: stepped notch with blue < > squares above shorter white card -->
          <div class="flex flex-col">
            <!-- Desktop notch: two blue < > hero-switch squares flush to the black card's left edge -->
            <div class="hidden h-11 items-stretch justify-end lg:flex">
              <button
                type="button"
                class="grid h-11 w-11 place-items-center bg-[#2A7BE1] text-white transition hover:bg-[#3B8BF0]"
                aria-label="Previous hero flavor"
                @click="stepHero(-1)"
              >
                <ChevronLeft class="h-4 w-4" :stroke-width="2" />
              </button>
              <button
                type="button"
                class="grid h-11 w-11 place-items-center border-l border-white/15 bg-[#3585E8] text-white transition hover:bg-[#4695F5]"
                aria-label="Next hero flavor"
                @click="stepHero(1)"
              >
                <ChevronRight class="h-4 w-4" :stroke-width="2" />
              </button>
            </div>

            <!-- White promo card -->
            <RouterLink
              to="/shop"
              class="group relative flex flex-1 items-center justify-between gap-4 bg-white px-6 py-7 text-[#0D1E3A] transition-colors lg:pl-[23%] lg:pr-10 lg:py-6"
            >
              <div class="max-w-[26ch]">
                <h2 class="font-display text-sm font-bold uppercase tracking-[0.02em] text-[#111827] transition-colors group-hover:text-[#004B93] sm:text-[15px]">
                  Never Go Out Of Style
                </h2>
                <p class="mt-2.5 text-xs leading-relaxed text-slate-500">
                  Enjoy a taste of Pepsi's world with an exclusive look into music, sports, and entertainment.
                </p>
              </div>
              <div class="-my-2 w-16 shrink-0 transition-transform duration-500 ease-out-expo group-hover:-translate-y-1 sm:w-[72px] lg:w-[74px]">
                <BottleVisual />
              </div>
            </RouterLink>
          </div>

          <!-- 2. Diet Pepsi (black card + giant 0 cal watermark) -->
          <RouterLink
            to="/products/diet"
            class="group relative flex min-h-[190px] flex-col justify-center overflow-hidden bg-[#0A0B0E] px-6 py-8 text-white lg:min-h-[236px] lg:px-9 lg:py-8"
          >
            <div class="relative z-10 max-w-[28ch]">
              <h2 class="font-display text-sm font-bold uppercase tracking-[0.02em] text-white transition-colors group-hover:text-[#E32934] sm:text-[15px]">
                Diet Pepsi
              </h2>
              <p class="mt-2.5 text-xs leading-relaxed text-white/65">
                A no-calorie carbonated cola soft drink produced by PepsiCo, introduced in 1964 as a variant of Pepsi with no sugar.
              </p>
            </div>

            <span
              aria-hidden="true"
              class="pointer-events-none absolute -bottom-6 right-4 select-none font-display text-[112px] font-bold leading-none tracking-tighter text-white/[0.08] lg:text-[126px]"
            >
              0<span class="ml-0.5 text-2xl font-semibold tracking-normal">cal</span>
            </span>
          </RouterLink>

          <!-- 3. Pepsi History (light-blue card + round Play button straddling top junction + ice facets) -->
          <div class="relative flex min-h-[190px] flex-col justify-center bg-[#3A86E0] px-6 py-8 text-white lg:min-h-[236px] lg:px-10 lg:py-8">
            <!-- Round blue Play button straddling the black/blue card top junction -->
            <button
              type="button"
              class="absolute -top-7 right-6 z-30 grid h-14 w-14 place-items-center rounded-full bg-[#1C6FD8] text-white shadow-[0_18px_38px_rgba(0,0,0,0.34)] transition duration-300 hover:scale-105 hover:bg-[#E32934] lg:-left-11 lg:-top-11 lg:right-auto lg:h-[88px] lg:w-[88px]"
              aria-label="Play Pepsi rebranding concept film"
              @click="reelOpen = true"
            >
              <Play class="ml-0.5 h-5 w-5 fill-current lg:h-6 lg:w-6" />
            </button>

            <RouterLink to="/story" class="group relative z-10 block max-w-[29ch]">
              <h2 class="font-display text-sm font-bold uppercase tracking-[0.02em] text-white transition-opacity group-hover:opacity-85 sm:text-[15px]">
                Pepsi History
              </h2>
              <p class="mt-2.5 text-xs leading-relaxed text-white/85">
                Pepsi was first introduced as "Brad's Drink" in New Bern, N.C., in 1893 by Caleb Bradham, who made and sold it at his drugstore.
              </p>
            </RouterLink>

            <!-- Faceted ice crystals along bottom edge -->
            <svg
              viewBox="0 0 320 44"
              preserveAspectRatio="none"
              class="pointer-events-none absolute inset-x-0 bottom-0 h-10 w-full opacity-35"
              aria-hidden="true"
            >
              <polygon points="0,44 34,18 76,44" fill="#A6D4FF" />
              <polygon points="48,44 98,8 146,44" fill="#E3F2FF" />
              <polygon points="116,44 172,16 222,44" fill="#7AB8F5" />
              <polygon points="190,44 248,9 292,44" fill="#D4EBFF" />
              <polygon points="260,44 302,20 320,44" fill="#92C7FA" />
            </svg>
          </div>
        </div>
      </section>
    </div>

    <!-- ==================== SECTION 02: COLLECTION & PACK SHOWCASE (Image 2 Reference) ==================== -->
    <section
      id="home-collection"
      ref="collectionEl"
      aria-labelledby="collection-heading"
      class="relative mx-auto max-w-[1440px] px-6 pb-16 pt-20 sm:px-10 lg:px-[10%] lg:pb-20 lg:pt-28"
    >
      <div class="flex flex-col justify-between gap-6 border-b border-white/15 pb-7 sm:flex-row sm:items-end">
        <div>
          <p class="eyebrow text-white/55">02 · The Lineup</p>
          <h2 id="collection-heading" class="mt-2 font-display text-2xl font-semibold tracking-tight text-white sm:text-3xl">
            Explore the Collection
          </h2>
        </div>

        <div class="flex flex-wrap items-center gap-2" role="tablist" aria-label="Filter collection">
          <button
            v-for="cat in CATALOG_CATEGORIES"
            :key="cat.id"
            type="button"
            role="tab"
            :aria-selected="activeCatId === cat.id"
            class="rounded-full px-4 py-2 font-display text-[10px] font-semibold uppercase tracking-[0.16em] transition"
            :class="
              activeCatId === cat.id
                ? 'bg-white text-[#004B93]'
                : 'border border-white/25 text-white/75 hover:border-white/60 hover:text-white'
            "
            @click="activeCatId = cat.id"
          >
            {{ cat.label }}
          </button>
        </div>
      </div>

      <div class="mt-10 grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-4">
        <article
          v-for="flavor in filteredFlavors"
          :key="flavor.id"
          class="group relative flex flex-col justify-between bg-white/[0.06] p-5 transition-colors duration-300 hover:bg-white/[0.12]"
        >
          <RouterLink
            :to="`/products/${flavor.id}`"
            class="flex flex-col items-center pt-2 focus-visible:outline-none"
            :aria-label="`View ${flavor.name}`"
          >
            <div class="w-20 transition-transform duration-500 ease-out-expo group-hover:-translate-y-1.5 group-hover:scale-105 sm:w-24">
              <CanVisual :flavor="flavor" shadow="cast" />
            </div>
          </RouterLink>

          <div class="mt-5 flex items-end justify-between gap-2">
            <div class="min-w-0">
              <RouterLink :to="`/products/${flavor.id}`" class="block truncate font-display text-sm font-semibold text-white">
                {{ flavor.shortName }}
              </RouterLink>
              <p class="tabular mt-0.5 text-[11px] text-white/60">
                {{ defaultVol.ml }} ml · ${{ defaultVol.price.toFixed(2) }}
              </p>
            </div>
            <button
              type="button"
              class="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-white/30 text-white transition hover:border-white hover:bg-white hover:text-[#004B93]"
              :aria-label="`Add ${flavor.name} to cart`"
              @click="store.addFlavorToCart(flavor.id, DEFAULT_VOLUME)"
            >
              <Plus class="h-4 w-4" />
            </button>
          </div>
        </article>
      </div>

      <!-- Lifestyle / Merch pack banner -->
      <div class="mt-12 grid items-center gap-6 bg-[#072B5E] p-7 sm:grid-cols-[1fr_auto] sm:p-10">
        <div>
          <p class="eyebrow text-white/55">Capsule Drop</p>
          <h3 class="mt-2 font-display text-xl font-semibold text-white sm:text-2xl">
            Share a little. Connect more.
          </h3>
          <p class="mt-2 max-w-[48ch] text-xs leading-relaxed text-white/75 sm:text-sm">
            Pair your favorite zero-sugar or classic cans with limited-edition apparel and hardware from the Pepsi Shop.
          </p>
        </div>
        <div class="flex flex-wrap items-center gap-3">
          <RouterLink to="/shop" class="pill-outline pill-sm px-6 py-2.5">
            Pepsi Shop
            <ArrowUpRight class="h-3.5 w-3.5" />
          </RouterLink>
          <RouterLink to="/products" class="pill-solid pill-sm px-6 py-2.5">
            Full Catalogue
          </RouterLink>
        </div>
      </div>
    </section>

    <PromoModal :open="reelOpen" @close="reelOpen = false" />
  </div>
</template>
