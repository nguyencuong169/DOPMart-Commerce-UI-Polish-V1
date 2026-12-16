<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { useScrollReveal } from "../composables/useScrollReveal";
import {
  products,
  loadProducts,
  loadCategories,
  loadCombos,
  loading,
  error,
  hasCatalogSnapshot,
  initialLoading,
} from "../stores/catalog";
import { discovery, clearViewed } from "../stores/discovery";
import { commerce } from "../stores/commerce";
import { recommendations, resolveRecent } from "../utils/recommendations";
import DiscoveryShelf from "../components/common/DiscoveryShelf.vue";
import { actions } from "../runtime/storefront";
import ProductGrid from "../components/ProductGrid.vue";
import HeroBanner from "../components/home/HeroBanner.vue";
import CategoryBar from "../components/home/CategoryBar.vue";
import PromoBanner from "../components/home/PromoBanner.vue";
import GroupOrderBanner from "../components/home/GroupOrderBanner.vue";
import EmptyState from "../components/common/EmptyState.vue";
import SectionHeader from "../components/common/SectionHeader.vue";
import { RouterLink } from "vue-router";
import { Truck, Clock3, UsersRound, RotateCcw, Package, ArrowRight } from "@lucide/vue";
import * as customer from "../services/customer";
import { activeGroup, groupMenuVisible } from "../stores/groupShopping";
import { orderState, loadOrders } from "../stores/orders";
import { isActiveOrder } from "../utils/customerOrders";
import { formatMoney } from "../utils/formatMoney";
const HOME_SHELF_LIMIT = 6;
const homeRoot = ref<HTMLElement | null>(null);
useScrollReveal(homeRoot);
const recent = computed(() => resolveRecent(products, discovery.viewed, "", HOME_SHELF_LIMIT));
const isSignedIn = computed(() => (customer.remote ? customer.connected.value : false));
const hasCatalogItems = computed(() => products.length > 0);
const showEmptyCatalog = computed(
  () => !loading.value && !initialLoading.value && !error.value && !hasCatalogItems.value,
);
const liveGroup = computed(() => (groupMenuVisible.value ? activeGroup.value : null));
const activeOrder = computed(() =>
  [...orderState.orders]
    .filter((o) => isActiveOrder(o.statusKey))
    .sort((a, b) => b.isoDate.localeCompare(a.isoDate))[0] ?? null,
);
const latestDeliveredOrder = computed(() =>
  [...orderState.orders]
    .filter((o) => o.statusKey === "delivered" || o.statusKey === "completed")
    .sort((a, b) => b.isoDate.localeCompare(a.isoDate))[0] ?? null,
);
const showWorkspaceStrip = computed(
  () => Boolean(liveGroup.value || activeOrder.value || latestDeliveredOrder.value),
);
const personalized = computed(
  () =>
    discovery.viewed.length > 0 ||
    commerce.wishlist.length > 0 ||
    commerce.cart.length > 0,
);
const recommended = computed(() =>
  recommendations(
    products.filter((p) => p.category !== "combo"),
    {
      mode: "personal",
      viewed: discovery.viewed,
      wishlist: commerce.wishlist,
      cart: commerce.cart,
      limit: HOME_SHELF_LIMIT,
    },
  ),
);
// Managed combo offers and ordinary SKUs use the same catalog API.
const comboItems = computed(() =>
  products.filter((p) => p.category === "combo"),
);
const shelves = computed(() => {
  const ordinary = products.filter((p) => p.category !== "combo");
  const deals = ordinary.filter((p) => p.homeShelf === "sale" ||
    (p.homeShelf === undefined && p.oldPrice != null && p.oldPrice > p.price));
  const dealIds = new Set(deals.map(p=>p.id));
  const fresh = ordinary.filter((p) => p.homeShelf === "new" ||
    (p.homeShelf === undefined && p.isNew && !dealIds.has(p.id)));
  const best = ordinary.filter((p) => p.homeShelf === "best")
    .sort((a,b)=>(a.bestSellerRank ?? Infinity)-(b.bestSellerRank ?? Infinity));
  return [
    { id: "new", mode: "new", title: "DOP New", items: fresh },
    { id: "sale", mode: "sale", title: "DOP Deals", items: deals },
    { id: "combo", mode: "combo", title: "DOP Combo", items: comboItems.value },
    { id: "best", mode: "best", title: "DOP Best Seller", items: best },
    ...(personalized.value && recommended.value.length
      ? [{ id: "personal", mode: "all", title: "Dành cho bạn", items: recommended.value }]
      : []),
  ].map((shelf) => ({ ...shelf, items: shelf.items.slice(0, HOME_SHELF_LIMIT) }));
});
function loadHome() {
  void Promise.all([loadProducts(), loadCategories(), loadCombos()]);
  if (isSignedIn.value) void loadOrders();
}
watch(isSignedIn, (signedIn) => {
  if (signedIn) void loadOrders();
});
onMounted(loadHome);
</script>
<template>
  <main id="storefront-view" ref="homeRoot" class="commerce-home" lang="vi" tabindex="-1">
    <div id="top" tabindex="-1"></div>
    <HeroBanner />
    <CategoryBar :loading="loading && !products.length" />
    <section
      v-if="showWorkspaceStrip"
      class="container office-quick-strip-wrap"
      aria-label="Tiện ích nhanh văn phòng"
      data-reveal
    >
      <div class="office-quick-strip">
        <RouterLink
          v-if="liveGroup"
          :to="{ name: 'group-order', params: { code: liveGroup.inviteCode } }"
          class="office-quick-pill office-quick-pill--group"
        >
          <span class="office-quick-icon"><UsersRound :size="16" aria-hidden="true" /></span>
          <span class="office-quick-copy">
            <strong>{{ liveGroup.name || "Phòng đặt nhóm đang mở" }}</strong>
            <small>{{ liveGroup.members.length }} thành viên · Vào chọn món tiếp</small>
          </span>
          <ArrowRight class="office-quick-arrow" :size="15" aria-hidden="true" />
        </RouterLink>
        <RouterLink
          v-if="activeOrder"
          :to="{ name: 'orders', query: { order: activeOrder.id } }"
          class="office-quick-pill"
        >
          <span class="office-quick-icon"><Package :size="16" aria-hidden="true" /></span>
          <span class="office-quick-copy">
            <strong>Đơn #{{ activeOrder.id }} · {{ activeOrder.status }}</strong>
            <small>Theo dõi giao tận văn phòng</small>
          </span>
          <ArrowRight class="office-quick-arrow" :size="15" aria-hidden="true" />
        </RouterLink>
        <RouterLink
          v-if="latestDeliveredOrder"
          :to="{ name: 'orders', query: { order: latestDeliveredOrder.id, rebuy: '1' } }"
          class="office-quick-pill"
        >
          <span class="office-quick-icon"><RotateCcw :size="16" aria-hidden="true" /></span>
          <span class="office-quick-copy">
            <strong>Đặt lại đơn quen #{{ latestDeliveredOrder.id }}</strong>
            <small>{{ formatMoney(latestDeliveredOrder.total) }} · Chọn lại món nhanh</small>
          </span>
          <ArrowRight class="office-quick-arrow" :size="15" aria-hidden="true" />
        </RouterLink>
      </div>
    </section>
    <div v-if="error && !hasCatalogSnapshot" class="container commerce214-home-state">
      <EmptyState
        variant="error"
        title="Chưa tải được sản phẩm"
        message="Kiểm tra kết nối và thử lại."
        action-label="Thử lại"
        @action="loadHome"
      />
    </div>
    <div v-if="error && hasCatalogSnapshot" class="container commerce214-home-state">
      <p class="commerce214-stale" role="status">
        Chưa cập nhật được sản phẩm mới.
        <button class="purchase-text-link" @click="loadHome">Thử lại</button>
      </p>
    </div>
    <div v-if="showEmptyCatalog" class="container commerce214-home-state">
      <EmptyState
        variant="search"
        title="Chưa có sản phẩm để giới thiệu"
        message="Danh mục đang được cập nhật. Bạn có thể tải lại hoặc quay lại sau ít phút."
        action-label="Tải lại"
        @action="loadHome"
      />
    </div>
    <template v-for="shelf in shelves" :key="shelf.id">
      <section
        v-if="shelf.items.length || initialLoading"
        :id="shelf.id + '-shelf'"
        class="section-block commerce-shelf"
        :class="{ 'commerce-combo-shelf': shelf.id === 'combo' }"
        :aria-labelledby="shelf.id + '-heading'"
      >
        <div class="container" data-reveal>
          <SectionHeader
            :title="shelf.title"
            compact
            :heading-id="shelf.id + '-heading'"
            action-label="Xem tất cả"
            @action="actions.openCollection(shelf.title, shelf.mode)"
          />
          <div
            class="product-grid commerce-shelf-grid"
            :class="{ 'commerce-combo-grid': shelf.id === 'combo' }"
            :aria-busy="loading"
          >
            <ProductGrid
              :items="shelf.items"
              :loading="loading"
              :skeleton-count="HOME_SHELF_LIMIT"
              :eager-count="shelves.find((item) => item.items.length)?.id === shelf.id ? 4 : 0"
              :shelf-context="shelf.id === 'new' ? 'new' : shelf.id === 'combo' ? 'combo' : shelf.id === 'sale' ? 'deals' : 'default'"
              :empty-action-label="'Khám phá sản phẩm'"
              @empty-action="actions.openCollection(shelf.title, shelf.mode)"
              @wish="actions.toggleWish"
            />
          </div>
        </div>
      </section>
      <PromoBanner
        v-if="shelf.id === 'new' && (hasCatalogItems || initialLoading)"
        :loading="initialLoading"
      />
    </template>
    <GroupOrderBanner v-if="hasCatalogItems || initialLoading" />
    <section v-if="!hasCatalogItems && !initialLoading" class="section-block home-voucher-fallback">
      <div class="container">
        <RouterLink to="/deals" class="home-banner-link">
          Voucher DOP <ArrowRight :size="16" aria-hidden="true" />
        </RouterLink>
      </div>
    </section>
    <div v-if="recent.length" class="container commerce28-home-recent" data-reveal>
      <DiscoveryShelf
        :items="recent"
        title="Đã xem gần đây"
        description=""
        kind="recent"
        clearable
        @clear="clearViewed"
      />
    </div>
    <div class="container commerce213-about-wrap">
      <section
        id="about-dop"
        class="commerce-about commerce-about--compact"
        aria-labelledby="about-heading"
        data-reveal
      >
        <h2 id="about-heading" class="home-about-title">DOP Mart</h2>
        <div class="home-about-facts">
          <span><Truck :size="18" aria-hidden="true" /> Giao nội bộ miễn phí</span>
          <span><Clock3 :size="18" aria-hidden="true" /> 8:30 – 17:30 · Ngày làm việc</span>
        </div>
      </section>
    </div>
  </main>
</template>

<style scoped>
#storefront-view:focus {
  outline: none;
}
:deep([data-reveal]) {
  transition: opacity 380ms var(--ease-out), transform 380ms var(--ease-out);
}
:deep([data-reveal][data-reveal-state="hidden"]) {
  opacity: 0;
  transform: translate3d(0, 14px, 0);
}
:deep([data-reveal][data-reveal-state="visible"]) {
  opacity: 1;
  transform: none;
}
:deep([data-reveal]:focus-within) {
  opacity: 1;
  transform: none;
}
.office-quick-strip-wrap {
  margin-top: 16px;
}
.office-quick-strip {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: 10px;
}
.office-quick-pill {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 14px;
  border-radius: var(--commerce-control-radius, 10px);
  border: 1px solid var(--commerce-line);
  background: var(--commerce-paper);
  color: var(--commerce-ink);
  text-decoration: none;
  box-shadow: var(--commerce-panel-shadow);
  transition:
    border-color 160ms var(--ease-out),
    transform 160ms var(--ease-out),
    background-color 160ms var(--ease-out),
    box-shadow 180ms var(--ease-out);
}
.office-quick-arrow {
  flex-shrink: 0;
  color: var(--commerce-muted);
  transition: transform 160ms var(--ease-out), color 160ms var(--ease-out);
}
@media (hover: hover) and (pointer: fine) {
  .office-quick-pill:hover {
    border-color: color-mix(in srgb, var(--commerce-action) 48%, var(--commerce-line));
    box-shadow: var(--shadow-card-hover);
    transform: translateY(-2px);
  }
  .office-quick-pill:hover .office-quick-arrow {
    color: var(--commerce-action);
    transform: translateX(3px);
  }
  .office-quick-pill--group:hover {
    border-color: color-mix(in srgb, var(--pantry-green) 58%, var(--commerce-line));
  }
  .office-quick-pill--group:hover .office-quick-arrow {
    color: var(--commerce-success);
  }
}
.office-quick-pill:active {
  transform: scale(0.985);
}
.office-quick-pill:focus-visible {
  outline: 2px solid var(--commerce-focus);
  outline-offset: 2px;
}
.office-quick-pill--group {
  border-color: color-mix(in srgb, var(--pantry-green) 32%, var(--commerce-line));
  background: color-mix(in srgb, var(--pantry-green) 5%, var(--commerce-paper));
}
.office-quick-icon {
  width: 36px;
  height: 36px;
  border-radius: 10px;
  display: grid;
  place-items: center;
  flex-shrink: 0;
  background: var(--commerce-action-soft);
  color: var(--commerce-action);
}
.office-quick-pill--group .office-quick-icon {
  background: var(--commerce-success-bg);
  color: var(--commerce-success);
}
.office-quick-copy {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.office-quick-copy strong {
  font-size: 13.5px;
  font-weight: 700;
  line-height: 1.3;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.office-quick-copy small {
  font-size: 12.5px;
  color: var(--commerce-muted);
  line-height: 1.3;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
#storefront-view > .home-voucher-fallback {
  max-width: var(--container-max-width);
  margin-inline: auto;
  padding-inline: var(--commerce-page-gutter);
}
.home-about-title { font-size: 16px; margin: 0; }
.home-about-facts { display: flex; flex-wrap: wrap; gap: 8px 20px; }
.home-about-facts span { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; }
@media (max-width: 767px) {
  .office-quick-strip { grid-template-columns: minmax(0, 1fr); gap: 6px; }
  .office-quick-pill { padding: 7px 10px; gap: 8px; }
  .office-quick-copy strong { white-space: normal; overflow-wrap: anywhere; }
}
@media (prefers-reduced-motion: reduce) {
  :deep([data-reveal]),
  :deep([data-reveal][data-reveal-state="hidden"]),
  :deep([data-reveal][data-reveal-state="visible"]) {
    opacity: 1;
    transform: none;
    transition: none;
  }
  .office-quick-pill,
  .office-quick-arrow {
    transition: none;
    transform: none;
  }
}
</style>
