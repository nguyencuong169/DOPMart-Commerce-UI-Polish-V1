<script setup lang="ts">
import AppIcon from './components/AppIcon.vue'
import IconButton from './components/common/IconButton.vue'
import { promotionSections, usesStorefrontFooter, type StorefrontView } from './storefront/routes'
import NotificationInbox from './components/NotificationInbox.vue'
import type { createLiveCommerce } from './services/liveCommerce'
import IconSprite from './components/IconSprite.vue'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import StorefrontFooter from './components/StorefrontFooter.vue'

// The bar gains a veil only once content has scrolled under it.
const markScrolled = () => document.getElementById('viewport')?.classList.toggle('is-scrolled', scrollY > 4)
// Chip rows that scroll sideways fade at the edge that still has more chips.
const strips = '.search-filters, .shop-filters'
const fade = (el: Element) => {
  if (!(el instanceof HTMLElement)) return
  el.classList.toggle('more-before', el.scrollLeft > 2)
  el.classList.toggle('more-after', el.scrollWidth - el.clientWidth - el.scrollLeft > 2)
}
let fadeQueued = false
const fadeAll = () => {
  if (fadeQueued) return
  fadeQueued = true
  requestAnimationFrame(() => requestAnimationFrame(() => {
    fadeQueued = false
    document.querySelectorAll(strips).forEach(fade)
  }))
}
const onStripScroll = (event: Event) => { if (event.target instanceof Element && event.target.matches(strips)) fade(event.target) }
const stripObserver = new MutationObserver(fadeAll)
onMounted(() => {
  addEventListener('scroll', markScrolled, { passive: true }); markScrolled()
  document.addEventListener('scroll', onStripScroll, { capture: true, passive: true })
  addEventListener('resize', fadeAll)
  stripObserver.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['open', 'hidden', 'data-view'] })
  fadeAll()
})
onBeforeUnmount(() => {
  removeEventListener('scroll', markScrolled)
  document.removeEventListener('scroll', onStripScroll, { capture: true })
  removeEventListener('resize', fadeAll)
  stripObserver.disconnect()
})

const skipToStage = () => {
  const stage = document.getElementById('stage')
  if (!stage) return
  stage.focus({ preventScroll: true })
  stage.scrollIntoView({ block: 'start' })
}

export interface Chrome {
  view: StorefrontView
  department: number
  panel: string
  count: number
  group: boolean
  locked: boolean
  member: string
  groupShortcut: { code: string; label: string } | null
  groupMode: { code: string; ready: boolean; blocked?: boolean } | null
}

const props = defineProps<{ chrome: Chrome; commerce: ReturnType<typeof createLiveCommerce> | null }>()

// Four sections only. Rao vặt, Gian hàng and Chia sẻ live in the menu.
const navigation: {action: string; name: string; label: string; caption?: string; section?: number; views: string[]}[] = [
  { action: 'browse', name: 'grid', label: 'Sản phẩm', section: 0, views: [] },
  { action: 'shop-section', name: 'discount', label: 'Khuyến mãi', section: 2, views: [] },
  { action: 'shop-section', name: 'bundle', label: 'Combo', section: 4, views: [] },
  { action: 'group', name: 'people', label: 'Đặt hàng nhóm', caption: 'Đặt nhóm', views: ['group'] },
]
const isCurrent = (item: typeof navigation[number]) =>
  props.chrome.panel ? item.action === props.chrome.panel : item.section === props.chrome.department || item.views.includes(props.chrome.view)
const currentTab = computed(() => navigation.findIndex(isCurrent))
// Phone tab bar: top-level screens only; detail screens own the bottom edge.
const footerNavigate=(path:string)=>{if(location.hash!=='#'+path)location.hash=path}
const tabbarViews = ['home', 'shelf', 'shop', 'group', 'partners']
const promotionsOpen = ref(false)
const promotionSlug = ref('')
const promotionTrigger = () => document.querySelector<HTMLButtonElement>('.app-tabbar [aria-controls="tab-promotions"]')
function closePromotions(restoreFocus = false) {
  if (!promotionsOpen.value) return
  promotionsOpen.value = false
  if (restoreFocus) promotionTrigger()?.focus({ preventScroll: true })
}
function togglePromotions() {
  if (promotionsOpen.value) return closePromotions()
  promotionSlug.value = location.hash.slice(1).split('?')[0]
  promotionsOpen.value = true
}
function dismissPromotionsOutside(event: Event) {
  if (promotionsOpen.value && event.target instanceof Element && !event.target.closest('#tab-promotions,[aria-controls="tab-promotions"]')) {
    closePromotions()
  }
}
function escapePromotions(event: KeyboardEvent) {
  if (event.key === 'Escape' && promotionsOpen.value && !event.defaultPrevented) {
    event.preventDefault()
    closePromotions(true)
  }
}
function syncPromoVisibility() {
  if (!promotionTrigger()?.getClientRects().length) closePromotions()
}
const closeOnHistory = () => closePromotions()
watch(() => [props.chrome.view, props.chrome.department, props.chrome.panel], () => closePromotions())
onMounted(() => {
  document.addEventListener('pointerdown', dismissPromotionsOutside, true)
  document.addEventListener('focusin', dismissPromotionsOutside)
  document.addEventListener('keydown', escapePromotions)
  window.addEventListener('popstate', closeOnHistory)
  window.addEventListener('hashchange', closeOnHistory)
  window.addEventListener('resize', syncPromoVisibility, { passive: true })
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', dismissPromotionsOutside, true)
  document.removeEventListener('focusin', dismissPromotionsOutside)
  document.removeEventListener('keydown', escapePromotions)
  window.removeEventListener('popstate', closeOnHistory)
  window.removeEventListener('hashchange', closeOnHistory)
  window.removeEventListener('resize', syncPromoVisibility)
})
</script>

<template>
  <IconSprite />
  <div id="viewport" data-view="home">
    <a class="skip-link" href="#stage" @click.prevent="skipToStage">Bỏ qua nội dung chính</a>
    <header id="topbar">
      <div class="bar-start">
        <IconButton class="mobile-menu" action="menu" icon="menu-icon" label="Mở menu" dialog />
        <button data-act="home" class="brand" aria-label="DOP Mart – Trang chủ">
          <svg aria-hidden="true" viewBox="0 0 246 56"><use href="#logo" /></svg>
        </button>
        <button v-if="chrome.groupShortcut && ['home','shelf','shop','detail','combo'].includes(chrome.view)"
          type="button" data-act="browse-group" class="browse-group-link" data-testid="browse-group-shortcut"
          :aria-label="'Giỏ nhóm · ' + chrome.groupShortcut.label" :title="'Giỏ nhóm · ' + chrome.groupShortcut.label">
          <AppIcon name="people" />
          <span>Giỏ nhóm · {{ chrome.groupShortcut.label }}</span>
        </button>
        <button class="home-person" data-act="group" :hidden="!chrome.group"
          :aria-label="chrome.group ? (chrome.locked ? 'Đã khóa giỏ nhóm' : 'Đang chọn cho ' + chrome.member) + '. Quản lý nhóm' : 'Đặt hàng nhóm'"
          :title="chrome.group ? (chrome.locked ? 'Đã khóa giỏ nhóm' : 'Đang chọn cho ' + chrome.member) : undefined">
          <AppIcon :name="chrome.locked ? 'lock' : 'people'" />
          <span>{{ chrome.locked ? 'Đã khóa' : 'Cho ' + chrome.member }}</span>
        </button>
      </div>
      <nav id="nav" aria-label="Điều hướng chính">
        <button v-for="item in navigation" :key="item.name" class="icon-btn" :data-id="item.section"
          :data-act="item.action" :aria-label="item.label" :aria-current="isCurrent(item) ? 'page' : undefined">
          <span class="nav-label">{{ item.caption ?? item.label }}</span>
        </button>
      </nav>
      <div class="bar-end">
        <IconButton action="find" icon="search" label="Tìm món" dialog />
        <NotificationInbox v-if="commerce" :commerce="commerce" :surface="chrome.view + ':' + chrome.panel"
          :blocked="Boolean(chrome.panel)" />
        <button class="icon-btn cart-trigger" data-act="cart" aria-haspopup="dialog"
          :aria-label="(chrome.group ? 'Giỏ nhóm' : 'Giỏ hàng') + (chrome.count ? ', ' + chrome.count + ' món' : '')">
          <AppIcon name="cart" />
          <span class="cart-count" aria-hidden="true" :hidden="!chrome.count">{{ chrome.count > 99 ? '99+' : chrome.count }}</span>
        </button>
        <IconButton class="desktop-account" action="menu" icon="person" label="Tài khoản và tiện ích" dialog />
      </div>
    </header>
    <nav class="app-tabbar" aria-label="Mục chính" :inert="!tabbarViews.includes(chrome.view) || undefined"
      :data-active="currentTab >= 0" :style="{ '--tab-index': Math.max(0, currentTab) }">
      <span class="tab-indicator" aria-hidden="true"></span>
      <template v-for="item in navigation" :key="'tab-' + item.name">
        <button type="button" :data-id="item.section" :data-act="item.section === 2 ? undefined : item.action"
          :aria-label="item.label" :aria-current="isCurrent(item) ? 'page' : undefined"
          :aria-expanded="item.section === 2 ? promotionsOpen : undefined"
          :aria-controls="item.section === 2 ? 'tab-promotions' : undefined"
          @click="item.section === 2 && togglePromotions()">
          <span class="tab-icon" aria-hidden="true"><AppIcon :name="item.name" /></span>
          <span class="tab-label">{{ item.caption ?? item.label }}</span>
        </button>
        <div v-if="item.section === 2" v-show="promotionsOpen" id="tab-promotions" class="tab-promotions"
          role="group" aria-label="Lối tắt Khuyến mãi">
          <a v-for="link in promotionSections" :key="link.id" :href="'#' + link.slug"
            data-act="shop-section" :data-id="link.id === 'offers' ? 2 : 5"
            :aria-current="promotionSlug === link.slug ? 'page' : undefined"
            @click.left.exact="closePromotions(true)">
            <AppIcon :name="link.icon" aria-hidden="true" />
            <span>{{ link.title }}</span>
          </a>
        </div>
      </template>
    </nav>
    <!-- Storefront parity (GroupBrowseShortcut): shown while the add buttons fill the group basket. -->
    <div v-if="chrome.groupMode && ['home','shelf','shop','detail','combo'].includes(chrome.view)" class="group-mode-signal"
      :data-state="chrome.groupMode.ready ? 'ready' : 'paused'">
      <span role="status" class="group-mode-text"><AppIcon name="people" />
        <strong data-testid="group-shopping-mode">{{ chrome.groupMode.ready ? 'Đang mua cho nhóm' : 'Chưa thể thêm món vào nhóm' }}</strong></span>
      <button type="button" data-act="browse-group" class="group-mode-link">Xem giỏ nhóm</button>
      <button type="button" data-act="group-mode-personal" class="group-mode-link">Mua cá nhân</button>
    </div>
    <main id="stage" tabindex="-1"></main>
    <StorefrontFooter v-if="usesStorefrontFooter(chrome.view)"
      @navigate="footerNavigate" />
    <span class="sr" id="live" aria-live="polite"></span>
  </div>
  <div class="toast-wrap"><div id="toast" hidden role="status"></div></div>
  <div id="drawer-host"></div>
  <div id="group-checkout-host" hidden></div>
</template>
