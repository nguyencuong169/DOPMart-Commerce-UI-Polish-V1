import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import { isFlavorId, getFlavor, type ThemeKey } from '@/data/products'

declare module 'vue-router' {
  interface RouteMeta {
    title: string
    /** Palette for non-product routes; product routes derive it from the flavor. */
    theme?: ThemeKey
    /** Position in the left-rail progress indicator. */
    railIndex: number
  }
}

export const NAV_LINKS = [
  { label: 'Products', to: '/products' },
  { label: "What's New", to: '/shop' },
  { label: 'Newsletter', to: '/newsletter' },
  { label: 'Contact Us', to: '/contact' },
] as const

const routes: RouteRecordRaw[] = [
  {
    path: '/',
    name: 'home',
    component: () => import('@/views/HomeView.vue'),
    meta: { title: 'Get More With Pepsi', theme: 'classic', railIndex: 0 },
  },
  {
    path: '/products',
    name: 'products',
    component: () => import('@/views/ProductsView.vue'),
    meta: { title: 'Products', theme: 'classic', railIndex: 1 },
  },
  {
    path: '/products/:id',
    name: 'product',
    component: () => import('@/views/ProductDetailView.vue'),
    meta: { title: 'Product', railIndex: 2 },
    beforeEnter: (to) => (isFlavorId(to.params.id) ? true : { name: 'products' }),
  },
  {
    path: '/shop',
    name: 'shop',
    component: () => import('@/views/ShopView.vue'),
    meta: { title: 'Pepsi Shop', theme: 'shop', railIndex: 3 },
  },
  {
    path: '/newsletter',
    name: 'newsletter',
    component: () => import('@/views/NewsletterView.vue'),
    meta: { title: 'Newsletter', theme: 'classic', railIndex: 4 },
  },
  {
    path: '/contact',
    name: 'contact',
    component: () => import('@/views/ContactView.vue'),
    meta: { title: 'Contact Us', theme: 'classic', railIndex: 5 },
  },
  { path: '/:pathMatch(.*)*', redirect: '/' },
]

export const RAIL_STEPS = 6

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

router.afterEach((to) => {
  const id = to.params.id
  const title = to.name === 'product' && isFlavorId(id) ? getFlavor(id).name : to.meta.title
  document.title = `${title} — Pepsi`
})
