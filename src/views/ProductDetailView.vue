<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ChevronLeft, ChevronRight, LayoutGrid } from 'lucide-vue-next'
import { FLAVORS, scaleNutrition, type FlavorId } from '@/data/products'
import { usePepsiStore } from '@/stores/usePepsiStore'
import CanVisual from '@/components/product/CanVisual.vue'
import LineArrow from '@/components/product/LineArrow.vue'
import ProductRuler from '@/components/product/ProductRuler.vue'
import SpecBadge from '@/components/product/SpecBadge.vue'
import NutritionBar from '@/components/product/NutritionBar.vue'
import NutritionSheet from '@/components/product/NutritionSheet.vue'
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

function goFlavor(id: FlavorId, explicitDir?: 1 | -1): void {
  if (id === store.activeFlavor.id) return
  if (explicitDir) {
    direction.value = explicitDir
  } else {
    const cur = FLAVORS.findIndex((f) => f.id === store.activeFlavor.id)
    const nxt = FLAVORS.findIndex((f) => f.id === id)
    direction.value = nxt >= cur ? 1 : -1
  }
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
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  store.infoOpen = false
})
</script>

<template>
  <div class="relative">
    <!-- ==================== DESKTOP LAYOUT (Images 4, 5, 6) ==================== -->
    <div class="relative hidden min-h-[max(100dvh,720px)] w-full overflow-hidden lg:flex lg:items-center">
      <!-- Left white line-arrow quick switch (prev flavor) -->
      <button
        type="button"
        class="group absolute left-[clamp(1.25rem,4vw,4.5rem)] top-[clamp(9.5rem,22.5dvh,13.5rem)] z-30 flex items-center py-2 text-theme-ink/80 transition hover:text-theme-ink"
        :aria-label="`Previous flavor: ${store.prevFlavor.name}`"
        @click="stepFlavor(-1)"
      >
        <LineArrow dir="left" class="transition-transform duration-300 group-hover:-translate-x-1" />
      </button>

      <!-- Right white line-arrow ("NEXT NAME ──→") + 8-tick vertical ruler -->
      <div class="absolute right-[clamp(1.25rem,3.5vw,3.75rem)] top-[clamp(9.75rem,23dvh,13.75rem)] z-30">
        <ProductRuler
          :active-id="store.activeFlavor.id"
          :next="store.nextFlavor"
          @go="(id) => goFlavor(id)"
        />
      </div>

      <!-- Left/Center information column (~43% viewport width starting at 11.4% x) -->
      <div class="relative z-20 w-[55%] pb-10 pl-[11.4%] pr-6 pt-[clamp(5.25rem,11dvh,7rem)]">
        <div class="max-w-[620px]">
          <Transition
            mode="out-in"
            enter-active-class="transition duration-400 ease-out-expo"
            :enter-from-class="direction === 1 ? 'translate-y-3 opacity-0' : '-translate-y-3 opacity-0'"
            leave-active-class="transition duration-200 ease-in"
            :leave-to-class="direction === 1 ? '-translate-y-2 opacity-0' : 'translate-y-2 opacity-0'"
          >
            <div :key="store.activeFlavor.id">
              <h1
                class="rise font-display text-[clamp(2.45rem,4.2vw,3.9rem)] font-semibold leading-[1.05] tracking-[-0.02em] text-theme-ink"
                style="--i: 0"
              >
                {{ store.activeFlavor.name }}
              </h1>
              <p
                class="rise mt-[clamp(0.75rem,1.8dvh,1.15rem)] max-w-[56ch] text-xs leading-relaxed text-theme-ink/75 xl:text-[12.5px]"
                style="--i: 1"
              >
                {{ store.activeFlavor.ingredients }}
              </p>
            </div>
          </Transition>

          <div class="rise mt-[clamp(1.25rem,3.2dvh,2.15rem)]" style="--i: 2">
            <NutritionBar :flavor="store.activeFlavor" :volume="store.selectedVolume" />
          </div>

          <div class="rise mt-[clamp(1.2rem,2.8dvh,1.9rem)]" style="--i: 3">
            <button type="button" class="pill-outline min-w-[178px] px-10 py-2.5" @click="buyNow">
              Buy Now
            </button>
          </div>

          <div class="rise mt-[clamp(1.25rem,3dvh,2.1rem)]" style="--i: 4">
            <VolumeSelector v-model="volumeModel" />
          </div>
        </div>
      </div>

      <!-- Large product can centered around ~72% x with directional left cast shadow -->
      <div
        class="pointer-events-none absolute left-[72%] top-[53%] z-10 -translate-x-1/2 -translate-y-1/2 lg:pointer-events-auto"
      >
        <Transition
          mode="out-in"
          enter-active-class="transition duration-500 ease-out-expo"
          :enter-from-class="direction === 1 ? 'translate-x-12 scale-95 opacity-0' : '-translate-x-12 scale-95 opacity-0'"
          leave-active-class="transition duration-250 ease-in"
          :leave-to-class="direction === 1 ? '-translate-x-10 scale-95 opacity-0' : 'translate-x-10 scale-95 opacity-0'"
        >
          <div :key="store.activeFlavor.id" class="w-[clamp(205px,19vw,285px)]">
            <CanVisual
              :flavor="store.activeFlavor"
              shadow="cast"
              interactive
              :alt="`${store.activeFlavor.name} aluminum can`"
            />
          </div>
        </Transition>
      </div>

      <!-- Spec badge flush to the bottom-right corner of the viewport -->
      <aside aria-label="Serving specification" class="absolute bottom-0 right-0 z-20">
        <SpecBadge
          variant="desktop"
          :ml="store.selectedVolume.ml"
          :calories="scaledCalories"
          :servings="store.selectedVolume.servingsLabel"
        />
      </aside>
    </div>

    <!-- ==================== MOBILE ONE-SCREEN LAYOUT (Image 9) ==================== -->
    <div class="flex min-h-dvh flex-col justify-between pt-14 lg:hidden">
      <!-- Title -->
      <div class="px-5 pt-1 text-center">
        <Transition mode="out-in" name="fade">
          <h1 :key="store.activeFlavor.id" class="font-display text-[1.65rem] font-semibold tracking-tight text-theme-ink sm:text-3xl">
            {{ store.activeFlavor.name }}
          </h1>
        </Transition>
      </div>

      <!-- Can stage + thin left/right quick-switch arrows + two stacked flush-right spec boxes -->
      <div class="relative my-auto flex w-full items-center justify-center py-3">
        <button
          type="button"
          class="icon-btn absolute left-2 z-20 h-11 w-11 text-theme-ink/75 hover:text-theme-ink"
          :aria-label="`Previous flavor: ${store.prevFlavor.name}`"
          @click="stepFlavor(-1)"
        >
          <ChevronLeft class="h-6 w-6" :stroke-width="1.5" />
        </button>

        <Transition
          mode="out-in"
          enter-active-class="transition duration-400 ease-out-expo"
          :enter-from-class="direction === 1 ? 'translate-x-8 opacity-0' : '-translate-x-8 opacity-0'"
          leave-active-class="transition duration-200 ease-in"
          :leave-to-class="direction === 1 ? '-translate-x-8 opacity-0' : 'translate-x-8 opacity-0'"
        >
          <div :key="store.activeFlavor.id" class="w-[46%] max-w-[195px] sm:w-48">
            <CanVisual :flavor="store.activeFlavor" shadow="cast" :alt="store.activeFlavor.name" />
          </div>
        </Transition>

        <button
          type="button"
          class="icon-btn absolute right-2 top-[34%] z-20 h-11 w-11 -translate-y-1/2 text-theme-ink/75 hover:text-theme-ink"
          :aria-label="`Next flavor: ${store.nextFlavor.name}`"
          @click="stepFlavor(1)"
        >
          <ChevronRight class="h-6 w-6" :stroke-width="1.5" />
        </button>

        <!-- Two stacked flush-right spec boxes (330 ml / Serving Size + 150 cl / Per Serving) -->
        <div class="absolute bottom-2 right-0 z-20 w-[112px] sm:w-32">
          <SpecBadge
            variant="mobile"
            :ml="store.selectedVolume.ml"
            :calories="scaledCalories"
            :servings="store.selectedVolume.servingsLabel"
          />
        </div>
      </div>

      <!-- CTA + Bottle/Can Volume Row + Bottom PRODUCTS Drawer Bar -->
      <div class="flex flex-col items-center">
        <div class="w-full max-w-md px-6">
          <div class="flex justify-center">
            <button type="button" class="pill-outline w-[64%] max-w-[240px] py-3" @click="buyNow">
              Buy Now
            </button>
          </div>

          <div class="mt-4">
            <VolumeSelector v-model="volumeModel" />
          </div>
        </div>

        <button
          type="button"
          class="mt-4 flex w-full items-center justify-center gap-2.5 bg-black/20 px-6 pb-[max(0.95rem,env(safe-area-inset-bottom))] pt-3.5 font-display text-[11px] font-semibold uppercase tracking-[0.18em] text-theme-ink transition hover:bg-black/35"
          @click="quickDrawerOpen = true"
        >
          <LayoutGrid class="h-4 w-4" :stroke-width="1.75" />
          Products
        </button>
      </div>
    </div>

    <!-- Mobile drawers: Products quick-grid & "i" Nutrition/Ingredients bottom sheet -->
    <ProductsQuickDrawer
      :open="quickDrawerOpen"
      :active-id="store.activeFlavor.id"
      @close="quickDrawerOpen = false"
      @select="(id) => goFlavor(id)"
    />
    <NutritionSheet
      :open="store.infoOpen"
      :flavor="store.activeFlavor"
      :volume="store.selectedVolume"
      @close="store.infoOpen = false"
    />
  </div>
</template>
