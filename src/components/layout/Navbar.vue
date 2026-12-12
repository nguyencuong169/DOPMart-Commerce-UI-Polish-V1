<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { Info, Menu, Share2, ShoppingBag } from 'lucide-vue-next'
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
    class="fixed inset-x-0 top-0 z-40 transition-[background-color,backdrop-filter] duration-500"
    :class="scrolled ? 'bg-theme-bg/70 backdrop-blur-md' : 'bg-transparent'"
  >
    <!-- Desktop -->
    <div class="mx-auto hidden h-[clamp(4.25rem,9dvh,5.5rem)] w-full max-w-[1920px] items-center justify-between px-[clamp(1.5rem,4vw,4.5rem)] lg:flex">
      <RouterLink to="/" class="rounded-full" aria-label="Pepsi — home">
        <PepsiLogo />
      </RouterLink>

      <nav aria-label="Primary" class="absolute left-1/2 -translate-x-1/2">
        <ul class="flex items-center gap-[clamp(1.5rem,3.2vw,3.5rem)]">
          <li v-for="l in NAV_LINKS" :key="l.to">
            <RouterLink
              :to="l.to"
              class="relative inline-flex items-center font-display text-[11px] font-semibold uppercase tracking-[0.16em] transition-colors duration-300 hover:text-theme-ink"
              :class="isActive(l.match) ? 'text-theme-ink' : 'text-theme-ink/55'"
              :aria-current="isActive(l.match) ? 'page' : undefined"
            >
              <span
                class="absolute -left-[0.8rem] top-1/2 h-8 w-8 -translate-y-1/2 rounded-full bg-theme-surface transition-[opacity,transform] duration-500 ease-out-expo"
                :class="isActive(l.match) ? 'scale-100 opacity-90' : 'scale-50 opacity-0'"
                aria-hidden="true"
              />
              <span class="relative">{{ l.label }}</span>
            </RouterLink>
          </li>
        </ul>
      </nav>

      <button type="button" class="pill-outline pill-sm gap-2.5" @click="store.openCart()">
        Buy Products
        <span
          v-if="store.cartCount > 0"
          class="tabular grid h-[18px] min-w-[18px] place-items-center rounded-full bg-theme-accent px-1 text-[10px] font-bold leading-none text-white"
        >
          {{ store.cartCount }}
        </span>
      </button>
    </div>

    <!-- Mobile -->
    <div class="flex h-14 items-center justify-between px-3 pt-[env(safe-area-inset-top)] lg:hidden">
      <button type="button" class="icon-btn" aria-label="Open menu" @click="emit('open-menu')">
        <Menu class="h-6 w-6" :stroke-width="1.75" />
      </button>

      <div class="flex items-center">
        <button
          v-if="store.cartCount > 0"
          type="button"
          class="icon-btn relative"
          :aria-label="`Open cart, ${store.cartCount} items`"
          @click="store.openCart()"
        >
          <ShoppingBag class="h-5 w-5" :stroke-width="1.75" />
          <span class="tabular absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-theme-accent px-1 text-[9px] font-bold text-white">
            {{ store.cartCount }}
          </span>
        </button>
        <button
          v-if="isProduct"
          type="button"
          class="icon-btn"
          aria-label="Ingredients and nutrition"
          @click="store.infoOpen = true"
        >
          <Info class="h-6 w-6" :stroke-width="1.5" />
        </button>
        <button v-else type="button" class="icon-btn" aria-label="Share" @click="share">
          <Share2 class="h-5 w-5" :stroke-width="1.75" />
        </button>
      </div>
    </div>
  </header>
</template>
