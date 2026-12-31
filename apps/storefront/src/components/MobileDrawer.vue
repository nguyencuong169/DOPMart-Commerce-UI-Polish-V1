<script setup lang="ts">
import { groupStageEntry, groupCartEntryHash } from '../utils/groupLifecycle';
import { computed, nextTick, onMounted, onBeforeUnmount, ref, watch } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { LayoutGrid, Boxes, Tag, Heart, Package, UsersRound, Info, Newspaper, MessageSquare, Gift, Store, X } from '@lucide/vue';
import { actions } from '../runtime/storefront';
import { drawerOpen, setDrawerOpen } from '../stores/mobileUi';
import { wishlistCount } from '../stores/commerce';
import { categories, loadCategories } from '../stores/catalog';
import { communityNav, hasSaasHeader } from '../utils/storefrontCommunityNav';

const route = useRoute();
const v1 = __STOREFRONT_DESIGN__ === 'v1';
const drawer = ref<HTMLElement | null>(null);
const closeButton = ref<HTMLButtonElement | null>(null);
let desktop: MediaQueryList | undefined;
let returnFocus: HTMLElement | null = null;
let focusRevision = 0;

loadCategories();

const categoryLinks = computed(() => {
  if (v1) {
    const items = categories.length
      ? [...categories].filter(cat => cat.id !== 'sale').sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
      : [
        { id: 'drinks', name: 'Đồ uống' },
        { id: 'snacks', name: 'Snack' },
        { id: 'noodles', name: 'Mì & Ăn liền' },
        { id: 'candy', name: 'Bánh kẹo' },
        { id: 'dry', name: 'Đồ khô' },
        { id: 'combo', name: 'Combo' },
      ];
    return [
      ...items.map(cat => ({
        to: `/products?category=${encodeURIComponent(cat.id)}`,
        label: cat.name,
        icon: cat.id === 'combo' ? Boxes : Tag,
        active: () => route.name === 'catalog' && route.query.category === cat.id,
      })),
      { to: '/deals', label: 'Ưu đãi', icon: Tag, active: () => route.name === 'deals' },
    ];
  }
  if (categories.length) {
    return categories.slice(0, 7).map((cat) => ({
      to: `/products?category=${encodeURIComponent(cat.id)}`,
      label: cat.name,
      icon: cat.id === 'combo' ? Boxes : Tag,
      active: () => route.name === 'catalog' && route.query.category === cat.id,
    }));
  }
  return [
    { to: '/products?category=drinks', label: 'Đồ uống', icon: Tag, active: () => route.name === 'catalog' && route.query.category === 'drinks' },
    { to: '/products?category=snacks', label: 'Snack', icon: Tag, active: () => route.name === 'catalog' && route.query.category === 'snacks' },
    { to: '/products?category=instant', label: 'Mì & Ăn liền', icon: Tag, active: () => route.name === 'catalog' && route.query.category === 'instant' },
    { to: '/products?category=sweets', label: 'Bánh kẹo', icon: Tag, active: () => route.name === 'catalog' && route.query.category === 'sweets' },
    { to: '/products?category=dry', label: 'Đồ khô', icon: Tag, active: () => route.name === 'catalog' && route.query.category === 'dry' },
    { to: '/products?category=combo', label: 'Combo', icon: Boxes, active: () => route.name === 'catalog' && route.query.category === 'combo' },
    { to: '/deals', label: 'Ưu đãi', icon: Tag, active: () => route.name === 'deals' },
  ];
});

const personalLinks = [
  { to: '/account?tab=wishlist', label: v1 ? 'Yêu thích' : 'Sản phẩm yêu thích', icon: Heart, badge: () => wishlistCount.value, active: () => route.name === 'account' && route.query.tab === 'wishlist' },
  { to: '/orders', label: v1 ? 'Đơn hàng' : 'Đơn hàng của tôi', icon: Package, badge: () => 0, active: () => route.name === 'orders' },
  ...(__STOREFRONT_DESIGN__ !== 'v2' ? [
    { to: v1?'/account/prepaid':'/prepaid', label: 'Thẻ trả trước', icon: Gift, badge: () => 0, active: () => route.name === (v1?'prepaid-wallet':'prepaid') },
    { to: '/my-store', label: 'Gian hàng của tôi', icon: Store, badge: () => 0, active: () => route.name === 'seller' },
  ] : []),
];
const utilityLinks = hasSaasHeader ? personalLinks : [
  { to: groupStageEntry, label: 'Đặt nhóm', icon: UsersRound, badge: () => 0, active: () => (route.name === 'cart' && route.hash === groupCartEntryHash) || ['group-orders', 'group-order'].includes(String(route.name)) },
  ...personalLinks,
  { to: '/community', label: 'Cộng đồng', icon: MessageSquare, badge: () => 0, active: () => route.name === 'stage-community' },
  { to: '/news', label: 'DOP News', icon: Newspaper, badge: () => 0, active: () => route.name === 'stage-news' },
];

watch(drawerOpen, async (open) => {
  const revision = ++focusRevision;
  if (open) {
    returnFocus = document.activeElement instanceof HTMLElement && document.activeElement !== document.body
      ? document.activeElement
      : document.querySelector<HTMLElement>('.mobile-menu-btn');
    await nextTick();
    if (revision === focusRevision && drawerOpen.value) closeButton.value?.focus({ preventScroll: true });
  } else {
    const saved = returnFocus;
    returnFocus = null;
    await nextTick();
    if (revision === focusRevision && !drawerOpen.value && saved?.isConnected && saved.getClientRects().length) {
      saved.focus({ preventScroll: true });
    }
  }
});

watch(() => route.fullPath, () => setDrawerOpen(false));
function syncViewport() { if (desktop?.matches) setDrawerOpen(false); }
onMounted(() => { desktop = window.matchMedia('(min-width:960px)'); desktop.addEventListener('change', syncViewport); syncViewport(); });
onBeforeUnmount(() => { desktop?.removeEventListener('change', syncViewport); setDrawerOpen(false); });

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); setDrawerOpen(false); return; }
  if (event.key !== 'Tab') return;
  const focusable = Array.from(drawer.value?.querySelectorAll<HTMLElement>('a[href],button:not([disabled])') ?? []).filter((el) => el.getClientRects().length);
  if (!focusable.length) return;
  const first = focusable[0], last = focusable[focusable.length - 1];
  if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
  else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
}

function openAbout() { setDrawerOpen(false); void actions.openStorefrontSection('about-dop'); }
</script>
<template>
  <aside ref="drawer" aria-label="Menu danh mục và tiện ích" role="dialog" :aria-modal="drawerOpen || undefined" :aria-hidden="!drawerOpen" :inert="!drawerOpen" class="mobile-drawer" :class="{ open: drawerOpen }" id="mobile-drawer" @keydown="onKeydown">
    <div class="drawer213-heading">
      <RouterLink class="brand-logo" to="/" aria-label="DOP Mart — Trang chủ" @click="setDrawerOpen(false)"><span class="brand-dop">DOP</span><span class="brand-mart">Mart</span></RouterLink>
      <button ref="closeButton" type="button" aria-label="Đóng menu" class="modal-close" @click="setDrawerOpen(false)"><X :size="20" aria-hidden="true"/></button>
    </div>
    <nav class="commerce231-drawer-links" aria-label="Danh mục ngành hàng">
      <p class="drawer-section-label">{{ v1 ? 'Mua sắm nhanh' : 'Danh mục mua nhanh' }}</p>
      <div class="drawer-quick-grid">
        <RouterLink to="/products" class="drawer-quick-btn" :aria-current="route.name === 'catalog' && (!route.query.category || route.query.category === 'all') ? 'page' : undefined" @click="setDrawerOpen(false)">
          <LayoutGrid :size="16" aria-hidden="true"/><span>Tất cả</span>
        </RouterLink>
        <RouterLink v-for="cat in categoryLinks" :key="cat.to" :to="cat.to" class="drawer-quick-btn" :aria-current="cat.active() ? 'page' : undefined" @click="setDrawerOpen(false)">
          <component :is="cat.icon" :size="16" aria-hidden="true"/><span>{{ cat.label }}</span>
        </RouterLink>
      </div>

      <section v-if="hasSaasHeader" aria-labelledby="drawer-community-title">
        <h2 id="drawer-community-title" class="drawer-section-label drawer-section-label--spaced drawer-community-title">Cộng đồng DOP</h2>
        <RouterLink v-for="item in communityNav" :key="item.to" :to="item.to" class="drawer-link"
          :aria-current="item.active(route) ? 'page' : undefined" @click="setDrawerOpen(false)">
          <component :is="item.icon" :size="18" aria-hidden="true" /><span>{{ item.label }}</span>
        </RouterLink>
      </section>

      <p class="drawer-section-label drawer-section-label--spaced">{{ v1 ? 'Tiện ích & Tài khoản' : 'Tiện ích & Hỗ trợ' }}</p>
      <RouterLink v-for="item in utilityLinks" :key="item.to" :to="item.to" class="drawer-link" :aria-current="item.active() ? 'page' : undefined" @click="setDrawerOpen(false)">
        <component :is="item.icon" :size="18" aria-hidden="true"/><span>{{ item.label }}</span><span v-if="item.badge() > 0" class="commerce231-drawer-count">{{ item.badge() > 99 ? '99+' : item.badge() }}</span>
      </RouterLink>
      <button v-if="!hasSaasHeader" type="button" class="drawer-link" @click="openAbout"><Info :size="18" aria-hidden="true"/><span>Về DOP Mart</span></button>
    </nav>
  </aside>
</template>
