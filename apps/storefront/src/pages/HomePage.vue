<script setup lang="ts">
import { computed, nextTick, provide, ref } from "vue";
import { RouterLink } from "vue-router";
import { ArrowRight, LoaderCircle } from "@lucide/vue";
import { useHomeVisibleCardRows } from "../composables/useHomeVisibleCardRows";
import { useScrollReveal } from "../composables/useScrollReveal";
import { useHomeShelves } from "../composables/useHomeShelves";
import { useHomeRefresh } from "../composables/useHomeRefresh";
import {
  combosLoading,
  loading,
  error,
  initialLoading,
  hasCatalogSnapshot,
} from "../stores/catalog";
import { clearViewed } from "../stores/discovery";
import { actions, personalCartStatus, retryPersonalCart } from "../runtime/storefront";
import { connected, busy as customerBusy } from "../services/customer";
import {
  shoppingForGroup,
  homeGroupPurchaseBasket,
  groupFresh,
  shoppingGroupCode,
} from "../stores/groupShopping";
import DiscoveryShelf from "../components/common/DiscoveryShelf.vue";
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

const homeRoot = ref<HTMLElement | null>(null);
const v1Home = __STOREFRONT_DESIGN__ === "v1";

// Keep the storefront-wide card contract unchanged outside this page.
if (v1Home) {
  provide(
    "home-catalog-purchase-reason",
    computed(() =>
      error.value
        ? "Chưa cập nhật được sản phẩm"
        : loading.value
          ? "Đang cập nhật sản phẩm"
          : "",
    ),
  );
}

useScrollReveal(homeRoot);
useHomeVisibleCardRows(homeRoot);

// Earlier blocks report currently displayed products; personal suggestions depend on them.
const moodShownIds = ref<string[]>([]);
const groupShownIds = ref<string[]>([]);
const marketShownIds = ref<readonly string[]>([]);

const {
  recent,
  hasCatalogItems,
  groupExcludeIds,
  shelves,
  comboShelf,
  newShelf,
  saleShelf,
  secondaryShelves,
  comboReviewReason,
  catalogHeadlineUnverified,
  comboSaving,
  comboHeadlineUnverified,
  dealSaving,
} = useHomeShelves({ v1Home, moodShownIds, groupShownIds, marketShownIds });

const { retrying, bothUnavailable, retryComboSnapshot, retryHome } = useHomeRefresh({
  v1Home,
  homeRoot,
  hasCatalogItems,
});

// Keep the Mood slot below group ordering while V1 catalog data loads.
const moodPending = computed(
  () => v1Home && !hasCatalogSnapshot.value && !error.value && !retrying.value,
);
const showEmptyCatalog = computed(
  () =>
    (!v1Home || hasCatalogSnapshot.value) &&
    !loading.value &&
    !initialLoading.value &&
    !error.value &&
    !hasCatalogItems.value,
);
const firstPopulatedShelfId = computed(
  () => shelves.value.find((item) => item.items.length)?.id ?? null,
);

const historyNotice = ref("");
async function clearHomeViewed() {
  clearViewed();
  historyNotice.value = "Đã xóa lịch sử xem.";
  await nextTick();
  // The section containing the active clear button disappears. Give keyboard
  // focus a stable destination on this screen, never the document body.
  if (document.activeElement === document.body) homeRoot.value?.focus({ preventScroll: true });
}
const retryCartPhaseLabels = { checking: 'Đang tải lại…', retry: 'Thử lại giỏ hàng' };
const retryPhaseLabels = { checking: 'Đang tải lại…', retry: 'Thử lại' };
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
          :phase-labels="retryCartPhaseLabels"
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
          :phase-labels="retryPhaseLabels"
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
          :phase-labels="retryPhaseLabels"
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
                :eager-count="firstPopulatedShelfId === shelf.id ? 4 : 0"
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
          :phase-labels="retryPhaseLabels"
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
  transition: opacity var(--motion-normal) var(--ease-out), transform var(--motion-normal) var(--ease-out);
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
