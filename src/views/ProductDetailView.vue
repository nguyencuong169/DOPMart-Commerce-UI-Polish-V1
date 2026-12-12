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

const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
const selectedPrice = computed(() => currency.format(store.selectedVolume.price))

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

function addToCart(): void {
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
    <!-- ==================== DESKTOP LAYOUT (Reference Image 2, 4, 5) ==================== -->
    <div class="relative hidden min-h-[max(100dvh,680px)] w-full overflow-hidden lg:flex lg:items-center">
      <!-- Left delicate white line-arrow aligned at 5.5% and horizontally centered with the product title -->
      <button
        type="button"
        class="group absolute left-[5.5%] top-[30.8%] z-30 flex h-8 w-8 -translate-y-1/2 items-center text-theme-ink/70 transition hover:text-theme-ink"
        :aria-label="`Previous flavor: ${store.prevFlavor.name}`"
        @click="stepFlavor(-1)"
      >
        <LineArrow dir="left" class="transition-transform duration-200 group-hover:-translate-x-0.5" />
      </button>

      <!-- Right "NEXT NAME →" + 15-tick vertical ruler aligned at 5.5% and H1 title centerline -->
      <div class="absolute right-[5.5%] top-[29.8%] z-30">
        <ProductRuler
          :active-id="store.activeFlavor.id"
          :next="store.nextFlavor"
          @go="(id) => goFlavor(id)"
        />
      </div>

      <!-- Left/Center information column aligned at 14.5% -->
      <div class="relative z-20 w-[56%] pb-8 pl-[14.5%] pr-6 pt-[clamp(4.5rem,9.5dvh,6rem)]">
        <div class="max-w-[460px]">
          <Transition name="fade" mode="out-in">
            <div :key="store.activeFlavor.id">
              <h1 class="font-display text-[clamp(2.2rem,3.35vw,3.05rem)] font-bold leading-[1.06] tracking-[-0.02em] text-theme-ink">
                {{ store.activeFlavor.name }}
              </h1>
              <p class="mt-2.5 max-w-[54ch] text-[10.5px] leading-[1.6] text-theme-ink/65">
                {{ store.activeFlavor.ingredients }}
              </p>
            </div>
          </Transition>

          <div class="mt-5">
            <NutritionBar :flavor="store.activeFlavor" :volume="store.selectedVolume" />
          </div>

          <div class="mt-5">
            <p class="mb-2 text-sm font-semibold" role="status">{{ selectedPrice }} <span class="text-xs font-normal opacity-85">· {{ store.selectedVolume.ml }} ml</span></p>
            <button type="button" class="pill-outline !h-11 w-[168px] !text-xs" @click="addToCart">
              Add to Cart
            </button>
          </div>

          <div class="mt-6">
            <VolumeSelector v-model="volumeModel" />
          </div>
        </div>
      </div>

      <!-- Large crisp product can centered around 64.5% x -->
      <div
        class="pointer-events-none absolute left-[64.5%] top-[53.5%] z-10 -translate-x-1/2 -translate-y-1/2 lg:pointer-events-auto"
      >
        <Transition :name="direction === 1 ? 'slide-next' : 'slide-prev'" mode="out-in">
          <div :key="store.activeFlavor.id" class="w-[clamp(185px,15.8vw,238px)]">
            <CanVisual
              :flavor="store.activeFlavor"
              shadow="cast"
              interactive
              :alt="`${store.activeFlavor.name} aluminum can`"
            />
          </div>
        </Transition>
      </div>

      <!-- Spec badge flush to bottom edge and right-aligned at 5.5% with BUY PRODUCTS -->
      <aside aria-label="Serving specification" class="absolute bottom-0 right-[5.5%] z-20">
        <SpecBadge
          variant="desktop"
          :ml="store.selectedVolume.ml"
          :calories="scaledCalories"
          :servings="store.selectedVolume.servingsLabel"
        />
      </aside>
    </div>

    <!-- ==================== MOBILE ONE-SCREEN LAYOUT (Reference Image 6 / Mobile App) ==================== -->
    <div class="flex min-h-dvh flex-col justify-between pt-14 lg:hidden">
      <!-- Centered compact product title -->
      <div class="px-6 pt-3 text-center">
        <Transition mode="out-in" name="fade">
          <h1 :key="store.activeFlavor.id" class="font-display text-[20px] font-bold tracking-[-0.01em] text-theme-ink sm:text-2xl">
            {{ store.activeFlavor.name }}
          </h1>
        </Transition>
      </div>

      <!-- Can stage + symmetrically aligned left/right chevrons + compact stacked right spec boxes -->
      <div class="relative flex w-full items-center justify-center py-2">
        <button
          type="button"
          class="icon-btn absolute left-3 top-1/2 z-20 h-11 w-11 -translate-y-1/2 text-theme-ink/65 hover:text-theme-ink"
          :aria-label="`Previous flavor: ${store.prevFlavor.name}`"
          @click="stepFlavor(-1)"
        >
          <ChevronLeft class="h-4 w-4" :stroke-width="1.6" />
        </button>

        <Transition :name="direction === 1 ? 'slide-next' : 'slide-prev'" mode="out-in">
          <div :key="store.activeFlavor.id" class="w-[49%] max-w-[184px] sm:w-48">
            <CanVisual :flavor="store.activeFlavor" shadow="cast" :alt="store.activeFlavor.name" />
          </div>
        </Transition>

        <button
          type="button"
          class="icon-btn absolute right-3 top-1/2 z-20 h-11 w-11 -translate-y-1/2 text-theme-ink/65 hover:text-theme-ink"
          :aria-label="`Next flavor: ${store.nextFlavor.name}`"
          @click="stepFlavor(1)"
        >
          <ChevronRight class="h-4 w-4" :stroke-width="1.6" />
        </button>

        <!-- Stacked flush-right spec boxes (330 ml / Serving Size + 150 cl / Per Serving) -->
        <div class="absolute bottom-1 right-0 z-20 w-[92px] sm:w-28">
          <SpecBadge
            variant="mobile"
            :ml="store.selectedVolume.ml"
            :calories="scaledCalories"
            :servings="store.selectedVolume.servingsLabel"
          />
        </div>
      </div>

      <!-- Compact BUY NOW + Miniature Volume Row + Bottom Translucent PRODUCTS Bar -->
      <div class="flex flex-col items-center">
        <div class="flex w-full max-w-sm flex-col items-center px-6">
          <p class="mb-2 text-sm font-semibold" role="status">{{ selectedPrice }} <span class="text-xs font-normal opacity-85">· {{ store.selectedVolume.ml }} ml</span></p>
            <button type="button" class="pill-outline !h-11 w-[174px] !text-xs" @click="addToCart">
            Add to Cart
          </button>

          <div class="mt-4 flex w-full justify-center">
            <VolumeSelector v-model="volumeModel" />
          </div>
        </div>

        <button
          type="button"
          class="mt-3 flex min-h-11 w-full items-center justify-center gap-2 bg-white/[0.08] px-6 pb-[max(0.85rem,env(safe-area-inset-bottom))] pt-3.5 font-display text-[9.5px] font-semibold uppercase tracking-[0.16em] text-theme-ink/85 transition hover:bg-white/[0.14]"
          @click="quickDrawerOpen = true"
        >
          <LayoutGrid class="h-3.5 w-3.5 opacity-80" :stroke-width="1.75" />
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
