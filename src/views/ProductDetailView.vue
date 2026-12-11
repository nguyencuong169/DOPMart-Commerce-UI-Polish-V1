<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { ArrowLeft, ChevronLeft, ChevronRight, LayoutGrid } from 'lucide-vue-next'
import { scaleNutrition, type FlavorId } from '@/data/products'
import { usePepsiStore } from '@/stores/usePepsiStore'
import { useTweenedNumber } from '@/composables/useTweenedNumber'
import CanVisual from '@/components/product/CanVisual.vue'
import NutritionBar from '@/components/product/NutritionBar.vue'
import VolumeSelector from '@/components/product/VolumeSelector.vue'
import ProductsQuickDrawer from '@/components/product/ProductsQuickDrawer.vue'

const store = usePepsiStore()
const router = useRouter()

const direction = ref<1 | -1>(1)
const quickDrawerOpen = ref(false)

const volumeModel = computed({
  get: () => store.selectedVolumeId,
  set: (v) => store.setVolume(v),
})

const scaledCalories = computed(
  () => scaleNutrition(store.activeFlavor.nutrition, store.selectedVolume.ml).calories,
)
const tweenedCal = useTweenedNumber(() => scaledCalories.value)
const tweenedMl = useTweenedNumber(() => store.selectedVolume.ml)

function goFlavor(id: FlavorId, dir: 1 | -1): void {
  direction.value = dir
  router.push(`/products/${id}`)
}

function stepFlavor(dir: 1 | -1): void {
  const target = dir === 1 ? store.nextFlavor : store.prevFlavor
  goFlavor(target.id, dir)
}

function buyNow(): void {
  store.addFlavorToCart(store.activeFlavor.id, store.selectedVolume.id)
}

function onKeydown(e: KeyboardEvent): void {
  const target = e.target as HTMLElement | null
  if (target?.closest('[role="radiogroup"], input, textarea, select')) return
  if (e.key === 'ArrowRight') stepFlavor(1)
  else if (e.key === 'ArrowLeft') stepFlavor(-1)
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
</script>

<template>
  <div class="relative flex min-h-dvh flex-col justify-between pt-16 lg:pt-24">
    <!-- ==================== DESKTOP LAYOUT ==================== -->
    <div
      class="mx-auto hidden w-full max-w-[1440px] flex-1 items-center gap-12 px-24 py-8 lg:grid lg:grid-cols-[1.1fr_0.9fr] xl:px-28"
    >
      <!-- Left/Center column -->
      <div class="flex max-w-[540px] flex-col">
        <RouterLink
          to="/products"
          class="group mb-5 inline-flex w-fit items-center gap-2.5 text-theme-ink/60 transition-colors hover:text-theme-ink"
          aria-label="Back to all Pepsi products"
        >
          <ArrowLeft class="h-4 w-4 transition-transform duration-300 group-hover:-translate-x-1" />
          <span class="h-px w-6 bg-current opacity-50 transition-all duration-300 group-hover:w-8" />
          <span class="eyebrow">All Flavors</span>
        </RouterLink>

        <Transition
          mode="out-in"
          enter-active-class="transition duration-400 ease-out-expo"
          :enter-from-class="direction === 1 ? 'translate-y-3 opacity-0' : '-translate-y-3 opacity-0'"
          leave-active-class="transition duration-200 ease-in"
          :leave-to-class="direction === 1 ? '-translate-y-2 opacity-0' : 'translate-y-2 opacity-0'"
        >
          <div :key="store.activeFlavor.id">
            <h1 class="text-display text-[clamp(2.5rem,4.1vw,3.75rem)] leading-[1.03] text-theme-ink">
              {{ store.activeFlavor.name }}
            </h1>
            <p class="mt-4 max-w-[52ch] text-xs leading-relaxed text-theme-ink/75 xl:text-[13px]">
              {{ store.activeFlavor.ingredients }}
            </p>
          </div>
        </Transition>

        <div class="mt-7">
          <NutritionBar :flavor="store.activeFlavor" :volume="store.selectedVolume" />
        </div>

        <div class="mt-7 flex flex-wrap items-center gap-5">
          <button type="button" class="pill-outline px-9 py-3" @click="buyNow">Buy Now</button>
          <p class="tabular text-xs font-semibold text-theme-ink/75">
            ${{ store.selectedVolume.price.toFixed(2) }}
            <span class="mx-1.5 opacity-40">·</span>
            {{ store.selectedVolume.liters }} L {{ store.selectedVolume.container === 'bottle' ? 'Bottle' : 'Can' }}
          </p>
        </div>

        <div class="mt-8">
          <VolumeSelector v-model="volumeModel" />
        </div>
      </div>

      <!-- Right column: can showcase + quick-switch + floating white spec badge -->
      <div class="relative flex flex-col items-center justify-center py-6">
        <div class="relative flex w-full items-center justify-center">
          <button
            type="button"
            class="icon-btn absolute left-0 z-20 h-11 w-11 border border-theme-ink/20 bg-black/15 backdrop-blur-sm hover:border-theme-ink"
            :aria-label="`Previous flavor: ${store.prevFlavor.name}`"
            @click="stepFlavor(-1)"
          >
            <ChevronLeft class="h-5 w-5" />
          </button>

          <Transition
            mode="out-in"
            enter-active-class="transition duration-500 ease-out-expo"
            :enter-from-class="direction === 1 ? 'translate-x-12 scale-95 opacity-0' : '-translate-x-12 scale-95 opacity-0'"
            leave-active-class="transition duration-250 ease-in"
            :leave-to-class="direction === 1 ? '-translate-x-10 scale-95 opacity-0' : 'translate-x-10 scale-95 opacity-0'"
          >
            <div :key="store.activeFlavor.id" class="w-[clamp(190px,19vw,270px)]">
              <CanVisual
                :flavor="store.activeFlavor"
                reflection
                interactive
                :alt="`${store.activeFlavor.name} aluminum can`"
              />
            </div>
          </Transition>

          <button
            type="button"
            class="icon-btn absolute right-0 z-20 h-11 w-11 border border-theme-ink/20 bg-black/15 backdrop-blur-sm hover:border-theme-ink"
            :aria-label="`Next flavor: ${store.nextFlavor.name}`"
            @click="stepFlavor(1)"
          >
            <ChevronRight class="h-5 w-5" />
          </button>
        </div>

        <!-- Floating bottom-right white spec badge -->
        <aside
          aria-label="Serving specification"
          class="absolute bottom-2 right-0 z-20 w-44 overflow-hidden rounded-sm bg-white text-[#0A0B0E] shadow-2xl"
        >
          <div class="px-5 pb-4 pt-5">
            <p class="tabular font-display text-2xl font-extrabold leading-none">
              {{ Math.round(tweenedMl) }} ml
            </p>
            <p class="mt-1 text-[11px] font-medium text-slate-500">Serving Size</p>
            <p class="mt-4 text-[11px] font-semibold leading-snug text-slate-700">
              {{ store.selectedVolume.servingsLabel }}
            </p>
          </div>
          <div class="h-2.5 w-full bg-theme-accent transition-colors duration-500" />
        </aside>
      </div>
    </div>

    <!-- ==================== MOBILE LAYOUT ==================== -->
    <div class="flex flex-1 flex-col justify-between pt-2 lg:hidden">
      <div class="flex flex-1 flex-col items-center px-5 pb-4">
        <Transition mode="out-in" name="fade">
          <h1 :key="store.activeFlavor.id" class="text-display text-center text-2xl text-theme-ink sm:text-3xl">
            {{ store.activeFlavor.name }}
          </h1>
        </Transition>

        <!-- Centered can + < > quick-switch + overlapping spec card -->
        <div class="relative my-4 flex w-full max-w-sm items-center justify-center">
          <button
            type="button"
            class="icon-btn absolute left-0 z-20 h-11 w-11"
            :aria-label="`Previous flavor: ${store.prevFlavor.name}`"
            @click="stepFlavor(-1)"
          >
            <ChevronLeft class="h-6 w-6" />
          </button>

          <Transition
            mode="out-in"
            enter-active-class="transition duration-400 ease-out-expo"
            :enter-from-class="direction === 1 ? 'translate-x-8 opacity-0' : '-translate-x-8 opacity-0'"
            leave-active-class="transition duration-200 ease-in"
            :leave-to-class="direction === 1 ? '-translate-x-8 opacity-0' : 'translate-x-8 opacity-0'"
          >
            <div :key="store.activeFlavor.id" class="w-40 sm:w-44">
              <CanVisual :flavor="store.activeFlavor" reflection :alt="store.activeFlavor.name" />
            </div>
          </Transition>

          <button
            type="button"
            class="icon-btn absolute right-0 z-20 h-11 w-11"
            :aria-label="`Next flavor: ${store.nextFlavor.name}`"
            @click="stepFlavor(1)"
          >
            <ChevronRight class="h-6 w-6" />
          </button>

          <!-- Floating spec badge overlapping bottom-right -->
          <div class="absolute bottom-3 right-1 z-20 w-32 overflow-hidden rounded-sm bg-white text-[#0A0B0E] shadow-xl">
            <div class="border-b border-slate-200 px-3.5 py-2.5">
              <p class="tabular font-display text-base font-extrabold leading-none">
                {{ Math.round(tweenedMl) }} ml
              </p>
              <p class="mt-0.5 text-[10px] text-slate-500">Serving Size</p>
            </div>
            <div class="px-3.5 py-2.5">
              <p class="tabular font-display text-base font-extrabold leading-none">
                {{ Math.round(tweenedCal) }} cal
              </p>
              <p class="mt-0.5 text-[10px] text-slate-500">Per Serving</p>
            </div>
            <div class="h-2 w-full bg-theme-accent transition-colors duration-500" />
          </div>
        </div>

        <!-- Mobile nutrition summary strip (scroll-snapped) -->
        <div class="w-full max-w-md">
          <button type="button" class="pill-outline w-full py-3.5" @click="buyNow">
            Buy Now · ${{ store.selectedVolume.price.toFixed(2) }}
          </button>

          <div class="mt-5">
            <VolumeSelector v-model="volumeModel" compact />
          </div>

          <div class="mt-6">
            <NutritionBar :flavor="store.activeFlavor" :volume="store.selectedVolume" />
          </div>
        </div>
      </div>

      <!-- Bottom PRODUCTS drawer trigger bar -->
      <button
        type="button"
        class="mt-4 flex w-full items-center justify-center gap-2.5 bg-black/25 px-6 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 font-display text-xs font-bold uppercase tracking-nav text-theme-ink transition hover:bg-black/40"
        @click="quickDrawerOpen = true"
      >
        <LayoutGrid class="h-4 w-4" />
        Products
      </button>
    </div>

    <ProductsQuickDrawer
      :open="quickDrawerOpen"
      :active-id="store.activeFlavor.id"
      @close="quickDrawerOpen = false"
      @select="(id) => goFlavor(id, 1)"
    />
  </div>
</template>
