<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { CATALOG_CATEGORIES, FLAVORS, getFlavor } from '@/data/products'
import { useMediaQuery } from '@/composables/useMediaQuery'
import CanVisual from '@/components/product/CanVisual.vue'
import LineArrow from '@/components/product/LineArrow.vue'
import VerticalPager from '@/components/product/VerticalPager.vue'
import SiteFooter from '@/components/layout/SiteFooter.vue'

const isDesktop = useMediaQuery('(min-width: 1024px)')
const catIdx = ref(0)
const slideDir = ref<1 | -1>(1)
let wheelLocked = false

const activeCategory = computed(() => CATALOG_CATEGORIES[catIdx.value]!)
const desktopFlavors = computed(() => activeCategory.value.flavors.map((id) => getFlavor(id)))

function goCategory(next: number): void {
  const total = CATALOG_CATEGORIES.length
  const wrapped = ((next % total) + total) % total
  if (wrapped === catIdx.value) return
  slideDir.value = next > catIdx.value ? 1 : -1
  catIdx.value = wrapped
}

function stepCategory(delta: 1 | -1): void {
  slideDir.value = delta
  const total = CATALOG_CATEGORIES.length
  catIdx.value = (catIdx.value + delta + total) % total
}

function onWheel(e: WheelEvent): void {
  if (!isDesktop.value || wheelLocked || Math.abs(e.deltaY) < 32) return
  wheelLocked = true
  stepCategory(e.deltaY > 0 ? 1 : -1)
  window.setTimeout(() => {
    wheelLocked = false
  }, 460)
}

function onKeydown(e: KeyboardEvent): void {
  if (!isDesktop.value) return
  const target = e.target as HTMLElement | null
  if (target?.closest('input, textarea, select')) return
  if (e.key === 'ArrowDown' || e.key === 'PageDown') {
    e.preventDefault()
    stepCategory(1)
  } else if (e.key === 'ArrowUp' || e.key === 'PageUp') {
    e.preventDefault()
    stepCategory(-1)
  }
}

/* Mobile right-edge inset scroll track (matching Reference Mobile Products) */
const mobileScrollPct = ref(0)
function onMobileScroll(): void {
  const max = document.documentElement.scrollHeight - window.innerHeight
  mobileScrollPct.value = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0
}

onMounted(() => {
  window.addEventListener('keydown', onKeydown)
  window.addEventListener('scroll', onMobileScroll, { passive: true })
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  window.removeEventListener('scroll', onMobileScroll)
})
</script>

<template>
  <div class="relative flex min-h-dvh flex-col justify-between" @wheel.passive="onWheel">
    <!-- ==================== DESKTOP LEFT & RIGHT VERTICAL LINE-ARROW RAILS ==================== -->
    <!-- Left rail delicate up/down line-arrows aligned on the 5.5% social rail axis -->
    <button
      type="button"
      class="fixed left-[5.5%] top-[33%] z-30 hidden h-7 w-7 -translate-y-1/2 place-items-center text-white/55 transition hover:-translate-y-[58%] hover:text-white lg:grid"
      :aria-label="`Previous category (${CATALOG_CATEGORIES[(catIdx - 1 + CATALOG_CATEGORIES.length) % CATALOG_CATEGORIES.length]!.label})`"
      @click="stepCategory(-1)"
    >
      <LineArrow dir="up" />
    </button>
    <button
      type="button"
      class="fixed left-[5.5%] top-[76%] z-30 hidden h-7 w-7 -translate-y-1/2 place-items-center text-white/55 transition hover:-translate-y-[42%] hover:text-white lg:grid"
      :aria-label="`Next category (${CATALOG_CATEGORIES[(catIdx + 1) % CATALOG_CATEGORIES.length]!.label})`"
      @click="stepCategory(1)"
    >
      <LineArrow dir="down" />
    </button>

    <!-- Right rail: 01 ── 03 razor-thin sliding pager + delicate up/down line arrows at 5.5% -->
    <div class="fixed right-[5.5%] top-[54%] z-30 hidden -translate-y-1/2 lg:block">
      <VerticalPager
        :count="CATALOG_CATEGORIES.length"
        :index="catIdx"
        arrows
        label="Category"
        @go="goCategory"
      />
    </div>

    <!-- ==================== DESKTOP 4x2 CATALOGUE STAGE (Reference Image 1) ==================== -->
    <div class="hidden min-h-dvh flex-1 flex-col justify-between pt-[clamp(4.25rem,8.8dvh,5rem)] lg:flex">
      <h1 class="sr-only">Pepsi Products Catalogue — {{ activeCategory.label }}</h1>

      <div class="mx-auto my-auto w-full max-w-[1380px] px-[13%] py-2">
        <Transition :name="slideDir === 1 ? 'vslide-next' : 'vslide-prev'" mode="out-in">
          <div
            :key="activeCategory.id"
            class="grid grid-cols-4 gap-x-[clamp(1.25rem,3vw,3rem)] gap-y-[clamp(1.35rem,3.8dvh,2.75rem)]"
          >
            <RouterLink
              v-for="flavor in desktopFlavors"
              :key="flavor.id"
              :to="`/products/${flavor.id}`"
              class="group relative flex flex-col items-center text-center outline-none focus-visible:ring-2 focus-visible:ring-white"
              :aria-label="`Explore ${flavor.name}`"
            >
              <!-- Can stage: main can scales smoothly in place & reveals realistic 3D mini side-can on right -->
              <div class="relative flex w-40 items-end justify-center xl:w-44">
                <!-- Realistic 3D upright mini side-can sliding out on the same floor baseline -->
                <div
                  aria-hidden="true"
                  class="pointer-events-none absolute bottom-[2%] left-1/2 z-0 flex h-[74%] w-[46px] translate-x-1 scale-90 flex-col items-center justify-center overflow-hidden rounded-[8px] opacity-0 shadow-[0_14px_24px_rgba(0,0,0,0.5)] transition-[transform,opacity] duration-300 ease-out group-hover:translate-x-[44px] group-hover:scale-100 group-hover:opacity-100 group-focus-visible:translate-x-[44px] group-focus-visible:scale-100 group-focus-visible:opacity-100 xl:w-[50px] xl:group-hover:translate-x-[50px]"
                  :style="{
                    background: `linear-gradient(90deg, ${flavor.can.metal[0]} 0%, ${flavor.can.metal[1]} 38%, ${flavor.can.metal[2]} 72%, ${flavor.can.metal[0]} 100%)`,
                  }"
                >
                  <!-- Dark chrome rolled top & bottom rims -->
                  <span class="absolute inset-x-1 top-0 h-[3px] rounded-b bg-gradient-to-r from-zinc-900 via-zinc-300 to-zinc-900 opacity-90" />
                  <span class="absolute inset-x-1 bottom-0 h-[3px] rounded-t bg-black/80" />
                  <!-- Bold vertical side typography (e.g. PEPSI ZERO) -->
                  <span
                    class="select-none px-0.5 text-center font-display text-[11px] font-extrabold uppercase leading-[0.92] tracking-[0.04em] [writing-mode:vertical-rl] rotate-180"
                    :style="{ color: flavor.id === 'diet' || flavor.id === 'crystal' ? '#141619' : '#E5E7EB' }"
                  >
                    {{ flavor.sideLabel }}
                  </span>
                </div>

                <!-- Primary front can -->
                <div
                  class="relative z-10 w-[clamp(86px,7.5vw,110px)] origin-bottom transition-transform duration-300 ease-out will-change-transform group-hover:-translate-x-1.5 group-hover:scale-[1.2] group-focus-visible:-translate-x-1.5 group-focus-visible:scale-[1.2]"
                >
                  <CanVisual :flavor="flavor" shadow="cast" />
                </div>
              </div>

              <h2 class="mt-2 font-display text-[11px] font-semibold tracking-[0.01em] text-white/90 transition-colors duration-200 group-hover:text-white">
                {{ flavor.shortName }}
              </h2>
            </RouterLink>
          </div>
        </Transition>
      </div>

      <SiteFooter />
    </div>

    <!-- ==================== MOBILE & TABLET DIRECTORY (Reference Image 5 / Mobile App) ==================== -->
    <div class="relative flex min-h-dvh flex-col px-6 pb-8 pt-12 sm:justify-center sm:px-10 lg:hidden">
      <!-- Inset right-side scroll indicator matching Reference Mobile Products -->
      <div aria-hidden="true" class="pointer-events-none fixed right-4 top-[22%] z-20 h-[34%] w-[1.5px] bg-white/20">
        <span
          class="block h-[28%] w-full bg-white/85 transition-transform duration-150 ease-out"
          :style="{ transform: `translateY(${mobileScrollPct * 255}%)` }"
        />
      </div>

      <h1 class="text-center font-display text-[17px] font-bold tracking-[-0.01em] text-white sm:text-xl">
        Products
      </h1>

      <!-- Clean 2-column visual can grid without text clutter underneath (matching reference mobile UI) -->
      <div class="mx-auto mt-7 grid w-full max-w-[334px] grid-cols-2 gap-x-7 gap-y-8 sm:mt-10 sm:max-w-[680px] sm:grid-cols-4 sm:gap-x-5 sm:gap-y-12">
        <RouterLink
          v-for="flavor in FLAVORS"
          :key="flavor.id"
          :to="`/products/${flavor.id}`"
          class="group flex flex-col items-center rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
          :aria-label="flavor.name"
        >
          <div class="w-[106px] transition-transform duration-200 active:scale-95 sm:w-[clamp(100px,16vw,148px)]">
            <CanVisual :flavor="flavor" shadow="cast" />
          </div>
          <span class="mt-2 text-center text-xs font-medium text-white/90">{{ flavor.shortName }}</span>
        </RouterLink>
      </div>
    </div>
  </div>
</template>
