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
    <!-- Desktop right-edge razor-thin pager (01 ── 02) aligned at 5.5% -->
    <div class="fixed right-[5.5%] top-[53%] z-30 hidden -translate-y-1/2 lg:block">
      <VerticalPager :count="2" :index="homeSection" label="Section" @go="goSection" />
    </div>

    <!-- ==================== FIRST VIEWPORT: HERO + FULL-BLEED BENTO ==================== -->
    <div ref="heroEl" class="relative flex flex-col justify-between lg:min-h-dvh">
      <!-- Hero stage (cleanly crops oversized painted-shoulder can across the red/white mark) -->
      <section
        aria-labelledby="home-hero-title"
        class="home-campaign relative flex min-h-[346px] items-center overflow-hidden px-6 pb-8 pt-14 sm:min-h-[400px] sm:px-10 lg:min-h-[68dvh] lg:flex-1 lg:pb-10 lg:pl-[14.5%] lg:pr-[10%] lg:pt-20"
      >
        <!-- Left copy column -->
        <div class="home-campaign-copy relative z-10 max-w-[215px] sm:max-w-sm lg:max-w-[395px]">
          <h1
            id="home-hero-title"
            class="font-display text-[1.75rem] font-bold leading-[1.12] tracking-[-0.02em] text-white sm:text-4xl lg:text-[clamp(2.65rem,3.8vw,3.6rem)] lg:leading-[1.08]"
          >
            Get More
            <br />
            With Pepsi
          </h1>

          <!-- Mobile concise 3-line subcopy; Desktop full 3-line subcopy matching respective references -->
          <p class="mt-3 text-[12px] leading-[1.55] text-white/75 sm:hidden">
            Explore every Pepsi flavor and compare ingredients.
          </p>
          <p class="mt-3.5 hidden max-w-[42ch] text-sm leading-[1.6] text-white/75 sm:block">
            All Your Favorite Flavors. The gang's all here. Compare flavors, get nutritional facts and check out
            ingredients for all our Pepsi products.
          </p>

          <div class="mt-5 lg:mt-6">
            <RouterLink to="/products" class="pill-outline pill-sm px-6 lg:px-7">View Products</RouterLink>
          </div>
        </div>

        <!-- Monumental painted-shoulder hero can: cropped across the red/white disc by the bento strip -->
        <div
          class="home-campaign-art pointer-events-none absolute -right-[92px] top-[15%] w-[248px] sm:-right-12 sm:w-80 lg:pointer-events-auto lg:left-[58.5%] lg:right-auto lg:top-[12%] lg:w-[clamp(420px,41.5vw,590px)] lg:-translate-x-1/2"
        >
          <Transition :name="direction === 1 ? 'slide-next' : 'slide-prev'" mode="out-in">
            <RouterLink
              :key="heroFlavor.id"
              :to="`/products/${heroFlavor.id}`"
              class="block focus-visible:outline-none"
              :aria-label="`Inspect ${heroFlavor.name}`"
            >
              <CanVisual
                :flavor="heroFlavor"
                interactive
                shadow="none"
                class="drop-shadow-[-20px_16px_36px_rgba(0,0,0,0.42)]"
              />
            </RouterLink>
          </Transition>
        </div>
      </section>

      <!-- Full-bleed bottom bento strip (49% white · 25% black · 26% light blue on desktop) -->
      <section aria-label="Brand highlights" class="relative z-20 w-full">
        <div class="grid grid-cols-1 lg:grid-cols-[49fr_25fr_26fr]">
          <!-- 1. Never Go Out Of Style: stepped notch with blue < > squares + bottom-cropped PET bottle -->
          <div class="flex flex-col">
            <!-- Desktop notch: two 36x36 blue < > hero-switch squares flush to the black card's left edge -->
            <div class="hidden h-9 items-stretch justify-end lg:flex">
              <button
                type="button"
                class="grid h-9 w-9 place-items-center bg-[#2070D8] text-white transition hover:bg-[#2E7FE8]"
                aria-label="Previous hero flavor"
                @click="stepHero(-1)"
              >
                <ChevronLeft class="h-3.5 w-3.5" :stroke-width="1.9" />
              </button>
              <button
                type="button"
                class="grid h-9 w-9 place-items-center border-l border-white/15 bg-[#2B7CE4] text-white transition hover:bg-[#3A8CF2]"
                aria-label="Next hero flavor"
                @click="stepHero(1)"
              >
                <ChevronRight class="h-3.5 w-3.5" :stroke-width="1.9" />
              </button>
            </div>

            <!-- White promo card (pl-[29.6%] of 49% col aligns text exactly with Hero left-[14.5%]!) -->
            <RouterLink
              to="/shop"
              class="group relative flex min-h-[178px] flex-1 items-center justify-between gap-3 overflow-hidden bg-white px-6 py-5 text-[#0D1E3A] transition-colors lg:min-h-[176px] lg:py-5 lg:pl-[29.6%] lg:pr-7"
            >
              <div class="relative z-10 max-w-[21ch] lg:max-w-[27ch]">
                <!-- Mobile: 2-line Pepsi-blue title; Desktop: 1-line dark ink title (matching both references!) -->
                <h2 class="font-display text-[14px] font-extrabold uppercase leading-[1.24] tracking-[0.01em] text-[#1557B0] lg:text-[12.5px] lg:leading-tight lg:text-[#181C24] lg:group-hover:text-[#004B93]">
                  Never Go Out<br class="lg:hidden" />
                  Of Style
                </h2>
                <p class="mt-2 text-[10px] leading-[1.52] text-slate-500">
                  Enjoy a taste of Pepsi's world with an exclusive look into music, sports, and entertainment.
                </p>
              </div>

              <!-- Wide-shoulder PET bottle cropped cleanly at the bottom edge of the white card -->
              <div class="-mb-16 mt-1 w-[88px] shrink-0 self-end transition-transform duration-300 ease-out group-hover:-translate-y-1 sm:w-[96px] lg:-mb-16 lg:w-[92px]">
                <BottleVisual />
              </div>
            </RouterLink>
          </div>

          <!-- 2. Diet Pepsi (black card + vertical 'cal' & giant cropped '0' on mobile, '0 cal' on desktop) -->
          <RouterLink
            to="/products/diet"
            class="group relative flex min-h-[176px] flex-col justify-center overflow-hidden bg-[#07080A] px-6 py-6 text-white lg:min-h-[212px] lg:px-8 lg:py-6"
          >
            <div class="relative z-10 max-w-[24ch] lg:max-w-[26ch]">
              <h2 class="font-display text-[13.5px] font-extrabold uppercase tracking-[0.02em] text-white transition-colors group-hover:text-[#E32934] lg:text-[12.5px]">
                Diet Pepsi
              </h2>
              <p class="mt-2 text-[10px] leading-[1.55] text-white/55">
                A no-calorie carbonated cola soft drink produced by PepsiCo, introduced in 1964 as a variant of Pepsi with no sugar.
              </p>
            </div>

            <!-- Mobile watermark: vertical rotated 'cal' + huge full-height cropped '0' on right (matching Mobile Home reference) -->
            <div
              aria-hidden="true"
              class="pointer-events-none absolute -bottom-5 -right-3 flex select-none items-end text-white/[0.13] lg:hidden"
            >
              <span class="mb-7 -mr-2 -rotate-90 font-display text-[22px] font-extrabold tracking-tight">cal</span>
              <span class="font-display text-[152px] font-bold leading-[0.78] tracking-tighter">0</span>
            </div>

            <!-- Desktop watermark: giant cropped '0 cal' along bottom -->
            <span
              aria-hidden="true"
              class="pointer-events-none absolute -bottom-7 left-5 hidden select-none font-display text-[122px] font-bold leading-none tracking-tighter text-white/[0.09] lg:block"
            >
              0<span class="ml-1 text-[34px] font-bold tracking-normal">cal</span>
            </span>
          </RouterLink>

          <!-- 3. Pepsi History (light-blue card + Desktop junction Play circle + bottom crushed-ice band) -->
          <div class="relative flex min-h-[176px] flex-col justify-center bg-[#2B7DE0] px-6 pb-11 pt-6 text-white lg:min-h-[212px] lg:px-9 lg:pb-11 lg:pt-6">
            <!-- Round blue Play button straddling the black/blue card top junction on Desktop -->
            <button
              type="button"
              class="absolute -left-[34px] -top-[34px] z-30 hidden h-[68px] w-[68px] place-items-center rounded-full bg-[#2B7DE0] text-white shadow-[0_14px_30px_rgba(0,0,0,0.34)] transition duration-200 hover:scale-105 hover:bg-[#E32934] lg:grid"
              aria-label="Play Pepsi rebranding concept film"
              @click="reelOpen = true"
            >
              <Play class="ml-0.5 h-5 w-5 fill-current" />
            </button>

            <RouterLink to="/story" class="group relative z-10 block max-w-[27ch]">
              <h2 class="font-display text-[13.5px] font-extrabold uppercase tracking-[0.02em] text-white transition-opacity group-hover:opacity-85 lg:text-[12.5px]">
                Pepsi History
              </h2>
              <p class="mt-2 text-[10px] leading-[1.55] text-white/80">
                Pepsi was first introduced as "Brad's Drink" in New Bern, US, in 1893 by Caleb Bradham, who made and sold it at his drugstore.
              </p>
            </RouterLink>

            <!-- Realistic layered frosted ice-crystal strip along bottom edge -->
            <div class="pointer-events-none absolute inset-x-0 bottom-0 h-9 overflow-hidden bg-[#1D5CA8]/45" aria-hidden="true">
              <svg viewBox="0 0 320 36" preserveAspectRatio="none" class="h-full w-full">
                <polygon points="0,36 18,8 46,24 72,4 104,36" fill="#8CC2FA" opacity="0.55" />
                <polygon points="34,36 66,12 96,28 128,6 164,36" fill="#DCEEFF" opacity="0.65" />
                <polygon points="108,36 144,10 176,26 210,4 246,36" fill="#7AB6F5" opacity="0.55" />
                <polygon points="184,36 222,8 256,24 288,6 320,36" fill="#E6F4FF" opacity="0.65" />
                <polygon points="242,36 274,14 304,22 320,10 320,36" fill="#9ACEFF" opacity="0.5" />
              </svg>
            </div>
          </div>
        </div>
      </section>
    </div>

    <!-- ==================== SECTION 02: COLLECTION & PACK SHOWCASE ==================== -->
    <section
      id="home-collection"
      ref="collectionEl"
      aria-labelledby="collection-heading"
      class="relative mx-auto max-w-[1380px] px-6 pb-14 pt-16 sm:px-10 lg:px-[10%] lg:pb-16 lg:pt-24"
    >
      <div class="flex flex-col justify-between gap-5 border-b border-white/15 pb-6 sm:flex-row sm:items-end">
        <div>
          <p class="eyebrow text-white/50">02 · The Lineup</p>
          <h2 id="collection-heading" class="mt-1.5 font-display text-xl font-bold tracking-tight text-white sm:text-2xl">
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
            class="rounded-full px-4 py-1.5 font-display text-[9.5px] font-semibold uppercase tracking-[0.14em] transition"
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

      <div class="mt-8 grid grid-cols-2 gap-4 sm:gap-5 lg:grid-cols-4">
        <article
          v-for="flavor in filteredFlavors"
          :key="flavor.id"
          class="group relative flex flex-col justify-between bg-white/[0.06] p-5 transition-colors duration-200 hover:bg-white/[0.11]"
        >
          <RouterLink
            :to="`/products/${flavor.id}`"
            class="flex flex-col items-center pt-1 focus-visible:outline-none"
            :aria-label="`View ${flavor.name}`"
          >
            <div class="w-20 transition-transform duration-300 ease-out group-hover:-translate-y-1 group-hover:scale-105 sm:w-24">
              <CanVisual :flavor="flavor" shadow="cast" />
            </div>
          </RouterLink>

          <div class="mt-4 flex items-end justify-between gap-2">
            <div class="min-w-0">
              <RouterLink :to="`/products/${flavor.id}`" class="block truncate font-display text-xs font-semibold text-white sm:text-sm">
                {{ flavor.shortName }}
              </RouterLink>
              <p class="tabular mt-0.5 text-[10.5px] text-white/60">
                {{ defaultVol.ml }} ml · ${{ defaultVol.price.toFixed(2) }}
              </p>
            </div>
            <button
              type="button"
              class="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-white/30 text-white transition hover:border-white hover:bg-white hover:text-[#004B93]"
              :aria-label="`Add ${flavor.name} to cart`"
              @click="store.addFlavorToCart(flavor.id, DEFAULT_VOLUME)"
            >
              <Plus class="h-3.5 w-3.5" />
            </button>
          </div>
        </article>
      </div>

      <!-- Lifestyle / Merch pack banner -->
      <div class="mt-10 grid items-center gap-6 bg-[#072B5E] p-7 sm:grid-cols-[1fr_auto] sm:p-9">
        <div>
          <p class="eyebrow text-white/50">Capsule Drop</p>
          <h3 class="mt-1.5 font-display text-lg font-bold text-white sm:text-xl">
            Share a little. Connect more.
          </h3>
          <p class="mt-1.5 max-w-[48ch] text-xs leading-relaxed text-white/75">
            Pair your favorite zero-sugar or classic cans with limited-edition apparel and hardware from the Pepsi Shop.
          </p>
        </div>
        <div class="flex flex-wrap items-center gap-3">
          <RouterLink to="/shop" class="pill-outline pill-sm">
            Pepsi Shop
            <ArrowUpRight class="h-3.5 w-3.5" />
          </RouterLink>
          <RouterLink to="/products" class="pill-solid pill-sm">
            Full Catalogue
          </RouterLink>
        </div>
      </div>
    </section>

    <PromoModal :open="reelOpen" @close="reelOpen = false" />
  </div>
</template>

<style scoped>
@media (max-width: 479px) {
  .home-campaign-copy { max-width: min(59%, 230px); }
  .home-campaign-art { width: clamp(190px, 64vw, 295px); right: -22%; top: 19%; }
}
@media (min-width: 640px) and (max-width: 1023px) {
  .home-campaign { min-height: clamp(410px, 49dvh, 550px); }
  .home-campaign-copy { max-width: 48%; }
  .home-campaign-art { width: clamp(340px, 49vw, 500px); right: -5%; top: 12%; }
}
</style>
