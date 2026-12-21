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
import DealsVoucherBar from "../components/home/DealsVoucherBar.vue";
import ShelfViewSwitch, { type ShelfView } from "../components/home/ShelfViewSwitch.vue";
import GroupOrderBanner from "../components/home/GroupOrderBanner.vue";
import EmptyState from "../components/common/EmptyState.vue";
import SectionHeader from "../components/common/SectionHeader.vue";
import { RouterLink } from "vue-router";
import { ArrowRight } from "@lucide/vue";
import { comboDealsOf, maxComboSaving } from "../utils/promoSpotlight";
import { homeUnitDisplay } from "../utils/homeSaleUnit";
import { discountPercent } from "../utils/discountPercent";
const HOME_SHELF_LIMIT = 6;
const HOME_COMBO_LIMIT = 5;
// Deals sit in a bento: two wide cards over three small ones.
const HOME_DEALS_LIMIT = 5;
const homeRoot = ref<HTMLElement | null>(null);
useScrollReveal(homeRoot);
const recent = computed(() => resolveRecent(products, discovery.viewed, "", HOME_SHELF_LIMIT));
const hasCatalogItems = computed(() => products.length > 0);
const showEmptyCatalog = computed(
  () => !loading.value && !initialLoading.value && !error.value && !hasCatalogItems.value,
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
function isDiscounted(product: Pick<(typeof products)[number], "price" | "oldPrice">) {
  return product.oldPrice != null && product.oldPrice > product.price;
}
const shelves = computed(() => {
  const ordinary = products.filter((p) => p.category !== "combo");
  const deals = ordinary.filter((p) => (p.homeShelf === "sale" || p.homeShelf === undefined) && isDiscounted(homeUnitDisplay(p)));
  const dealIds = new Set(deals.map(p=>p.id));
  const fresh = ordinary.filter((p) => p.homeShelf === "new" ||
    (p.homeShelf === undefined && p.isNew)).filter((p) => !dealIds.has(p.id));
  const best = ordinary.filter((p) => p.homeShelf === "best" && !dealIds.has(p.id))
    .sort((a,b)=>(a.bestSellerRank ?? Infinity)-(b.bestSellerRank ?? Infinity));
  return [
    { id: "new", mode: "new", title: "DOP New", items: fresh },
    { id: "sale", mode: "sale", title: "DOP Deals", items: deals },
    { id: "combo", mode: "combo", title: "DOP Combo", items: comboItems.value },
    { id: "best", mode: "best", title: "DOP Best Seller", items: best },
    ...(personalized.value && recommended.value.length
      ? [{ id: "personal", mode: "all", title: "Dành cho bạn", items: recommended.value }]
      : []),
  ].map((shelf) => {
    const limit = shelf.id === "combo" ? HOME_COMBO_LIMIT : shelf.id === "sale" ? HOME_DEALS_LIMIT : HOME_SHELF_LIMIT;
    return { ...shelf, limit, items: shelf.items.slice(0, limit) };
  });
});
// Same rounding as the card badge, and sold-out combos never drive the headline.
const comboSaving = computed(() => maxComboSaving(comboDealsOf(products)));
// Shoppers can switch Deals and Combo between the list design and a picture grid; the choice is
// remembered per browser. Storage can be missing or blocked, so every access is guarded.
const VIEW_KEYS = { deals: "dop.home.dealsView", combo: "dop.home.comboView" } as const;
function readView(key: string): ShelfView {
  try {
    return localStorage.getItem(key) === "grid" ? "grid" : "list";
  } catch {
    return "list";
  }
}
const dealsView = ref<ShelfView>(readView(VIEW_KEYS.deals));
const comboView = ref<ShelfView>(readView(VIEW_KEYS.combo));
function rememberView(key: string, value: ShelfView) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Not remembered when storage is unavailable; the switch still works for this visit.
  }
}
watch(dealsView, (value) => rememberView(VIEW_KEYS.deals, value));
watch(comboView, (value) => rememberView(VIEW_KEYS.combo, value));
const dealsShelf = computed(() => shelves.value.find((shelf) => shelf.id === "sale")?.items ?? []);
const dealSaving = computed(() => Math.max(0, ...dealsShelf.value.map(p => {
  const { price, oldPrice } = homeUnitDisplay(p);
  return discountPercent(price, oldPrice);
})));
// Products already on a shelf; the group-order banner suggests others.
const shelfProductIds = computed(() => shelves.value.flatMap((shelf) => shelf.items.map((item) => item.id)));
function loadHome() {
  void Promise.all([loadProducts(), loadCategories(), loadCombos()]);
}
onMounted(loadHome);
</script>
<template>
  <main id="storefront-view" ref="homeRoot" class="commerce-home" lang="vi" tabindex="-1">
    <div id="top" tabindex="-1"></div>
    <HeroBanner />
    <CategoryBar :loading="loading && !products.length" />
    <div v-if="error && !hasCatalogSnapshot" class="container commerce214-home-state">
      <EmptyState
        variant="error"
        heading-level="h2"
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
        heading-level="h2"
        title="Chưa có sản phẩm để giới thiệu"
        message="Danh mục đang được cập nhật. Bạn có thể tải lại hoặc quay lại sau ít phút."
        action-label="Tải lại"
        @action="loadHome"
      />
    </div>
    <template v-for="shelf in shelves" :key="shelf.id">
      <!-- DOP Deals: red band, bento of deal cards, then the order-wide voucher. -->
      <section
        v-if="shelf.id === 'sale' && (shelf.items.length || initialLoading || hasCatalogItems)"
        id="sale-shelf"
        class="section-block commerce-shelf home-deals"
        :class="{ 'is-grid': dealsView === 'grid' }"
        aria-labelledby="sale-heading"
      >
        <div class="container commerce-grid-rail" data-reveal>
          <template v-if="shelf.items.length || initialLoading">
            <div class="home-band-head">
              <div class="home-band-copy">
                <h2 id="sale-heading" class="section-heading">{{ shelf.title }}</h2>
                <p>{{ dealSaving > 0 ? `Giảm đến ${dealSaving}% hôm nay.` : 'Hàng đang giảm giá tại DOP Mart.' }}</p>
              </div>
              <div class="home-band-tools">
                <ShelfViewSwitch v-model="dealsView" label="Cách xem DOP Deals" />
                <button type="button" class="home-banner-button home-band-action" @click="actions.openCollection(shelf.title, shelf.mode)">
                  Xem tất cả <ArrowRight :size="16" aria-hidden="true" />
                </button>
              </div>
            </div>
            <!-- Grid: the shared picture cards, one size for every deal. -->
            <div
              v-if="dealsView === 'grid'"
              class="product-grid commerce-shelf-grid commerce-adaptive-grid commerce-adaptive-grid--home home-deals-tiles"
              :aria-busy="loading"
            >
              <ProductGrid
                :items="shelf.items"
                :loading="loading"
                :skeleton-count="shelf.limit"
                shelf-context="deals"
                smallest-unit
                @wish="actions.toggleWish"
              />
            </div>
            <!-- List: two wide cards, then the small ones (a swipe row on phones). -->
            <div v-if="dealsView === 'list'" class="product-grid home-deals-grid home-deals-grid--wide" :aria-busy="loading">
              <ProductGrid
                :items="shelf.items.slice(0, 2)"
                :loading="loading"
                :skeleton-count="2"
                shelf-context="deals"
                smallest-unit
                @wish="actions.toggleWish"
              />
            </div>
            <div v-if="dealsView === 'list' && (shelf.items.length > 2 || (loading && !shelf.items.length))" class="product-grid home-deals-grid home-deals-grid--small" :aria-busy="loading">
              <ProductGrid
                :items="shelf.items.slice(2)"
                :loading="loading"
                :skeleton-count="3"
                shelf-context="deals"
                smallest-unit
                @wish="actions.toggleWish"
              />
            </div>
          </template>
          <h2 v-else id="sale-heading" class="commerce27-sr-only">{{ shelf.title }}</h2>
          <DealsVoucherBar />
        </div>
      </section>
      <!-- DOP Combo: cream band, one row per combo with its items and price. -->
      <section
        v-else-if="shelf.id === 'combo' && (shelf.items.length || initialLoading)"
        id="combo-shelf"
        class="section-block commerce-shelf commerce-combo-shelf home-combos"
        :class="{ 'is-grid': comboView === 'grid' }"
        aria-labelledby="combo-heading"
      >
        <div class="container commerce-grid-rail" data-reveal>
          <div class="home-band-head home-combos-head">
            <div class="home-band-copy home-combos-copy">
              <h2 id="combo-heading" class="section-heading">{{ shelf.title }}</h2>
              <p>
                <strong>Combo ăn vặt, rẻ hơn mua lẻ.</strong>
                {{ comboSaving > 0 ? `Tiết kiệm đến ${comboSaving}%.` : 'Mua trọn bộ, tiết kiệm hơn mua lẻ.' }}
              </p>
            </div>
            <div class="home-band-tools">
              <ShelfViewSwitch v-model="comboView" label="Cách xem DOP Combo" />
              <button type="button" class="home-banner-button home-banner-button--primary home-band-action" @click="actions.openCollection(shelf.title, shelf.mode)">
                Xem combo <ArrowRight :size="16" aria-hidden="true" />
              </button>
            </div>
          </div>
          <!-- Grid: the shared combo cards with the large combined artwork. -->
          <div
            v-if="comboView === 'grid'"
            class="product-grid commerce-shelf-grid commerce-adaptive-grid commerce-adaptive-grid--home commerce-combo-grid commerce-adaptive-grid--combo"
            :aria-busy="loading"
          >
            <ProductGrid
              :items="shelf.items"
              :loading="loading"
              :skeleton-count="shelf.limit"
              shelf-context="combo"
              @wish="actions.toggleWish"
            />
            <!-- Takes whatever the last row leaves (a slim bar when the row is full). -->
            <button
              v-if="!loading && shelf.items.length"
              type="button"
              class="home-combo-more home-combo-more--grid"
              :style="{ '--combo-count': shelf.items.length }"
              @click="actions.openCollection(shelf.title, shelf.mode)"
            >
              <span>Xem tất cả combo</span>
              <ArrowRight :size="20" aria-hidden="true" />
            </button>
          </div>
          <div v-else class="product-grid home-combo-list" :aria-busy="loading">
            <ProductGrid
              :items="shelf.items"
              :loading="loading"
              :skeleton-count="shelf.limit"
              shelf-context="combo"
              @wish="actions.toggleWish"
            />
            <!-- Leads to every combo: fills the odd cell of the two-column layout, and closes the
                 three combos that phones show. -->
            <button
              v-if="!loading && (shelf.items.length % 2 === 1 || shelf.items.length > 3)"
              type="button"
              class="home-combo-more"
              :class="{ 'home-combo-more--fill': shelf.items.length % 2 === 1, 'home-combo-more--phone': shelf.items.length > 3 }"
              @click="actions.openCollection(shelf.title, shelf.mode)"
            >
              <span>Xem tất cả combo</span>
              <ArrowRight :size="20" aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>
      <section
        v-else-if="!['sale', 'combo'].includes(shelf.id) && (shelf.items.length || initialLoading)"
        :id="shelf.id + '-shelf'"
        class="section-block commerce-shelf"
        :aria-labelledby="shelf.id + '-heading'"
      >
        <div class="container commerce-grid-rail" data-reveal>
          <SectionHeader
            :title="shelf.title"
            compact
            :heading-id="shelf.id + '-heading'"
            action-label="Xem tất cả"
            @action="actions.openCollection(shelf.title, shelf.mode)"
          />
          <div
            class="product-grid commerce-shelf-grid commerce-adaptive-grid commerce-adaptive-grid--home"
            :aria-busy="loading"
          >
            <ProductGrid
              :items="shelf.items"
              :loading="loading"
              :skeleton-count="shelf.limit"
              :eager-count="shelves.find((item) => item.items.length)?.id === shelf.id ? 4 : 0"
              :shelf-context="shelf.id === 'new' ? 'new' : 'default'"
              smallest-unit
              :empty-action-label="'Khám phá sản phẩm'"
              @empty-action="actions.openCollection(shelf.title, shelf.mode)"
              @wish="actions.toggleWish"
            />
          </div>
        </div>
      </section>
      <!-- Group ordering is the main reason to pick DOP, so it follows the first shelf. -->
      <GroupOrderBanner v-if="shelf.id === 'new' && (hasCatalogItems || initialLoading)" :exclude-ids="shelfProductIds" smallest-unit />
    </template>
    <section v-if="!hasCatalogItems && !initialLoading && !showEmptyCatalog" class="section-block home-voucher-fallback">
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
        smallest-unit
        clearable
        @clear="clearViewed"
      />
    </div>
  </main>
</template>

<style scoped>
:deep([data-reveal]) {
  transition: opacity 250ms var(--ease-out), transform 250ms var(--ease-out);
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
#storefront-view > .home-voucher-fallback {
  max-width: var(--container-max-width);
  margin-inline: auto;
  padding-inline: var(--commerce-page-gutter);
}
@media (prefers-reduced-motion: reduce) {
  :deep([data-reveal]),
  :deep([data-reveal][data-reveal-state="hidden"]),
  :deep([data-reveal][data-reveal-state="visible"]) {
    opacity: 1;
    transform: none;
    transition: none;
  }
}
</style>
