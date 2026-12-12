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
  const clamped = Math.max(0, Math.min(CATALOG_CATEGORIES.length - 1, next))
  if (clamped === catIdx.value) return
  slideDir.value = clamped > catIdx.value ? 1 : -1
  catIdx.value = clamped
}

function stepCategory(delta: 1 | -1): void {
  const total = CATALOG_CATEGORIES.length
  slideDir.value = delta
  catIdx.value = (catIdx.value + delta + total) % total
}

function onWheel(e: WheelEvent): void {
  if (!isDesktop.value || wheelLocked || Math.abs(e.deltaY) < 28) return
  wheelLocked = true
  stepCategory(e.deltaY > 0 ? 1 : -1)
  window.setTimeout(() => {
    wheelLocked = false
  }, 620)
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

/* Mobile right-edge thin scroll bar (Image 9) */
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
    <!-- Left rail up/down white line arrows flanking the fixed social icons -->
    <button
      type="button"
      class="fixed left-[clamp(1.25rem,4vw,4.5rem)] top-[23dvh] z-30 hidden h-12 w-9 place-items-center text-white/75 transition hover:-translate-y-1 hover:text-white lg:grid"
      :aria-label="`Previous category (${CATALOG_CATEGORIES[(catIdx - 1 + CATALOG_CATEGORIES.length) % CATALOG_CATEGORIES.length]!.label})`"
      @click="stepCategory(-1)"
    >
      <LineArrow dir="up" />
    </button>
    <button
      type="button"
      class="fixed bottom-[15dvh] left-[clamp(1.25rem,4vw,4.5rem)] z-30 hidden h-12 w-9 place-items-center text-white/75 transition hover:translate-y-1 hover:text-white lg:grid"
      :aria-label="`Next category (${CATALOG_CATEGORIES[(catIdx + 1) % CATALOG_CATEGORIES.length]!.label})`"
      @click="stepCategory(1)"
    >
      <LineArrow dir="down" />
    </button>

    <!-- Right rail: 01 ── 03 vertical pager flanked by white up/down line arrows -->
    <div class="fixed right-[clamp(1.25rem,3.5vw,3.75rem)] top-1/2 z-30 hidden -translate-y-1/2 lg:block">
      <VerticalPager
        :count="CATALOG_CATEGORIES.length"
        :index="catIdx"
        arrows
        label="Category"
        @go="goCategory"
      />
    </div>

    <!-- ==================== DESKTOP 4x2 CATALOGUE STAGE (Image 3) ==================== -->
    <div class="hidden flex-1 flex-col justify-between px-[10%] pt-[clamp(4.75rem,10dvh,6.25rem)] lg:flex">
      <!-- Subtle category switcher strip -->
      <div class="flex items-center justify-between text-[11px]">
        <div class="flex items-center gap-6" role="tablist" aria-label="Product categories">
          <button
            v-for="(cat, idx) in CATALOG_CATEGORIES"
            :key="cat.id"
            type="button"
            role="tab"
            :aria-selected="idx === catIdx"
            class="font-display uppercase tracking-[0.18em] transition-colors"
            :class="idx === catIdx ? 'font-bold text-white' : 'font-semibold text-white/45 hover:text-white/80'"
            @click="goCategory(idx)"
          >
            {{ cat.label }}
          </button>
        </div>
        <span class="tabular font-display text-[10px] font-semibold uppercase tracking-[0.2em] text-white/45">
          0{{ catIdx + 1 }} / 0{{ CATALOG_CATEGORIES.length }} · {{ activeCategory.label }}
        </span>
      </div>

      <!-- Animated category grid -->
      <div class="my-auto py-4">
        <Transition
          mode="out-in"
          enter-active-class="transition duration-500 ease-out-expo"
          :enter-from-class="slideDir === 1 ? 'translate-y-10 opacity-0' : '-translate-y-10 opacity-0'"
          leave-active-class="transition duration-250 ease-in"
          :leave-to-class="slideDir === 1 ? '-translate-y-8 opacity-0' : 'translate-y-8 opacity-0'"
        >
          <div
            :key="activeCategory.id"
            class="grid grid-cols-4 gap-x-[clamp(1rem,2.5vw,2.5rem)] gap-y-[clamp(1.5rem,4.2dvh,3.25rem)]"
          >
            <RouterLink
              v-for="(flavor, idx) in desktopFlavors"
              :key="flavor.id"
              :to="`/products/${flavor.id}`"
              class="rise group relative flex flex-col items-center py-1 text-center outline-none focus-visible:ring-2 focus-visible:ring-white"
              :style="{ '--i': idx }"
              :aria-label="`Explore ${flavor.name}`"
            >
              <!-- Can stage: primary can scales ~1.28x on hover and reveals upright secondary side-can badge -->
              <div class="relative flex w-44 items-end justify-center xl:w-48">
                <!-- Upright secondary side-can badge on right (Image 3 hover state) -->
                <div
                  aria-hidden="true"
                  class="pointer-events-none absolute bottom-3 right-3 z-0 flex h-[clamp(112px,16dvh,144px)] w-[54px] translate-x-0 scale-90 flex-col items-center justify-center overflow-hidden rounded-[8px] opacity-0 shadow-[-16px_14px_28px_rgba(0,0,0,0.45)] ring-1 ring-white/15 transition-all duration-500 ease-out-expo group-hover:translate-x-5 group-hover:scale-100 group-hover:opacity-100 group-focus-visible:translate-x-5 group-focus-visible:scale-100 group-focus-visible:opacity-100"
                  :style="{
                    background: `linear-gradient(90deg, ${flavor.can.metal[0]} 0%, ${flavor.can.metal[1]} 44%, ${flavor.can.metal[2]} 72%, ${flavor.can.metal[0]} 100%)`,
                  }"
                >
                  <span class="absolute inset-x-0 top-0 h-2.5 bg-gradient-to-r from-zinc-500 via-white to-zinc-500 opacity-90" />
                  <span class="absolute inset-x-0 bottom-0 h-2 bg-gradient-to-r from-zinc-500 via-zinc-100 to-zinc-500 opacity-85" />
                  <span
                    class="select-none font-display text-[12px] font-extrabold italic uppercase tracking-wider [writing-mode:vertical-rl] rotate-180"
                    :style="{ color: flavor.can.labelColor }"
                  >
                    {{ flavor.sideLabel }}
                  </span>
                </div>

                <!-- Primary front can with directional left cast shadow -->
                <div
                  class="relative z-10 w-[clamp(96px,8.3vw,122px)] origin-bottom transition-transform duration-500 ease-out-expo group-hover:-translate-x-3 group-hover:scale-[1.26] group-focus-visible:-translate-x-3 group-focus-visible:scale-[1.26]"
                >
                  <CanVisual :flavor="flavor" shadow="cast" />
                </div>
              </div>

              <h2 class="mt-3 font-display text-xs font-semibold tracking-[0.01em] text-white/90 transition-colors duration-300 group-hover:text-white xl:text-[13px]">
                {{ flavor.shortName }}
              </h2>
            </RouterLink>
          </div>
        </Transition>
      </div>

      <SiteFooter class="!px-0" />
    </div>

    <!-- ==================== MOBILE & TABLET LAYOUT (Image 9) ==================== -->
    <div class="relative flex flex-1 flex-col justify-between px-5 pb-4 pt-16 sm:px-8 lg:hidden">
      <!-- Thin right-edge scroll track matching Image 9 -->
      <div aria-hidden="true" class="pointer-events-none fixed bottom-20 right-2.5 top-24 z-20 w-px bg-white/20">
        <span
          class="block h-14 w-[2px] -translate-x-[0.5px] bg-white transition-transform duration-150"
          :style="{ transform: `translate(-0.5px, ${mobileScrollPct * 180}%)` }"
        />
      </div>

      <div>
        <h1 class="font-display text-center text-2xl font-semibold tracking-tight text-white sm:text-3xl">
          Products
        </h1>

        <div class="mt-7 grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-4 sm:gap-x-6 sm:gap-y-10">
          <RouterLink
            v-for="(flavor, idx) in FLAVORS"
            :key="flavor.id"
            :to="`/products/${flavor.id}`"
            class="rise flex flex-col items-center text-center outline-none"
            :style="{ '--i': idx }"
          >
            <div class="w-24 sm:w-28">
              <CanVisual :flavor="flavor" shadow="cast" />
            </div>
            <h2 class="mt-2.5 font-display text-xs font-semibold text-white/95 sm:text-sm">
              {{ flavor.shortName }}
            </h2>
          </RouterLink>
        </div>
      </div>

      <SiteFooter class="mt-10 !px-0" />
    </div>
  </div>
</template>
