import { createRouter, createWebHistory, type RouteLocationNormalized, type RouteRecordRaw } from 'vue-router'
import { getFlavor, getThemePalette, isFlavorId, type ThemeKey } from '@/data/products'
import { coverCurtain, liftCurtain } from '@/composables/useCurtain'
import HomeView from '@/views/HomeView.vue'
import ProductsView from '@/views/ProductsView.vue'
import ProductDetailView from '@/views/ProductDetailView.vue'
import WhatsNewView from '@/views/WhatsNewView.vue'
import ShopView from '@/views/ShopView.vue'
import StoryView from '@/views/StoryView.vue'
import NewsletterView from '@/views/NewsletterView.vue'
import ContactView from '@/views/ContactView.vue'
import LegalView from '@/views/LegalView.vue'

declare module 'vue-router' {
  interface RouteMeta {
    title: string
    /** Palette for non-product routes; product routes derive it from the flavor. */
    theme?: ThemeKey
  }
}

export const NAV_LINKS = [
  { label: 'Products', to: '/products', match: ['products', 'product'] },
  { label: "What's New", to: '/whats-new', match: ['whats-new', 'shop', 'story'] },
  { label: 'Newsletter', to: '/newsletter', match: ['newsletter'] },
  { label: 'Contact Us', to: '/contact', match: ['contact'] },
] as const

const LEGAL_SECTIONS = ['terms', 'privacy', 'community'] as const

const routes: RouteRecordRaw[] = [
  {
    path: '/',
    name: 'home',
    component: HomeView,
    meta: { title: 'Get More With Pepsi', theme: 'classic' },
  },
  {
    path: '/products',
    name: 'products',
    component: ProductsView,
    meta: { title: 'Products', theme: 'classic' },
  },
  {
    path: '/products/:id',
    name: 'product',
    component: ProductDetailView,
    meta: { title: 'Product' },
    beforeEnter: (to) => (isFlavorId(to.params.id) ? true : { name: 'products' }),
  },
  {
    path: '/whats-new',
    name: 'whats-new',
    component: WhatsNewView,
    meta: { title: "What's New", theme: 'classic' },
  },
  {
    path: '/shop',
    name: 'shop',
    component: ShopView,
    meta: { title: 'Pepsi Shop', theme: 'shop' },
  },
  {
    path: '/story',
    name: 'story',
    component: StoryView,
    meta: { title: 'Pepsi History', theme: 'classic' },
  },
  {
    path: '/newsletter',
    name: 'newsletter',
    component: NewsletterView,
    meta: { title: 'Newsletter', theme: 'classic' },
  },
  {
    path: '/contact',
    name: 'contact',
    component: ContactView,
    meta: { title: 'Contact Us', theme: 'classic' },
  },
  {
    path: '/legal/:section',
    name: 'legal',
    component: LegalView,
    meta: { title: 'Legal', theme: 'classic' },
    beforeEnter: (to) =>
      (LEGAL_SECTIONS as readonly string[]).includes(String(to.params.section)) ? true : { name: 'home' },
  },
  { path: '/:pathMatch(.*)*', redirect: '/' },
]

export const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior(to, from, saved) {
    if (saved) return saved
    // Flavor-to-flavor switches keep the viewport where it is.
    if (to.name === 'product' && from.name === 'product') return false
    return { top: 0 }
  },
})

function themeFor(to: RouteLocationNormalized): { bg: string; bg2: string } {
  const key: ThemeKey = to.name === 'product' && isFlavorId(to.params.id) ? to.params.id : (to.meta.theme ?? 'classic')
  const palette = getThemePalette(key)
  return { bg: palette.bg, bg2: palette.bg2 }
}

/* Route curtain: skip for first load, same-route, and flavor-to-flavor moves
   (those have their own directional slide + background morph). */
router.beforeEach(async (to, from) => {
  if (!from.name || to.fullPath === from.fullPath) return true
  if (to.name === 'product' && from.name === 'product') return true
  const { bg, bg2 } = themeFor(to)
  await coverCurtain(bg, bg2)
  return true
})

router.afterEach((to, from, failure) => {
  if (!failure) {
    const id = to.params.id
    const title = to.name === 'product' && isFlavorId(id) ? getFlavor(id).name : to.meta.title
    document.title = `${title} — Pepsi`
  }
  // The very first navigation is lifted by App.vue after the intro loader.
  if (from.name || failure) liftCurtain(failure ? 0 : 140)
})

router.onError(() => liftCurtain(0))
