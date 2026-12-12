<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { Share2, ShoppingBag } from 'lucide-vue-next'
import PepsiLogo from '@/assets/brand/PepsiLogo.vue'
import { NAV_LINKS } from '@/router'
import { usePepsiStore } from '@/stores/usePepsiStore'

const emit = defineEmits<{ 'open-menu': [] }>()

const route = useRoute()
const store = usePepsiStore()

const scrolled = ref(false)
function onScroll(): void {
  scrolled.value = window.scrollY > 24
}
onMounted(() => {
  onScroll()
  window.addEventListener('scroll', onScroll, { passive: true })
})
onBeforeUnmount(() => window.removeEventListener('scroll', onScroll))

const isProduct = computed(() => route.name === 'product')
const isShop = computed(() => route.name === 'shop')
const isActive = (match: readonly string[]): boolean => match.includes(String(route.name))

async function share(): Promise<void> {
  const data = { title: 'Pepsi — Get More With Pepsi', url: window.location.href }
  try {
    if (navigator.share) await navigator.share(data)
    else await navigator.clipboard.writeText(data.url)
  } catch {
    /* user dismissed the share sheet */
  }
}
</script>

<template>
  <header
    class="fixed inset-x-0 top-0 z-40 transition-[background-color,backdrop-filter] duration-300"
    :class="scrolled && !isShop ? 'bg-theme-bg/75 backdrop-blur-md' : 'bg-transparent'"
  >
    <!-- Desktop: aligned to 5.5% left/right axis matching all reference mockups -->
    <div
      class="mx-auto hidden h-[clamp(4rem,8.4dvh,4.75rem)] w-full max-w-[1920px] items-center justify-between px-[5.5%] lg:flex"
    >
      <RouterLink to="/" class="rounded-full" aria-label="Pepsi — home">
        <PepsiLogo />
      </RouterLink>

      <nav aria-label="Primary" class="absolute left-1/2 -translate-x-1/2">
        <ul class="flex items-center gap-[clamp(1.75rem,3vw,3.25rem)]">
          <li v-for="l in NAV_LINKS" :key="l.to">
            <RouterLink
              :to="l.to"
              class="relative inline-flex items-center font-display text-[9.5px] font-semibold uppercase tracking-[0.15em] transition-colors duration-200 hover:text-theme-ink"
              :class="isActive(l.match) ? 'text-theme-ink' : 'text-theme-ink/55'"
              :aria-current="isActive(l.match) ? 'page' : undefined"
            >
              <span
                class="absolute -left-[0.65rem] top-1/2 h-7 w-7 -translate-y-1/2 rounded-full bg-theme-surface transition-[opacity,transform,background-color] duration-300 ease-out"
                :class="isActive(l.match) ? 'scale-100 opacity-95' : 'scale-50 opacity-0'"
                aria-hidden="true"
              />
              <span class="relative">{{ l.label }}</span>
            </RouterLink>
          </li>
        </ul>
      </nav>

      <RouterLink v-if="!store.cartCount" to="/products" class="pill-outline pill-sm min-w-[134px]">Buy Products</RouterLink>
      <button v-else type="button" class="pill-outline pill-sm min-w-[134px]" @click="store.openCart()" :aria-label="`Open cart, ${store.cartCount} items`">
        <ShoppingBag :size="16" aria-hidden="true" /> Cart
        <span
          v-if="store.cartCount > 0"
          class="tabular ml-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-theme-accent px-1 text-[9px] font-bold leading-none text-white"
        >
          {{ store.cartCount }}
        </span>
      </button>
    </div>

    <!-- Mobile: asymmetric 3-bar hamburger left + contextual info/share right -->
    <div class="flex h-12 items-center justify-between px-4 pt-[env(safe-area-inset-top)] lg:hidden">
      <button
        type="button"
        class="icon-btn -ml-1.5 h-11 w-11"
        :class="isShop ? 'text-[#18202C]' : 'text-theme-ink'"
        aria-label="Open menu"
        @click="emit('open-menu')"
      >
        <!-- Asymmetric 3-line menu icon (shorter 3rd bar) matching reference mobile UI -->
        <svg viewBox="0 0 20 14" class="h-3.5 w-[18px]" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true">
          <path d="M1 1.5 H19" />
          <path d="M1 7 H19" />
          <path d="M1 12.5 H12.5" />
        </svg>
      </button>

      <div class="flex items-center gap-0.5">
        <button
          v-if="store.cartCount > 0"
          type="button"
          class="icon-btn relative h-11 w-11"
          :class="isShop ? 'text-[#18202C]' : 'text-theme-ink'"
          :aria-label="`Open cart, ${store.cartCount} items`"
          @click="store.openCart()"
        >
          <ShoppingBag class="h-4 w-4" :stroke-width="1.75" />
          <span class="tabular absolute right-1 top-1 grid h-3.5 min-w-3.5 place-items-center rounded-full bg-theme-accent px-1 text-[8.5px] font-bold text-white">
            {{ store.cartCount }}
          </span>
        </button>

        <!-- Product Detail mobile: compact filled translucent-white circle 'i' button -->
        <button
          v-if="isProduct"
          type="button"
          class="icon-btn -mr-1.5 h-11 w-11"
          aria-label="Ingredients and nutrition"
          @click="store.infoOpen = true"
        >
          <span class="grid h-[18px] w-[18px] place-items-center rounded-full bg-white/80 font-sans text-[11px] font-bold leading-none text-theme-bg">
            i
          </span>
        </button>
        <button
          v-else-if="!isShop"
          type="button"
          class="icon-btn -mr-1.5 h-11 w-11 text-theme-ink/90"
          aria-label="Share"
          @click="share"
        >
          <Share2 class="h-4 w-4" :stroke-width="1.75" />
        </button>
      </div>
    </div>
  </header>
</template>
