<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { isFlavorId } from '@/data/products'
import { usePepsiStore } from '@/stores/usePepsiStore'
import Navbar from '@/components/layout/Navbar.vue'
import MobileDrawer from '@/components/layout/MobileDrawer.vue'
import SideSocialRail from '@/components/layout/SideSocialRail.vue'
import CartDrawer from '@/components/shop/CartDrawer.vue'

const route = useRoute()
const store = usePepsiStore()
const menuOpen = ref(false)

// Sync active theme from route (product detail derives from :id; other routes use meta.theme)
watch(
  () => [route.name, route.params.id, route.meta.theme] as const,
  ([name, id, metaTheme]) => {
    if (name === 'product' && isFlavorId(id)) {
      store.setFlavor(id)
    } else if (metaTheme) {
      store.setTheme(metaTheme)
    }
  },
  { immediate: true },
)

const themeVars = computed<Record<string, string>>(() => ({
  '--theme-bg': store.theme.bg,
  '--theme-bg-2': store.theme.bg2,
  '--theme-primary': store.theme.primary,
  '--theme-accent': store.theme.accent,
  '--theme-surface': store.theme.surface,
  '--theme-ink': store.theme.ink,
}))

watch(
  () => store.theme.bg,
  (color) => {
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
    if (meta) meta.content = color
  },
  { immediate: true },
)

// Subtle toast on add-to-cart
const toastVisible = ref(false)
let toastTimer: number | undefined
watch(
  () => store.lastAdded?.id,
  (id) => {
    if (!id) return
    toastVisible.value = true
    window.clearTimeout(toastTimer)
    toastTimer = window.setTimeout(() => (toastVisible.value = false), 2600)
  },
)
onBeforeUnmount(() => window.clearTimeout(toastTimer))
</script>

<template>
  <div class="theme-root relative min-h-dvh overflow-x-clip text-theme-ink" :style="themeVars">
    <a
      href="#main-content"
      class="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:rounded-full focus:bg-white focus:px-4 focus:py-2 focus:text-xs focus:font-bold focus:text-black"
    >
      Skip to content
    </a>

    <Navbar @open-menu="menuOpen = true" />
    <SideSocialRail />
    <MobileDrawer :open="menuOpen" @close="menuOpen = false" />
    <CartDrawer />

    <main id="main-content" class="relative z-10 min-h-dvh">
      <RouterView v-slot="{ Component, route: r }">
        <Transition name="page" mode="out-in">
          <component :is="Component" :key="r.name === 'product' ? 'product-detail' : r.fullPath" />
        </Transition>
      </RouterView>
    </main>

    <!-- Live add-to-cart feedback toast -->
    <Transition
      enter-active-class="transition duration-300 ease-out-expo"
      enter-from-class="translate-y-4 opacity-0"
      leave-active-class="transition duration-200"
      leave-to-class="translate-y-4 opacity-0"
    >
      <div
        v-if="toastVisible && store.lastAdded && !store.cartOpen"
        role="status"
        aria-live="polite"
        class="fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-full bg-black/85 px-5 py-2.5 text-xs font-semibold text-white shadow-2xl ring-1 ring-white/15 backdrop-blur-md"
      >
        <span class="h-2 w-2 rounded-full bg-theme-accent" />
        <span>Added {{ store.lastAdded.label }}</span>
      </div>
    </Transition>
  </div>
</template>
