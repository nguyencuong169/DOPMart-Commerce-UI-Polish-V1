<script setup lang="ts">
import { computed, nextTick, onMounted, onBeforeUnmount, provide, ref, watch } from "vue";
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
  combosError,
  combosLoading,
  homeComboPurchaseReason,
  homeComboCartRevision,
  loading,
  error,
  initialLoading,
  hasCatalogSnapshot,
} from "../stores/catalog";
import { discovery, clearViewed } from "../stores/discovery";
import { commerce } from "../stores/commerce";
import { recommendations, resolveRecent } from "../utils/recommendations";
import DiscoveryShelf from "../components/common/DiscoveryShelf.vue";
import { actions, personalCartStatus, queueCartRefresh, retryPersonalCart } from "../runtime/storefront";
import { connected, busy as customerBusy } from "../services/customer";
import { shoppingForGroup, homeGroupCatalogConflicts, homeGroupPurchaseBasket, homeGroupObservations, groupFresh, groupCartLines, canShopForGroup, shoppingGroupCode, refreshGroup } from "../stores/groupShopping";
import ProductGrid from "../components/ProductGrid.vue";
import HeroBanner from "../components/home/HeroBanner.vue";
import CategoryBar from "../components/home/CategoryBar.vue";
import HomeMoodBlock from "../components/home/HomeMoodBlock.vue";
import HomeCommunity from "../components/home/HomeCommunity.vue";
import DealsVoucherBar from "../components/home/DealsVoucherBar.vue";
import GroupOrderBanner from "../components/home/GroupOrderBanner.vue";
import DopAsyncButton from "../components/common/DopAsyncButton.vue";
import EmptyState from "../components/common/EmptyState.vue";
import SectionHeader from "../components/common/SectionHeader.vue";
import { RouterLink } from "vue-router";
import { ArrowRight, LoaderCircle } from "@lucide/vue";
import { comboDealsOf, maxComboSaving } from "../utils/promoSpotlight";
import { homeUnitDisplay, smallestHomeUnit } from "../utils/homeSaleUnit";
import { stockLimit } from "../utils/guestCart";
import { groupHomePurchasePlan } from "../utils/productPurchase";
import { discountPercent } from "../utils/discountPercent";
import { bestShelfPresentation, deepestDiscountFirst, newestFirst } from "../utils/homeShelfOrder";
import { matchesCatalogSource } from "../utils/v1SellerDisplay";
const HOME_SHELF_LIMIT = 6;
const HOME_COMBO_LIMIT = 5;
const HOME_DEALS_LIMIT = 6;
const homeRoot = ref<HTMLElement | null>(null);
const v1Home = __STOREFRONT_DESIGN__ === "v1";
// Keep the storefront-wide card contract unchanged outside this page.
if(v1Home) provide("home-catalog-purchase-reason",computed(()=>error.value ? "Chưa cập nhật được sản phẩm" : loading.value ? "Đang cập nhật sản phẩm" : ""));
useScrollReveal(homeRoot);
useHomeVisibleCardRows(homeRoot);
const recent = computed(() => resolveRecent(products, discovery.viewed, "", HOME_SHELF_LIMIT));
const hasCatalogItems = computed(() => products.length > 0);
const retrying = ref<"products" | "both" | null>(null);
const bothUnavailable = computed(() =>
  !hasCatalogItems.value && !categories.length && Boolean(error.value && categoriesError.value),
);
// Keep the Mood slot below group ordering while V1 catalog data loads.
const moodPending = computed(() => v1Home && !hasCatalogSnapshot.value && !error.value && !retrying.value);
const showEmptyCatalog = computed(
  () => (!v1Home || hasCatalogSnapshot.value) && !loading.value && !initialLoading.value && !error.value && !hasCatalogItems.value,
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
  // DOP-branded shelves showcase DOP items; linked-store products retain their dedicated marketplace and catalogue.
  const ordinary = products.filter((p) => p.category !== "combo" && (!v1Home || matchesCatalogSource(p, "dop")));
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
const newShelf = computed(() => shelves.value.find(shelf => shelf.id === "new"));
const saleShelf = computed(() => shelves.value.find(shelf => shelf.id === "sale"));
const secondaryShelves = computed(() => shelves.value.filter(shelf => !["new", "sale", "combo"].includes(shelf.id)));
const comboReviewReason=computed(()=>!v1Home || combosLoading.value ? '' :
  combosError.value ? 'Chưa cập nhật được thành phần combo' :
  comboShelf.value?.items.map(homeComboPurchaseReason).find(Boolean) || '');
function retryComboSnapshot() {
  if(combosLoading.value)return;
  const task = Promise.all([refreshProducts(),loadCombos(true)]);
  if (v1Home && !refreshTask) trackHomeRefresh(task);
}
// Same rounding as the card badge, and sold-out combos never drive the headline.
const catalogHeadlineUnverified = computed(() => v1Home && (loading.value || !!error.value || !hasCatalogSnapshot.value));
const groupOfferCanAdd=(p:(typeof products)[number])=>!v1Home||!shoppingForGroup.value||
  (canShopForGroup.value&&groupHomePurchasePlan(p,groupCartLines.value,homeGroupObservations.value,1,smallestHomeUnit(p),homeGroupPurchaseBasket.value).canAdd);
const comboSaving = computed(() => catalogHeadlineUnverified.value ? 0 : maxComboSaving(comboDealsOf(
  v1Home ? (comboShelf.value?.items ?? []).filter(p => !homeComboPurchaseReason(p) && stockLimit(p) > 0 && groupOfferCanAdd(p)) : products,
)));
const comboHeadlineUnverified = computed(() => v1Home && (catalogHeadlineUnverified.value ||
  (comboShelf.value?.items.length ?? 0) > 0 && !comboShelf.value?.items.some(p => !homeComboPurchaseReason(p))));
const dealsShelf = computed(() => shelves.value.find((shelf) => shelf.id === "sale")?.items ?? []);
const dealSaving = computed(() => catalogHeadlineUnverified.value ? 0 : Math.max(0, ...dealsShelf.value.filter(p => !v1Home || (p.partnerStore?.isOpenNow !== false && stockLimit(p, smallestHomeUnit(p)?.multiplier ?? 1) > 0 && groupOfferCanAdd(p))).map(p => {
  const { price, oldPrice } = homeUnitDisplay(p);
  return discountPercent(price, oldPrice);
})));
function loadHome() {
  const task = Promise.all([loadProducts(), loadCategories(), loadCombos()]);
  if (v1Home) trackHomeRefresh(task);
}
let refreshTimer: ReturnType<typeof setInterval> | undefined;
let refreshTask: Promise<unknown> | undefined;
let alive = true;
let refreshQueued = false;
let refreshScheduled = false;
let groupReconcileQueued=false;
function trackHomeRefresh(task: Promise<unknown>) {
  refreshTask = task.finally(() => { refreshTask = undefined; drainHomeRefresh(); });
}
function drainHomeRefresh() {
  if (!alive || document.hidden || refreshTask || retrying.value || !refreshQueued || refreshScheduled) return;
  // Same-turn focus/online/visibility bursts are one request. An invalidation
  // arriving after that request starts must get one trailing authoritative read.
  refreshScheduled = true;
  queueMicrotask(() => {
    refreshScheduled = false;
    if (!alive || document.hidden || refreshTask || retrying.value || !refreshQueued) return;
    refreshQueued = false;
    const code=groupReconcileQueued ? shoppingGroupCode.value : '';
    groupReconcileQueued=false;
    trackHomeRefresh(Promise.all([refreshProducts(), loadCategories(true), loadCombos(true), ...(code?[refreshGroup(code)]:[])]));
  });
}
function refreshVisibleHome() {
  if(!v1Home || !alive || document.hidden) return;
  if(personalCartStatus.value!=='loading')queueCartRefresh();
  refreshQueued = true;
  drainHomeRefresh();
}
// A cart SSE can already know a new combo price while Home still holds the
// old definition. Lock purchases via homeComboPurchaseReason until the
// independent snapshots agree. Queue a single read (also on a hidden tab's
// next visibility event), without refreshing the cart again.
if(v1Home) watch(homeComboCartRevision,()=>{
  refreshQueued=true;
  drainHomeRefresh();
});
// A changed observed group/catalog conflict triggers one coalesced read. An
// unchanged conflict remains a safe lock, not a refresh loop.
if(v1Home)watch(homeGroupCatalogConflicts, conflict=>{
  if(!conflict)return;
  groupReconcileQueued=true;
  refreshQueued=true;
  drainHomeRefresh();
},{immediate:true});
onMounted(()=>{
  loadHome();
  if(!v1Home)return;
  window.addEventListener("focus",refreshVisibleHome);
  window.addEventListener("online",refreshVisibleHome);
  document.addEventListener("visibilitychange",refreshVisibleHome);
  refreshTimer=setInterval(refreshVisibleHome,25_000);
});
onBeforeUnmount(()=>{
  alive=false;
  if(refreshTimer!==undefined)clearInterval(refreshTimer);
  window.removeEventListener("focus",refreshVisibleHome);
  window.removeEventListener("online",refreshVisibleHome);
  document.removeEventListener("visibilitychange",refreshVisibleHome);
});
async function retryHome() {
  if (retrying.value || loading.value) return;
  retrying.value = bothUnavailable.value ? "both" : "products";
  try {
    // A successful empty list can still be cached when the user requests a reload.
    await Promise.all([refreshProducts(), retrying.value === "both" && loadCategories(true)]);
  } finally {
    retrying.value = null;
    drainHomeRefresh();
  }
  await nextTick();
  if (document.activeElement !== document.body) return;
  const target = homeRoot.value?.querySelector<HTMLElement>(
    ".commerce214-home-state button, #categories-bar .commerce27-state button, .commerce-shelf a[href]",
  );
  target?.focus();
}
const historyNotice = ref('');
async function clearHomeViewed() {
  clearViewed();
  historyNotice.value = 'Đã xóa lịch sử xem.';
  await nextTick();
  // The section containing the active clear button disappears. Give keyboard
  // focus a stable destination on this screen, never the document body.
  if (document.activeElement === document.body) homeRoot.value?.focus({preventScroll:true});
}
</script>
<template>
  <main id="storefront-view" ref="homeRoot" class="commerce-home" lang="vi" tabindex="-1">
    <div id="top" tabindex="-1"></div>
    <HeroBanner />
    <CategoryBar v-if="!bothUnavailable && retrying !== 'both'" />
    <div v-if="v1Home && connected && !shoppingForGroup && (personalCartStatus==='stale' || personalCartStatus==='error')" class="container" data-home-cart-status>
      <p class="commerce214-stale" role="status">
        Chưa xác nhận được giỏ hàng cá nhân.
        <DopAsyncButton
          variant="ghost"
          icon="refresh"
          lock-width
          live
          class="purchase-text-link"
          :phase="customerBusy ? 'checking' : 'retry'"
          :phase-labels="{ checking: 'Đang tải lại…', retry: 'Thử lại giỏ hàng' }"
          :label="customerBusy ? 'Đang tải lại…' : 'Thử lại giỏ hàng'"
          :disabled="customerBusy"
          @click="retryPersonalCart"
        />
      </p>
    </div>
    <div v-if="v1Home && shoppingForGroup && groupFresh && (homeGroupPurchaseBasket.invalid || homeGroupPurchaseBasket.conflicts)" class="container" data-home-group-purchase-status>
      <p class="commerce214-stale" role="status">
        Giỏ nhóm có món cần kiểm tra. Bạn vẫn có thể giảm hoặc xóa món.
        <RouterLink :to="{name:'group-order',params:{code:shoppingGroupCode}}" class="purchase-text-link">Kiểm tra giỏ nhóm</RouterLink>
      </p>
    </div>
    <HomeMoodBlock v-if="!v1Home && (hasCatalogItems || moodPending)" :catalog-pending="moodPending" @shown-products="moodShownIds = $event" />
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
        <DopAsyncButton
          variant="ghost"
          icon="refresh"
          lock-width
          live
          class="btn-ghost purchase-text-link"
          :phase="retrying ? 'checking' : 'retry'"
          :phase-labels="{ checking: 'Đang tải lại…', retry: 'Thử lại' }"
          :label="retrying ? 'Đang tải lại…' : 'Thử lại'"
          :disabled="Boolean(retrying) || loading"
          @click="retryHome"
        />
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
    <!-- ═══ V1 Wireframe V2: Exact 6-Block Order from Mock Playground V2 ═══ -->
    <template v-if="v1Home">
      <!-- Block 3: Fast-Buy Shelf (#new-shelf) right below Hero + CategoryBar -->
      <section
        v-if="newShelf && (newShelf.items.length || (initialLoading && !retrying))"
        id="new-shelf"
        class="section-block commerce-shelf"
        aria-labelledby="new-heading"
      >
        <div class="container commerce-grid-rail" data-reveal>
          <SectionHeader
            :title="newShelf.title"
            compact
            heading-id="new-heading"
            action-label="Xem tất cả"
            @action="actions.openCollection(newShelf.title, newShelf.mode)"
          />
          <div
            class="product-grid commerce-shelf-grid commerce-adaptive-grid commerce-adaptive-grid--home"
            :aria-busy="loading"
          >
            <ProductGrid
              :items="newShelf.items"
              :loading="loading"
              :skeleton-count="newShelf.limit"
              :eager-count="4"
              shelf-context="new"
              smallest-unit
              empty-action-label="Khám phá sản phẩm"
              @empty-action="actions.openCollection(newShelf.title, newShelf.mode)"
              @wish="actions.toggleWish"
            />
          </div>
        </div>
      </section>

      <!-- Block 4: DOP Voucher + Gift stage (replacement in the same position). -->
      <DealsVoucherBar />

      <!-- Block 5a: DOP Deals (#sale-shelf) -->
      <section
        v-if="saleShelf && saleShelf.items.length"
        id="sale-shelf"
        class="section-block commerce-shelf home-deals"
        aria-labelledby="sale-heading"
      >
        <div class="container commerce-grid-rail" data-reveal>
          <div class="home-band-head">
            <div class="home-band-copy">
              <h2 id="sale-heading" class="section-heading">{{ saleShelf.title }}</h2>
              <p>{{ catalogHeadlineUnverified ? 'Đang xác minh ưu đãi tại DOP Mart.' : dealSaving > 0 ? `Giảm đến ${dealSaving}% hôm nay.` : 'Hàng đang giảm giá tại DOP Mart.' }}</p>
            </div>
            <div class="home-band-tools">
              <button type="button" class="btn-ghost inline-link home-band-link" @click="actions.openCollection(saleShelf.title, saleShelf.mode)">
                Xem tất cả <ArrowRight :size="18" aria-hidden="true" />
              </button>
            </div>
          </div>
          <div
            class="product-grid commerce-shelf-grid commerce-adaptive-grid commerce-adaptive-grid--home home-deals-tiles"
            :aria-busy="loading"
          >
            <ProductGrid
              :items="saleShelf.items"
              :loading="loading"
              :skeleton-count="saleShelf.limit"
              shelf-context="deals"
              smallest-unit
              @wish="actions.toggleWish"
            />
          </div>
        </div>
      </section>

      <!-- Block 5b: DOP Combo (#combo-shelf) paired right after Deals -->
      <p v-if="comboReviewReason && comboShelf?.items.length" class="container commerce214-stale" role="status">
        {{ comboReviewReason }}.
        <DopAsyncButton
          variant="ghost"
          icon="refresh"
          lock-width
          live
          class="purchase-text-link"
          :phase="combosLoading ? 'checking' : 'retry'"
          :phase-labels="{ checking: 'Đang tải lại…', retry: 'Thử lại' }"
          :label="combosLoading ? 'Đang tải lại…' : 'Thử lại'"
          :disabled="combosLoading"
          @click="retryComboSnapshot"
        />
      </p>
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
                {{ comboHeadlineUnverified ? 'Đang xác minh ưu đãi combo.' : comboSaving > 0 ? `Tiết kiệm đến ${comboSaving}%.` : 'Chọn trọn bộ món yêu thích.' }}
              </p>
            </div>
            <div class="home-band-tools">
              <button type="button" class="btn-ghost inline-link home-band-link" @click="actions.openCollection(comboShelf.title, comboShelf.mode)">
                Xem tất cả <ArrowRight :size="18" aria-hidden="true" />
              </button>
            </div>
          </div>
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

      <!-- Block 6: Group Order Banner (Single Mid-Page Campaign Accent) -->
      <GroupOrderBanner :exclude-ids="groupExcludeIds" smallest-unit @shown-products="groupShownIds = $event" />

      <!-- Block 7: Compact DOP Mood (Moved Below Group Order) -->
      <HomeMoodBlock v-if="hasCatalogItems || moodPending" :catalog-pending="moodPending" @shown-products="moodShownIds = $event" />

      <!-- Secondary Editorial Shelves (Best Seller / Personal) -->
      <template v-for="shelf in secondaryShelves" :key="shelf.id">
      <section
        v-if="shelf.items.length"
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
              shelf-context="default"
              smallest-unit
              empty-action-label="Khám phá sản phẩm"
              @empty-action="actions.openCollection(shelf.title, shelf.mode)"
              @wish="actions.toggleWish"
            />
          </div>
        </div>
      </section>
      </template>

      <p class="commerce27-sr-only" role="status">{{ historyNotice }}</p>
      <!-- Block 8: two independent community sections; Connect needs its full rail. -->
      <HomeCommunity section="market" @shown-products="marketShownIds = $event" />
      <HomeCommunity section="classifieds" />

      <div v-if="recent.length" class="container commerce28-home-recent" data-reveal>
        <DiscoveryShelf
          :items="recent"
          title="Đã xem gần đây"
          description=""
          kind="recent"
          smallest-unit
          home-swipe
          clearable
          @clear="clearHomeViewed"
        />
      </div>
    </template>

    <!-- V2 / V3: retain existing layout and behavior. -->
    <template v-else>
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
                <p>{{ catalogHeadlineUnverified ? 'Đang xác minh ưu đãi tại DOP Mart.' : dealSaving > 0 ? `Giảm đến ${dealSaving}% hôm nay.` : 'Hàng đang giảm giá tại DOP Mart.' }}</p>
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
        <DealsVoucherBar v-if="shelf.id === 'sale' && (hasCatalogItems || v1Home)" />
        <!-- Group ordering is the main reason to pick DOP, so it follows the first shelf. -->
        <GroupOrderBanner v-if="shelf.id === 'new' && (hasCatalogItems || v1Home)" :exclude-ids="groupExcludeIds" smallest-unit @shown-products="groupShownIds = $event" />
        <!-- Community discovery is woven into the shopping journey rather than one
             combined footer panel. Each feature owns its own title, filters and CTA. -->
        <HomeCommunity v-if="shelf.id === 'new'" section="market" @shown-products="marketShownIds = $event" />
        <HomeCommunity v-if="shelf.id === 'sale'" section="classifieds" />
      </template>
      <section v-if="!v1Home && !hasCatalogItems && error && !retrying" class="section-block home-voucher-fallback">
        <div class="container">
          <RouterLink to="/deals" class="btn-secondary home-banner-link">
            Voucher DOP <ArrowRight :size="16" aria-hidden="true" />
          </RouterLink>
        </div>
      </section>
      <p class="commerce27-sr-only" role="status">{{ historyNotice }}</p>
      <p v-if="comboReviewReason && comboShelf?.items.length" class="container commerce214-stale" role="status">
        {{ comboReviewReason }}.
        <DopAsyncButton
          variant="ghost"
          icon="refresh"
          lock-width
          live
          class="purchase-text-link"
          :phase="combosLoading ? 'checking' : 'retry'"
          :phase-labels="{ checking: 'Đang tải lại…', retry: 'Thử lại' }"
          :label="combosLoading ? 'Đang tải lại…' : 'Thử lại'"
          :disabled="combosLoading"
          @click="retryComboSnapshot"
        />
      </p>
      <div v-if="recent.length" class="container commerce28-home-recent" data-reveal>
        <DiscoveryShelf
          :items="recent"
          title="Đã xem gần đây"
          description=""
          kind="recent"
          smallest-unit
          clearable
          @clear="clearHomeViewed"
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
                {{ comboHeadlineUnverified ? 'Đang xác minh ưu đãi combo.' : comboSaving > 0 ? `Tiết kiệm đến ${comboSaving}%.` : 'Chọn trọn bộ món yêu thích.' }}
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
    </template>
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
