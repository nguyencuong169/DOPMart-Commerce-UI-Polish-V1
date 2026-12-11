<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import {
  products,
  categories,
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
import { resolveCategoryImageUrl } from "../utils/productArtwork";
import DiscoveryShelf from "../components/common/DiscoveryShelf.vue";
import CatalogProductArtwork from "../components/common/CatalogProductArtwork.vue";
import { actions } from "../runtime/storefront";
import ProductGrid from "../components/ProductGrid.vue";
import HeroBanner from "../components/home/HeroBanner.vue";
import CategoryBar from "../components/home/CategoryBar.vue";
import PromoBanner from "../components/home/PromoBanner.vue";
import GroupOrderBanner from "../components/home/GroupOrderBanner.vue";
import EmptyState from "../components/common/EmptyState.vue";
import {
  ArrowRight,
  Sparkles,
  Truck,
  ShoppingBasket,
  Clock3,
  UsersRound,
} from "@lucide/vue";
import snackArtwork from "../assets/banner/premium-snack.webp";

const HOME_SHELF_LIMIT = 4;
const recent = computed(() =>
  resolveRecent(products, discovery.viewed, "", HOME_SHELF_LIMIT),
);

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

const featuredItems = computed(() => {
  const highlighted =
    personalized.value && recommended.value.length
      ? recommended.value
      : products.filter((p) => p.isFeatured && p.category !== "combo");
  return (
    highlighted.length
      ? highlighted
      : products.filter((p) => p.category !== "combo")
  ).slice(0, HOME_SHELF_LIMIT);
});

const featuredMode = computed(() => {
  if (personalized.value) return "all";
  return products.some((p) => p.isFeatured && p.category !== "combo")
    ? "featured"
    : "all";
});

const featuredTitle = computed(() =>
  personalized.value ? "Món ngon dành cho bạn" : "Sản phẩm bán chạy",
);

const comboItems = computed(() =>
  products.filter((p) => p.category === "combo"),
);
const featuredCombo = computed(() => comboItems.value[0] ?? null);
const comboCategoryImage = computed(() => {
  const icon =
    categories.find((c) => c.id === "combo")?.icon ||
    "uploads/categories/combo.webp";
  return resolveCategoryImageUrl(icon);
});
const comboArtFailed = ref(false);

function pickDiverseProducts(source: typeof products, limit: number) {
  const buckets = new Map<string, typeof products>();
  for (const item of source) {
    const key = item.category || "other";
    const list = buckets.get(key) ?? [];
    list.push(item);
    buckets.set(key, list);
  }
  const result: typeof products = [];
  let added = true;
  while (result.length < limit && added) {
    added = false;
    for (const list of buckets.values()) {
      const next = list.shift();
      if (next) {
        result.push(next);
        added = true;
        if (result.length >= limit) break;
      }
    }
  }
  return result;
}

const newItems = computed(() => {
  const fresh = products.filter((p) => p.isNew && p.category !== "combo");
  if (fresh.length) return pickDiverseProducts(fresh, HOME_SHELF_LIMIT);
  const fallback = products.filter((p) => p.category !== "combo");
  return pickDiverseProducts(fallback.slice(HOME_SHELF_LIMIT), HOME_SHELF_LIMIT);
});

function loadHome() {
  void Promise.all([loadProducts(), loadCategories(), loadCombos()]);
}
onMounted(loadHome);
</script>

<template>
  <main id="storefront-view" class="commerce-home" lang="vi">
    <div id="top" tabindex="-1"></div>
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

    <!-- Image 2 Row 2: Vibrant Combo Feature Card (Left) + 4-Card Best Sellers (Right) -->
    <section
      id="featured-showcase"
      class="section-block home-split-showcase"
      aria-labelledby="featured-heading"
    >
      <div class="container">
        <div class="home-split-grid">
          <article class="home-combo-hero">
            <div class="home-combo-hero-copy">
              <p class="home-combo-hero-kicker">DOP COMBOS</p>
              <h2 class="home-combo-hero-title">
                Combo
                <span>Tiết Kiệm Hơn</span>
              </h2>
              <p class="home-combo-hero-sub">Ăn ngon hơn – Giá tốt hơn!</p>
              <button
                type="button"
                class="home-combo-hero-cta"
                @click="actions.openCollection('Combo Tiết Kiệm', 'combo')"
              >
                Khám phá combo <ArrowRight :size="16" aria-hidden="true" />
              </button>
            </div>
            <div class="home-combo-hero-art" aria-hidden="true">
              <CatalogProductArtwork
                v-if="featuredCombo"
                :product="featuredCombo"
                eager
              />
              <img
                v-else-if="comboCategoryImage && !comboArtFailed"
                class="home-combo-hero-photo"
                :src="comboCategoryImage"
                alt=""
                width="960"
                height="720"
                loading="eager"
                decoding="async"
                @error="comboArtFailed = true"
              />
              <img
                v-else
                class="home-combo-hero-cutout"
                :src="snackArtwork"
                alt=""
                width="720"
                height="540"
                loading="eager"
                decoding="async"
              />
            </div>
          </article>

          <div class="home-split-shelf">
            <div class="home-shelf-bar">
              <h2 id="featured-heading" class="home-shelf-title">
                {{ featuredTitle }}
              </h2>
              <button
                type="button"
                class="home-shelf-link"
                @click="actions.openCollection(featuredTitle, featuredMode)"
              >
                Xem tất cả <ArrowRight :size="15" aria-hidden="true" />
              </button>
            </div>
            <div
              class="product-grid home-showcase-grid home-showcase-grid--compact"
              :aria-busy="loading"
            >
              <ProductGrid
                :items="featuredItems"
                :loading="initialLoading"
                :skeleton-count="HOME_SHELF_LIMIT"
                empty-action-label="Khám phá sản phẩm"
                @empty-action="actions.openCollection(featuredTitle, featuredMode)"
                @wish="actions.toggleWish"
              />
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- Image 2 Row 3 + Image 1 DOP New: Warm Curved Editorial Stage + New Arrivals Shelf -->
    <section
      v-if="newItems.length || initialLoading"
      id="new-showcase"
      class="section-block home-editorial-band"
      aria-labelledby="new-heading"
    >
      <div class="container">
        <div class="home-editorial-stage">
          <div class="home-editorial-copy">
            <p class="home-editorial-kicker">
              <Sparkles :size="15" aria-hidden="true" />
              <span>DOP NEW</span>
            </p>
            <h2 id="new-heading" class="home-editorial-title">
              Sản phẩm mới
              <span>lên kệ</span>
            </h2>
            <p class="home-editorial-desc">
              Mỗi món ăn vặt tại DOP Mart là một khoảnh khắc vui rực rỡ cho giờ nghỉ văn phòng mỗi ngày.
            </p>
            <button
              type="button"
              class="home-editorial-cta"
              @click="actions.openCollection('Sản phẩm mới', 'new')"
            >
              Khám phá bộ sưu tập <ArrowRight :size="16" aria-hidden="true" />
            </button>
          </div>

          <div
            class="product-grid home-showcase-grid home-showcase-grid--editorial"
            :aria-busy="loading"
          >
            <ProductGrid
              :items="newItems"
              :loading="initialLoading"
              :skeleton-count="HOME_SHELF_LIMIT"
              empty-action-label="Khám phá sản phẩm"
              @empty-action="actions.openCollection('Sản phẩm mới', 'new')"
              @wish="actions.toggleWish"
            />
          </div>
        </div>
      </div>
    </section>

    <!-- Image 2 Row 4: 3-Column Vibrant DOP Mart Deals Strip -->
    <PromoBanner :loading="initialLoading" />

    <!-- Recently viewed shelf (renders only when customer has browsing history) -->
    <div v-if="recent.length" class="container commerce28-home-recent">
      <DiscoveryShelf
        :items="recent"
        title="Sản phẩm đã xem gần đây"
        description="Tiếp tục khám phá các món bạn đã xem trong phiên này."
        kind="recent"
        clearable
        @clear="clearViewed"
      />
    </div>

    <!-- Image 1 Bottom Banner Style: Dedicated DOP Mart Group Order Ribbon -->
    <GroupOrderBanner />

    <!-- Image 2 Bottom 4-Column Trust & Benefits Strip -->
    <div class="container commerce213-about-wrap">
      <section
        id="about-dop"
        class="home-trust-strip"
        aria-label="Cam kết dịch vụ DOP Mart"
      >
        <div class="home-trust-item">
          <span class="home-trust-icon" aria-hidden="true">
            <Truck :size="22" :stroke-width="1.8" />
          </span>
          <div class="home-trust-copy">
            <h3>Giao tận văn phòng</h3>
            <p>Xem phí giao rõ ràng tại giỏ</p>
          </div>
        </div>
        <div class="home-trust-item">
          <span class="home-trust-icon" aria-hidden="true">
            <ShoppingBasket :size="22" :stroke-width="1.8" />
          </span>
          <div class="home-trust-copy">
            <h3>Đa dạng món ngon</h3>
            <p>Snack, bánh kẹo, mì &amp; đồ uống</p>
          </div>
        </div>
        <div class="home-trust-item">
          <span class="home-trust-icon" aria-hidden="true">
            <Clock3 :size="22" :stroke-width="1.8" />
          </span>
          <div class="home-trust-copy">
            <h3>Giờ phục vụ</h3>
            <p>8:30 – 17:30 mỗi ngày</p>
          </div>
        </div>
        <div class="home-trust-item">
          <span class="home-trust-icon" aria-hidden="true">
            <UsersRound :size="22" :stroke-width="1.8" />
          </span>
          <div class="home-trust-copy">
            <h3>Đặt đơn nhóm</h3>
            <p>Chia sẻ link, giao chung một đơn</p>
          </div>
        </div>
      </section>
    </div>
  </main>
</template>
