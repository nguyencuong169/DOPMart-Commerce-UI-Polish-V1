<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from "vue";
import { useHomeVisibleCardRows } from "../composables/useHomeVisibleCardRows";
import { useScrollReveal } from "../composables/useScrollReveal";
import {
  products,
  loadProducts,
  refreshProducts,
  categories,
  categoriesError,
  loadCategories,
  loadCombos,
  loading,
  error,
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
import HomeMoodBlock from "../components/home/HomeMoodBlock.vue";
import HomeCommunity from "../components/home/HomeCommunity.vue";
import DealsVoucherBar from "../components/home/DealsVoucherBar.vue";
import GroupOrderBanner from "../components/home/GroupOrderBanner.vue";
import EmptyState from "../components/common/EmptyState.vue";
import SectionHeader from "../components/common/SectionHeader.vue";
import { RouterLink } from "vue-router";
import { ArrowRight, LoaderCircle } from "@lucide/vue";
import { comboDealsOf, maxComboSaving } from "../utils/promoSpotlight";
import { homeUnitDisplay } from "../utils/homeSaleUnit";
import { discountPercent } from "../utils/discountPercent";
import { bestShelfPresentation, deepestDiscountFirst, newestFirst } from "../utils/homeShelfOrder";
const HOME_SHELF_LIMIT = 6;
const HOME_COMBO_LIMIT = 5;
const HOME_DEALS_LIMIT = 6;
const homeRoot = ref<HTMLElement | null>(null);
useScrollReveal(homeRoot);
useHomeVisibleCardRows(homeRoot);
const recent = computed(() => resolveRecent(products, discovery.viewed, "", HOME_SHELF_LIMIT));
const hasCatalogItems = computed(() => products.length > 0);
const retrying = ref<"products" | "both" | null>(null);
const bothUnavailable = computed(() =>
  !hasCatalogItems.value && !categories.length && Boolean(error.value && categoriesError.value),
);
const showEmptyCatalog = computed(
  () => !loading.value && !initialLoading.value && !error.value && !hasCatalogItems.value,
);
// The earlier blocks report real currently displayed products. Personal
// suggestions depend on them, never the other way around (avoids a changing
// recommendation list making group/market rotate indefinitely).
const moodShownIds = ref<string[]>([]);
const groupShownIds = ref<string[]>([]);
const marketShownIds = ref<readonly string[]>([]);
const personalized = computed(
  () =>
    discovery.viewed.length > 0 ||
    commerce.wishlist.length > 0 ||
    commerce.cart.length > 0,
);
// Managed combo offers and ordinary SKUs use the same catalog API.
const comboItems = computed(() =>
  products.filter((p) => p.category === "combo"),
);
function isDiscounted(product: Pick<(typeof products)[number], "price" | "oldPrice">) {
  return product.oldPrice != null && product.oldPrice > product.price;
}
const editorialShelves = computed(() => {
  const ordinary = products.filter((p) => p.category !== "combo");
  const deals = ordinary.filter((p) => (p.homeShelf === "sale" || p.homeShelf === undefined) && isDiscounted(homeUnitDisplay(p)))
    .sort((a, b) => deepestDiscountFirst(homeUnitDisplay(a), homeUnitDisplay(b)));
  const dealIds = new Set(deals.map(p=>p.id));
  const fresh = ordinary.filter((p) => p.homeShelf === "new" ||
    (p.homeShelf === undefined && p.isNew)).filter((p) => !dealIds.has(p.id)).sort(newestFirst);
  const best = ordinary.filter((p) => p.homeShelf === "best" && !dealIds.has(p.id))
    .sort((a,b)=>(a.bestSellerRank ?? Infinity)-(b.bestSellerRank ?? Infinity));
  return [
    { id: "new", mode: "new", title: "DOP New", items: fresh },
    { id: "sale", mode: "sale", title: "DOP Deals", items: deals },
    { id: "combo", mode: "combo", title: "DOP Combo", items: comboItems.value },
    { id: "best", mode: "best", title: "DOP Best Seller", items: best },
  ].map((shelf) => {
    const limit = shelf.id === "combo" ? HOME_COMBO_LIMIT : shelf.id === "sale" ? HOME_DEALS_LIMIT : HOME_SHELF_LIMIT;
    const items = shelf.items.slice(0, limit);
    // The API fills unused bestseller slots; the real salesRank is distinct
    // from the synthetic shelf rank. Label a mixed/default shelf as suggestions.
    const presentation = shelf.id === "best" ? bestShelfPresentation(items) : undefined;
    return { ...shelf, limit, items, ...(presentation ?? {}) };
  });
});
// Group suggestions are independently ranked from editorial + contextual
// previews; personal suggestions can then exclude the actual result.
const groupExcludeIds = computed(() => [...new Set([
  ...editorialShelves.value.flatMap(shelf => shelf.items.map(item => item.id)),
  ...moodShownIds.value, ...marketShownIds.value,
])]);
// Recommendations add something different rather than repeat the shelves above.
const shelves = computed(() => {
  if (!personalized.value) return editorialShelves.value;
  const items = recommendations(products.filter((p) => p.category !== "combo"), {
    mode: "personal",
    viewed: discovery.viewed,
    wishlist: commerce.wishlist,
    cart: commerce.cart,
    exclude: [...new Set([...groupExcludeIds.value, ...groupShownIds.value])],
    limit: HOME_SHELF_LIMIT,
  });
  return items.length
    ? [...editorialShelves.value, { id: "personal", mode: "all", title: "Gợi ý cho bạn", items, limit: HOME_SHELF_LIMIT }]
    : editorialShelves.value;
});
const comboShelf = computed(() => shelves.value.find(shelf => shelf.id === "combo"));
// Same rounding as the card badge, and sold-out combos never drive the headline.
const comboSaving = computed(() => maxComboSaving(comboDealsOf(products)));
const dealsShelf = computed(() => shelves.value.find((shelf) => shelf.id === "sale")?.items ?? []);
const dealSaving = computed(() => Math.max(0, ...dealsShelf.value.map(p => {
  const { price, oldPrice } = homeUnitDisplay(p);
  return discountPercent(price, oldPrice);
})));
function loadHome() {
  void Promise.all([loadProducts(), loadCategories(), loadCombos()]);
}
async function retryHome() {
  if (retrying.value || loading.value) return;
  retrying.value = bothUnavailable.value ? "both" : "products";
  try {
    // A successful empty list can still be cached when the user requests a reload.
    await Promise.all([refreshProducts(), retrying.value === "both" && loadCategories()]);
  } finally {
    retrying.value = null;
  }
  await nextTick();
  if (document.activeElement !== document.body) return;
  const target = homeRoot.value?.querySelector<HTMLElement>(
    ".commerce214-home-state button, #categories-bar .commerce27-state button, .commerce-shelf a[href]",
  );
  target?.focus();
}
onMounted(loadHome);
</script>
<template>
  <main id="storefront-view" ref="homeRoot" class="commerce-home" lang="vi" tabindex="-1">
    <div id="top" tabindex="-1"></div>
    <HeroBanner />
    <CategoryBar v-if="!bothUnavailable && retrying !== 'both'" />
    <HomeMoodBlock v-if="hasCatalogItems" @shown-products="moodShownIds = $event" />
    <div v-if="retrying" class="container commerce214-home-state" role="status">
      <p class="home-retry-progress">
        <LoaderCircle class="commerce214-spinner" :size="18" aria-hidden="true" />
        {{ retrying === 'both' ? 'Đang tải lại danh mục và sản phẩm…' : 'Đang tải lại sản phẩm…' }}
      </p>
    </div>
    <div v-else-if="error && !hasCatalogItems" class="container commerce214-home-state">
      <EmptyState
        variant="error"
        compact
        heading-level="h2"
        :title="bothUnavailable ? 'Chưa tải được danh mục và sản phẩm' : 'Chưa tải được sản phẩm'"
        message="Kiểm tra kết nối và thử lại."
        action-label="Thử lại"
        @action="retryHome"
      />
    </div>
    <div v-else-if="error" class="container commerce214-home-state">
      <p class="commerce214-stale" role="status">
        Chưa cập nhật được sản phẩm. Bạn đang xem danh sách đã tải trước đó.
        <button type="button" class="btn-ghost purchase-text-link" @click="retryHome">Thử lại</button>
      </p>
    </div>
    <div v-else-if="showEmptyCatalog" class="container commerce214-home-state">
      <EmptyState
        compact
        heading-level="h2"
        title="Chưa có sản phẩm để giới thiệu"
        message="Danh mục đang được cập nhật. Bạn có thể tải lại hoặc quay lại sau ít phút."
        action-label="Tải lại"
        @action="retryHome"
      />
    </div>
    <template v-for="shelf in shelves" :key="shelf.id">
      <!-- Discounted products; the voucher is a separate band between shelves. -->
      <section
        v-if="shelf.id === 'sale' && shelf.items.length"
        id="sale-shelf"
        class="section-block commerce-shelf home-deals"
        aria-labelledby="sale-heading"
      >
        <div class="container commerce-grid-rail" data-reveal>
          <div class="home-band-head">
            <div class="home-band-copy">
              <h2 id="sale-heading" class="section-heading">{{ shelf.title }}</h2>
              <p>{{ dealSaving > 0 ? `Giảm đến ${dealSaving}% hôm nay.` : 'Hàng đang giảm giá tại DOP Mart.' }}</p>
            </div>
            <div class="home-band-tools">
              <button type="button" class="btn-ghost inline-link home-band-link" @click="actions.openCollection(shelf.title, shelf.mode)">
                Xem tất cả <ArrowRight :size="18" aria-hidden="true" />
              </button>
            </div>
          </div>
          <!-- The shared picture cards, one size for every deal. Like the other
               home previews it shows whole rows; "Xem tất cả" opens every offer. -->
          <div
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
        </div>
      </section>
      <section
        v-else-if="!['sale', 'combo'].includes(shelf.id) && (shelf.items.length || (shelf.id === 'new' && initialLoading && !retrying))"
        :id="shelf.id + '-shelf'"
        class="section-block commerce-shelf"
        :aria-labelledby="shelf.id + '-heading'"
      >
        <div class="container commerce-grid-rail" data-reveal>
          <SectionHeader
            :title="shelf.title"
            compact
            :heading-id="shelf.id + '-heading'"
            :action-label="shelf.id === 'personal' ? undefined : 'Xem tất cả'"
            @action="actions.openCollection(shelf.title, shelf.mode)"
          >
            <template v-if="'kicker' in shelf && shelf.kicker" #before-title>
              <span class="home-shelf-kicker">{{ shelf.kicker }}</span>
            </template>
          </SectionHeader>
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
      <DealsVoucherBar v-if="shelf.id === 'sale' && hasCatalogItems" />
      <!-- Group ordering is the main reason to pick DOP, so it follows the first shelf. -->
      <GroupOrderBanner v-if="shelf.id === 'new' && hasCatalogItems" :exclude-ids="groupExcludeIds" smallest-unit @shown-products="groupShownIds = $event" />
      <!-- Community discovery is woven into the shopping journey rather than one
           combined footer panel. Each feature owns its own title, filters and CTA. -->
      <HomeCommunity v-if="shelf.id === 'new'" section="market" @shown-products="marketShownIds = $event" />
      <HomeCommunity v-if="shelf.id === 'sale'" section="classifieds" />
    </template>
    <section v-if="!hasCatalogItems && error && !retrying" class="section-block home-voucher-fallback">
      <div class="container">
        <RouterLink to="/deals" class="btn-secondary home-banner-link">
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
    <!-- DOP Combo: one link in the section header, no filler tiles. -->
    <section
      v-if="comboShelf?.items.length"
      id="combo-shelf"
      class="section-block commerce-shelf commerce-combo-shelf home-combos"
      :data-single-combo="!loading && comboShelf.items.length === 1 || undefined"
      aria-labelledby="combo-heading"
    >
      <div class="container commerce-grid-rail" data-reveal>
        <div class="home-band-head home-combos-head">
          <div class="home-band-copy home-combos-copy">
            <h2 id="combo-heading" class="section-heading">{{ comboShelf.title }}</h2>
            <p>
              <strong>{{ comboSaving > 0 ? 'Combo ăn vặt, rẻ hơn mua lẻ.' : 'Phối món theo combo.' }}</strong>
              {{ comboSaving > 0 ? `Tiết kiệm đến ${comboSaving}%.` : 'Chọn trọn bộ món yêu thích.' }}
            </p>
          </div>
          <div class="home-band-tools">
            <button type="button" class="btn-ghost inline-link home-band-link" @click="actions.openCollection(comboShelf.title, comboShelf.mode)">
              Xem tất cả <ArrowRight :size="18" aria-hidden="true" />
            </button>
          </div>
        </div>
        <!-- The shared combo cards with the large combined artwork. -->
        <div
          class="product-grid commerce-shelf-grid commerce-adaptive-grid commerce-adaptive-grid--home commerce-combo-grid commerce-adaptive-grid--combo"
          :aria-busy="loading"
        >
          <ProductGrid
            :items="comboShelf.items"
            :loading="loading"
            :skeleton-count="comboShelf.limit"
            shelf-context="combo"
            @wish="actions.toggleWish"
          />
        </div>
      </div>
    </section>
  </main>
</template>

<style scoped>
:deep([data-reveal]) {
  transition: opacity 250ms var(--ease-out), transform 250ms var(--ease-out);
}
:deep([data-reveal][data-reveal-state="hidden"]) {
  opacity: 0;
  transform: translate3d(0, var(--space-3), 0);
}
:deep([data-reveal][data-reveal-state="visible"]) {
  opacity: 1;
  transform: none;
}
:deep([data-reveal]:focus-within) {
  opacity: 1;
  transform: none;
}
.commerce-home :deep(.commerce29-state--compact .commerce29-state-copy) {
  display: grid;
  flex: 1 1 calc(var(--container-sm) / 2);
  grid-template-columns: auto 1fr;
  gap: var(--space-1) var(--space-3);
}
.commerce-home :deep(.commerce29-state--compact .commerce27-state-icon) {
  grid-row: span 2;
  width: var(--btn-height-sm);
  height: var(--btn-height-sm);
}
.home-retry-progress {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  min-height: calc(var(--btn-height-md) * 2);
  color: var(--text-primary);
  font-size: var(--text-sm);
}
#storefront-view > .home-voucher-fallback {
  text-align: center;
}
@media (max-width: 600px) {
  .commerce-home :deep(.commerce29-state--compact .commerce29-state-actions),
  .commerce-home :deep(.commerce29-state--compact .purchase-btn) {
    width: 100%;
  }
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
