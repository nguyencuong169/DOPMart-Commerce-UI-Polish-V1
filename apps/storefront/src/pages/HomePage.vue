<script setup lang="ts">
import { computed, onMounted } from "vue";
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
import { Truck, ShoppingBasket, Clock3, HeartHandshake, UsersRound, RotateCcw, Package, ArrowRight } from "@lucide/vue";
import * as customer from "../services/customer";
import { activeGroup, groupMenuVisible } from "../stores/groupShopping";
import { orderState, loadOrders } from "../stores/orders";
import { isActiveOrder } from "../utils/customerOrders";
import { formatMoney } from "../utils/formatMoney";
const HOME_SHELF_LIMIT = 4;
const recent = computed(() => resolveRecent(products, discovery.viewed, "", HOME_SHELF_LIMIT));
const isSignedIn = computed(() => (customer.remote ? customer.connected.value : false));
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
const showCatalogEmpty = computed(
  () => hasCatalogSnapshot.value && products.length === 0 && !error.value,
);
// Keep a shelf stable while the customer clicks its cards. Refresh recommendations on re-entry.
const personalization = {
  viewed: [...discovery.viewed],
  wishlist: [...commerce.wishlist],
  cart: commerce.cart.map((item) => ({ ...item })),
};
const personalized = computed(
  () =>
    personalization.viewed.length > 0 ||
    personalization.wishlist.length > 0 ||
    personalization.cart.length > 0,
);
const recommended = computed(() =>
  recommendations(
    products.filter((p) => p.category !== "combo"),
    { mode: "personal", ...personalization, limit: HOME_SHELF_LIMIT },
  ),
);
// Managed combo offers and ordinary SKUs use the same catalog API.
const comboItems = computed(() =>
  products.filter((p) => p.category === "combo"),
);
const shelves = computed(() => {
  const highlighted =
    personalized.value && recommended.value.length
      ? recommended.value
      : products.filter((p) => p.isFeatured && p.category !== "combo");
  return [
    {
      id: "featured",
      kicker: personalized.value ? "Gợi ý cá nhân" : undefined,
      title: highlighted.length ? "Món ngon dành cho bạn" : "Khám phá sản phẩm",
      description: personalized.value
        ? "Đề xuất dựa trên món bạn đã xem, yêu thích và giỏ hàng."
        : "Những lựa chọn cho giờ nghỉ văn phòng.",
      mode: personalized.value
        ? "all"
        : highlighted.length
          ? "featured"
          : "all",
      items: (highlighted.length
        ? highlighted
        : products.filter((p) => p.category !== "combo")
      ).slice(0, HOME_SHELF_LIMIT),
    },
    {
      id: "combo",
      mode: "combo",
      kicker: undefined,
      title: "Combo văn phòng",
      description: "Kết hợp món yêu thích, thêm vui mỗi ngày.",
      items: comboItems.value.slice(0, HOME_SHELF_LIMIT),
    },
    {
      id: "new",
      mode: "new",
      kicker: undefined,
      title: "Sản phẩm mới",
      description: "Khám phá những món vừa có tại DOP Mart.",
      items: products
        .filter((p) => p.isNew && p.category !== "combo")
        .slice(0, HOME_SHELF_LIMIT),
    },
  ];
});
function loadHome() {
  void Promise.all([loadProducts(), loadCategories(), loadCombos()]);
  if (isSignedIn.value) void loadOrders();
}
onMounted(loadHome);
</script>
<template>
  <main id="storefront-view" class="commerce-home" lang="vi" tabindex="-1">
    <div id="top" tabindex="-1"></div>
    <HeroBanner />
    <CategoryBar :loading="loading && !products.length" />
    <div v-if="showCatalogEmpty" class="container commerce214-home-state">
      <EmptyState
        title="Chưa có sản phẩm để giới thiệu"
        message="Danh mục đang được cập nhật. Hãy quay lại sau để khám phá các lựa chọn mới."
      />
    </div>
    <section
      v-if="showWorkspaceStrip"
      class="container office-quick-strip-wrap"
      aria-label="Tiện ích nhanh văn phòng"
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
          <ArrowRight :size="15" aria-hidden="true" />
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
          <ArrowRight :size="15" aria-hidden="true" />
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
          <ArrowRight :size="15" aria-hidden="true" />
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
    <template v-for="shelf in shelves" :key="shelf.id">
      <PromoBanner v-if="shelf.id === 'combo' && !showCatalogEmpty" :loading="initialLoading" />
      <GroupOrderBanner v-if="shelf.id === 'new' && !showCatalogEmpty" />
      <section
        v-if="shelf.items.length || initialLoading"
        :id="shelf.id + '-shelf'"
        class="section-block commerce-shelf"
        :class="{ 'commerce-combo-shelf': shelf.id === 'combo' }"
        :aria-labelledby="shelf.id + '-heading'"
      >
        <div class="container">
          <SectionHeader
            :kicker="shelf.kicker"
            :title="shelf.title"
            :description="shelf.description"
            :heading-id="shelf.id + '-heading'"
            action-label="Xem tất cả →"
            @action="actions.openCollection(shelf.title, shelf.mode)"
          />
          <div
            class="product-grid commerce-shelf-grid"
            :class="{ 'commerce-combo-grid': shelf.id === 'combo' }"
            :aria-busy="loading"
          >
            <ProductGrid
              :items="shelf.items"
              :loading="initialLoading"
              :skeleton-count="HOME_SHELF_LIMIT"
              :empty-action-label="'Khám phá sản phẩm'"
              @empty-action="actions.openCollection(shelf.title, shelf.mode)"
              @wish="actions.toggleWish"
            />
          </div>
        </div>
      </section>
    </template>
    <div class="container commerce28-home-recent">
      <DiscoveryShelf
        :items="recent"
        title="Sản phẩm đã xem gần đây"
        description="Tiếp tục khám phá các món bạn đã xem trong phiên này."
        kind="recent"
        clearable
        @clear="clearViewed"
      />
    </div>
    <div class="container commerce213-about-wrap">
      <section
        id="about-dop"
        class="commerce-about"
        aria-labelledby="about-heading"
      >
        <div class="about-message">
          <h2 id="about-heading">Ở nhà có vợ.<br />Ở công ty có DOP.</h2>
          <p>
            Một góc pantry thân quen, nơi đồng nghiệp tìm thấy những món yêu
            thích cho mỗi giờ nghỉ.
          </p>
          <button
            class="btn-pill-primary"
            @click="actions.openCatalogCategory('all')"
          >
            Khám phá cửa hàng →
          </button>
        </div>
        <div class="about-benefits">
          <div>
            <ShoppingBasket aria-hidden="true" />
            <h3>Đa dạng món ngon</h3>
            <p>Snack, bánh kẹo, mì ly và đồ uống.</p>
          </div>
          <div>
            <Truck aria-hidden="true" />
            <h3>Giao tận văn phòng</h3>
            <p>Miễn phí giao hàng nội bộ.</p>
          </div>
          <div>
            <Clock3 aria-hidden="true" />
            <h3>Giờ phục vụ</h3>
            <p>8:30 – 17:30.</p>
          </div>
          <div>
            <HeartHandshake aria-hidden="true" />
            <h3>Mua sắm tiện lợi</h3>
            <p>Chọn món, thêm vào giỏ, đặt hàng.</p>
          </div>
        </div>
      </section>
    </div>
  </main>
</template>

<style scoped>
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
  padding: 11px 14px;
  border-radius: var(--commerce-control-radius, 10px);
  border: 1px solid var(--commerce-line);
  background: var(--commerce-paper);
  color: var(--commerce-ink);
  text-decoration: none;
  box-shadow: var(--commerce-panel-shadow);
  transition: border-color 150ms var(--ease-out), transform 150ms var(--ease-out), background-color 150ms var(--ease-out);
}
.office-quick-pill:hover {
  border-color: var(--commerce-action);
  transform: translateY(-1px);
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
  width: 34px;
  height: 34px;
  border-radius: 9px;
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
  gap: 1px;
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
  font-size: 12px;
  color: var(--commerce-muted);
  line-height: 1.3;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
@media (prefers-reduced-motion: reduce) {
  .office-quick-pill {
    transition: none;
    transform: none;
  }
}
</style>
