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
import ProductGallery from "../components/home/ProductGallery.vue";
import CategoryBar from "../components/home/CategoryBar.vue";
import PromoBanner from "../components/home/PromoBanner.vue";
import GroupOrderBanner from "../components/home/GroupOrderBanner.vue";
import EmptyState from "../components/common/EmptyState.vue";
import SectionHeader from "../components/common/SectionHeader.vue";
import { Truck, ShoppingBasket, Clock3, HeartHandshake } from "@lucide/vue";
const HOME_SHELF_LIMIT = 4;
const recent = computed(() => resolveRecent(products, discovery.viewed, "", HOME_SHELF_LIMIT));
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
      kicker: personalized.value ? "GỢI Ý CHO BẠN" : "DOP PICKS",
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
      kicker: "MUA CÙNG ĐỒNG NGHIỆP",
      title: "Combo văn phòng",
      description: "Kết hợp món yêu thích, thêm vui mỗi ngày.",
      items: comboItems.value.slice(0, HOME_SHELF_LIMIT),
    },
    {
      id: "new",
      mode: "new",
      kicker: "VỪA LÊN KỆ",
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
}
onMounted(loadHome);
</script>
<template>
  <main id="storefront-view" class="commerce-home" lang="vi">
    <div id="top" tabindex="-1"></div>
    <ProductGallery :loading="initialLoading" :failed="Boolean(error)" />
    <HeroBanner />
    <CategoryBar :loading="loading && !products.length" />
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
      <PromoBanner v-if="shelf.id === 'combo'" :loading="initialLoading" />
      <GroupOrderBanner v-if="shelf.id === 'new'" />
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
          <p class="about-eyebrow">DOP MART · FOR OFFICE, FOR YOU</p>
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
