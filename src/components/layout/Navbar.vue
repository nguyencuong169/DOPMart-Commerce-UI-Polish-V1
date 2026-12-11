<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { Menu, Share2, ShoppingBag, Check } from 'lucide-vue-next'
import PepsiLogo from '@/assets/brand/PepsiLogo.vue'
import { NAV_LINKS } from '@/router'
import { usePepsiStore } from '@/stores/usePepsiStore'
import { isFlavorId, getFlavor } from '@/data/products'

defineEmits<{ openMenu: [] }>()

const store = usePepsiStore()
const route = useRoute()

const scrolled = ref(false)
function onScroll(): void {
  scrolled.value = window.scrollY > 12
}
onMounted(() => window.addEventListener('scroll', onScroll, { passive: true }))
onBeforeUnmount(() => window.removeEventListener('scroll', onScroll))

/** Mobile bar shows a contextual title, matching the app mockups. */
const mobileTitle = computed(() => {
  if (route.name === 'product') return ''
  if (route.name === 'home') return ''
  return route.meta.title
})

function isActive(to: string): boolean {
  return route.path === to || (to === '/products' && route.name === 'product')
}

const shared = ref(false)
async function share(): Promise<void> {
  const id = route.params.id
  const title = route.name === 'product' && isFlavorId(id) ? getFlavor(id).name : route.meta.title
  const data = { title: `${title} — Pepsi`, url: window.location.href }
  try {
    if (navigator.share) {
      await navigator.share(data)
      return
    }
    await navigator.clipboard.writeText(data.url)
    shared.value = true
    setTimeout(() => (shared.value = false), 1600)
  } catch {
    /* user dismissed the share sheet */
  }
}
</script>

<template>
  <header
    class="pointer-events-none fixed inset-x-0 top-0 z-40 transition-[background-color,backdrop-filter] duration-300"
    :class="
      scrolled
        ? 'bg-theme-bg/85 backdrop-blur-md shadow-[0_8px_30px_-12px_rgba(0,0,0,0.45)]'
        : 'bg-gradient-to-b from-theme-bg/80 via-theme-bg/25 to-transparent'
    "
  >
    <!-- Desktop -->
    <div class="pointer-events-auto mx-auto hidden h-24 max-w-[1440px] items-center justify-between px-10 lg:flex xl:px-14">
      <RouterLink to="/" aria-label="Pepsi home" class="rounded-full">
        <PepsiLogo />
      </RouterLink>

      <nav aria-label="Primary">
        <ul class="flex items-center gap-10 xl:gap-12">
          <li v-for="link in NAV_LINKS" :key="link.to">
            <RouterLink
              :to="link.to"
              class="group relative py-2 font-display text-[11px] font-bold uppercase tracking-nav transition-colors duration-300"
              :class="isActive(link.to) ? 'text-theme-ink' : 'text-theme-ink/65 hover:text-theme-ink'"
              :aria-current="isActive(link.to) ? 'page' : undefined"
            >
              {{ link.label }}
              <span
                class="absolute -bottom-1 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-theme-accent transition-[opacity,transform] duration-300 ease-out-expo"
                :class="isActive(link.to) ? 'scale-100 opacity-100' : 'scale-0 opacity-0 group-hover:scale-100 group-hover:opacity-60'"
              />
            </RouterLink>
          </li>
        </ul>
      </nav>

      <div class="flex items-center gap-3">
        <RouterLink to="/products" class="pill-outline bg-theme-bg/45 px-6 py-2.5 backdrop-blur-md">
          Buy Products
        </RouterLink>
        <button
          type="button"
          class="icon-btn relative border-2 border-theme-ink/25 bg-theme-bg/45 backdrop-blur-md hover:border-theme-ink"
          :aria-label="`Open cart, ${store.cartCount} item${store.cartCount === 1 ? '' : 's'}`"
          @click="store.openCart()"
        >
          <ShoppingBag class="h-4 w-4" :stroke-width="2.2" />
          <Transition
            enter-active-class="transition duration-300 ease-out-expo"
            enter-from-class="scale-0"
            leave-active-class="transition duration-200"
            leave-to-class="scale-0"
          >
            <span
              v-if="store.cartCount > 0"
              :key="store.cartCount"
              class="tabular absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-theme-accent px-1 text-[10px] font-bold text-white ring-2 ring-theme-bg"
            >
              {{ store.cartCount }}
            </span>
          </Transition>
        </button>
      </div>
    </div>

    <!-- Mobile / tablet -->
    <div
      class="pointer-events-auto flex h-16 items-center justify-between px-3 pt-[env(safe-area-inset-top)] lg:hidden"
    >
      <button type="button" class="icon-btn h-11 w-11" aria-label="Open menu" @click="$emit('openMenu')">
        <Menu class="h-6 w-6" :stroke-width="2" />
      </button>

      <Transition name="fade" mode="out-in">
        <p :key="mobileTitle" class="font-display text-base font-extrabold text-theme-ink">{{ mobileTitle }}</p>
      </Transition>

      <div class="flex items-center">
        <button type="button" class="icon-btn h-11 w-11" :aria-label="shared ? 'Link copied' : 'Share this page'" @click="share">
          <Check v-if="shared" class="h-5 w-5" />
          <Share2 v-else class="h-5 w-5" :stroke-width="2" />
        </button>
        <button
          type="button"
          class="icon-btn relative h-11 w-11"
          :aria-label="`Open cart, ${store.cartCount} item${store.cartCount === 1 ? '' : 's'}`"
          @click="store.openCart()"
        >
          <ShoppingBag class="h-5 w-5" :stroke-width="2" />
          <span
            v-if="store.cartCount > 0"
            class="tabular absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-theme-accent px-1 text-[9px] font-bold text-white"
          >
            {{ store.cartCount }}
          </span>
        </button>
      </div>
    </div>
  </header>
</template>
