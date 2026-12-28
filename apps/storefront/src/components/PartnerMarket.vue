<script setup lang="ts">
import { cardSellerLabel } from '../../../commerce-seller-label'
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { ArrowRight, Check, Clock3, Minus, Plus, Search, ShoppingCart, Store, UserRound, SlidersHorizontal } from '@lucide/vue';
import { RouterLink, useRoute } from 'vue-router';
import { readStageMarketShop, stageMarketLink } from '../utils/stageSellerDiscovery';
import PartnerVoucherOffers from './deals/PartnerVoucherOffers.vue';
import {loadPartnerVouchers} from '../stores/deals';
import DopSelect from './common/DopSelect.vue';
import ProductArtworkImage from './common/ProductArtworkImage.vue';
import ProductCard from './ProductCard.vue';
import { actions } from '../runtime/storefront';
import { useBrowseBasket } from '../composables/useBrowseBasket';
import { hasPartnerStoresSnapshot, loadPartnerStores, refreshProducts, partnerStores, partnerStoresError, partnerStoresLoading, products } from '../stores/catalog';
import { connected } from '../services/customer';
import type { PartnerStorePublic, Product } from '../types';
import { formatMoney } from '../utils/formatMoney';
import { normalizeSearch } from '../utils/smartSearch';
import { homeUnitDetailLink } from '../utils/homeSaleUnit';
import { sameStageOffer, stageArtwork, stageAvailable, stageBasketLine, stageBasketState, stageUnit } from '../utils/stageSalePresentation';

defineProps<{ stage?: boolean }>();
let active = false;
let refreshTimer: number | undefined;
let mobileQuery: MediaQueryList | undefined;
const mobileCard = ref(__STOREFRONT_DESIGN__ === 'v1' &&
  typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches);
function syncMobileCard() { mobileCard.value = !!mobileQuery?.matches; }
function refreshVisibleMarket() {
  if (!document.hidden) {void loadPartnerStores();if(__STOREFRONT_DESIGN__==='v1')void loadPartnerVouchers();}
}
onMounted(() => {
  active = true;
  if (__STOREFRONT_DESIGN__ === 'v1') {
    mobileQuery = window.matchMedia('(max-width: 767px)');
    mobileQuery.addEventListener('change', syncMobileCard);
    syncMobileCard();
  }
  refreshVisibleMarket();
  document.addEventListener('visibilitychange', refreshVisibleMarket);
  window.addEventListener('online', refreshVisibleMarket);
  refreshTimer = window.setInterval(refreshVisibleMarket, 25_000);
});
onUnmounted(() => {
  active = false;
  mobileQuery?.removeEventListener('change', syncMobileCard);
  window.clearInterval(refreshTimer);
  document.removeEventListener('visibilitychange', refreshVisibleMarket);
  window.removeEventListener('online', refreshVisibleMarket);
});
const boothFilter = ref<'all' | 'open' | 'closed'>('all');
const shopQuery = ref('');
const route = useRoute();
const requestedShop = computed(() => (__STOREFRONT_DESIGN__ === 'v3' && route.name === 'stage-community'||__STOREFRONT_DESIGN__==='v1'&&route.name==='partner-market')
  ? readStageMarketShop(route.query.shop)
  : '');

const addingSku = ref<string | null>(null);
const addFeedback = ref<{ storeId: string; message: string } | null>(null);
const { add, step, lines: basketLines, blocked: groupBlocked, forGroup, target } = useBrowseBasket();

const v3 = __STOREFRONT_DESIGN__ === 'v3';
const v1 = __STOREFRONT_DESIGN__ === 'v1';
const stagePreviewLimit = 4;
function visiblePreviewProducts(store: PartnerStorePublic) {
  return v1 ? store.previewProducts : store.previewProducts.slice(0, stagePreviewLimit);
}
function hasMorePreviewProducts(store: PartnerStorePublic) {
  const shown = visiblePreviewProducts(store).length;
  // The preview label must describe rendered cards, not the API snapshot length.
  return shown > 0 && (v1 || v3 ? shown : store.previewProducts.length) < store.activeProductCount;
}

const openBoothCount = computed(() => partnerStores.filter(st => st.isOpenNow).length);
const closedBoothCount = computed(() => partnerStores.filter(st => !st.isOpenNow).length);
const searchTerms = computed(() => normalizeSearch(shopQuery.value).trim().split(/\s+/).filter(Boolean));
const filteredBooths = computed(() => partnerStores.filter(store => {
  if (requestedShop.value) return store.id === requestedShop.value;
  if (boothFilter.value === 'open' && !store.isOpenNow) return false;
  if (boothFilter.value === 'closed' && store.isOpenNow) return false;
  const text = normalizeSearch([store.name, store.tagline].filter(Boolean).join(' '));
  return searchTerms.value.every(term => text.includes(term));
}));
function resetFilters() {
  shopQuery.value = '';
  boothFilter.value = 'all';
}

function boothStatusLabel(st: PartnerStorePublic) {
  if (st.isOpenNow) return 'Đang nhận đơn';
  if (st.availability === 'outside_hours') return 'Ngoài giờ mở bán';
  return 'Đang tạm nghỉ';
}

function dishPrice(product: Product) {
  return stageUnit(product)?.price ?? product.price;
}

function dishUnitName(product: Product) {
  return stageUnit(product)?.name || product.unit || 'món';
}

function cardProduct(store: PartnerStorePublic, product: Product): Product {
  const unit = stageUnit(product);
  // The public menu returns product snapshots without the nested seller.
  // The booth already owns the authoritative public identity for these cards.
  const artwork = stageArtwork(product);
  const listing = (v3 || v1) ? { ...artwork, partnerStoreId: store.id, partnerStore: store } : artwork;
  return unit ? {
    ...listing, price: unit.price, oldPrice: unit.oldPrice,
    unit: unit.name, units: [unit],
  } : listing;
}

function dishBasket(product: Product) {
  return stageBasketState(product, basketLines.value);
}

function dishUnavailable(store: PartnerStorePublic, product: Product) {
  if (!store.isOpenNow) return store.availability === 'outside_hours' ? 'Ngoài giờ' : 'Tạm nghỉ';
  if (partnerStoresError.value) return 'Chưa xác nhận';
  if (!stageUnit(product)?.id) return 'Chưa có quy cách';
  if (!stageAvailable(product)) return 'Hết hàng';
  if (groupBlocked.value) return 'Giỏ nhóm đã khóa';
  if (dishBasket(product).atLimit) return 'Đã đủ';
  return '';
}

async function decrementDish(product: Product) {
  if (!mobileCard.value || addingSku.value || groupBlocked.value) return;
  const line = stageBasketLine(product, basketLines.value);
  if (!line) return;
  // Removing a selected pack does not create a new order, even if the
  // seller has since closed. Increasing still uses quickAddDish below.
  addingSku.value = product.id;
  try { await step(line, -1); }
  finally { addingSku.value = null; }
}

async function quickAddDish(store: PartnerStorePublic, product: Product) {
  if (addingSku.value || dishUnavailable(store, product)) return;
  const destination = target.value;
  const wasSignedIn = connected.value;
  addingSku.value = product.id;
  addFeedback.value = null;
  const report = (message: string) => { addFeedback.value = { storeId: store.id, message }; };
  try {
    await loadPartnerStores(true);
    if (!active) return;
    if (partnerStoresError.value) {
      report('Chưa xác nhận được tình trạng của quầy. Vui lòng thử lại.');
      return;
    }
    const freshStore = partnerStores.find(st => st.id === store.id);
    if (!freshStore?.isOpenNow) {
      report(freshStore ? boothStatusLabel(freshStore) + '. Chưa thêm món.' : 'Gian hàng không còn nhận đơn.');
      return;
    }
    const freshDish = freshStore.previewProducts.find(dish => dish.id === product.id);
    if (!freshDish || !sameStageOffer(product, freshDish)) {
      report('Món, giá hoặc quy cách vừa thay đổi. Xem lại kệ trước khi thêm.');
      return;
    }
    const reason = dishUnavailable(freshStore, freshDish);
    if (reason) {
      report(reason + '. Chưa thêm món.');
      return;
    }
    // The existing basket action reads its product from the main catalogue.
    const catalogHasOffer = () => {
      const current = products.find(dish => dish.id === freshDish.id);
      return current && sameStageOffer(freshDish, current) && stageAvailable(current);
    };
    if (!catalogHasOffer()) await refreshProducts();
    if (!active) return;
    if (destination !== target.value || wasSignedIn !== connected.value || groupBlocked.value) {
      report('Giỏ đang chọn đã thay đổi. Vui lòng thử lại.');
      return;
    }
    if (!catalogHasOffer()) {
      report('Chưa đồng bộ được giá hoặc tồn kho của món. Vui lòng thử lại.');
      return;
    }
    await add(freshDish.id, 1, stageUnit(freshDish)!.id, destination);
  } finally {
    addingSku.value = null;
  }
}

</script>

<template>
      <section id="v2-office-shops" class="partner-market" :class="{ 'partner-market--stage': stage }" :aria-busy="partnerStoresLoading || undefined" :aria-labelledby="stage ? 'v2-community-title' : v1 ? 'market-v1-title' : 'v2-office-shops-title'">
        <header :class="stage ? 'market-banner' : undefined">
          <div :class="stage ? 'market-banner-inner v2-office-wrap' : undefined">
            <div v-if="stage" class="market-banner-story">
              <div class="market-banner-copy">
                <p class="v2-office-kicker market-banner-kicker">Cộng đồng DOP</p>
                <h1 id="v2-community-title">Gian hàng liên kết</h1>
                <p class="market-hero-lead">Xem món của đồng nghiệp, giờ nhận đơn và thêm vào giỏ cá nhân hoặc giỏ nhóm.</p>
              </div>
              <div class="market-banner-mark" aria-hidden="true">
                <span class="market-banner-awning"><i v-for="n in 7" :key="n" /></span>
                <Store :stroke-width="1.35" />
              </div>
            </div>
            <div v-else-if="!v1" class="v2-office-row-head v2-office-shops-head">
              <div>
                <p class="v2-office-kicker v2-office-shops-kicker">SÂN KHẤU GIAN HÀNG LIÊN KẾT</p>
                <h2 id="v2-office-shops-title">Gian hàng đồng nghiệp</h2>
              </div>
            </div>
        <div v-if="partnerStores.length && !requestedShop" class="market-tools">
          <div class="v2-booth-filters" role="group" aria-label="Lọc trạng thái gian hàng">
            <button type="button" :aria-pressed="boothFilter === 'all'" @click="boothFilter = 'all'">Tất cả · {{ partnerStores.length }}</button>
            <button type="button" :aria-pressed="boothFilter === 'open'" @click="boothFilter = 'open'"><span :class="{'v1-market-filter-full':v1}">Đang nhận đơn</span> · {{ openBoothCount }}</button>
            <button type="button" :aria-pressed="boothFilter === 'closed'" @click="boothFilter = 'closed'"><span :class="{'v1-market-filter-full':v1}">Chưa nhận đơn</span> · {{ closedBoothCount }}</button>
          </div>

          <label class="market-search">
            <Search :size="18" aria-hidden="true"/>
            <input v-model="shopQuery" type="search" maxlength="100" aria-label="Tìm gian hàng" placeholder="Tìm gian hàng…">
          </label>
          <DopSelect v-if="v1" class="v1-market-filter-menu v1-select-toolbar v1-mobile-toolbar-icon"
            label="Lọc trạng thái gian hàng" :show-label="false" :active="boothFilter !== 'all'"
            :model-value="boothFilter" :options="[
              {value:'all', label:'Tất cả · '+partnerStores.length},
              {value:'open', label:'Đang nhận đơn · '+openBoothCount},
              {value:'closed', label:'Chưa nhận đơn · '+closedBoothCount},
            ]"
            @change="boothFilter = $event as 'all' | 'open' | 'closed'">
            <template #trigger-icon><SlidersHorizontal class="v1-mobile-toolbar-symbol" :size="18" aria-hidden="true" /></template>
          </DopSelect>
        </div>
          </div>
        </header>
        <div :class="stage ? 'market-content v2-office-wrap' : undefined">
        <h2 v-if="stage" class="commerce27-sr-only">Danh sách gian hàng</h2>
        <div v-if="requestedShop" class="v2-seller-market-return">
          <RouterLink  :to="v1?{name:'partner-market'}:stageMarketLink()">Mọi gian hàng <ArrowRight :size="16" aria-hidden="true" /></RouterLink>
        </div>
        <p v-if="partnerStores.length && !requestedShop && (!v3 || boothFilter !== 'all' || searchTerms.length)"
          class="market-results" role="status">{{ filteredBooths.length }} / {{ partnerStores.length }} gian hàng</p>
        <p v-if="addFeedback && !filteredBooths.some(st => st.id === addFeedback?.storeId)" class="market-preview-label" role="status">{{ addFeedback.message }}</p>
        <p v-if="partnerStoresError && partnerStores.length" class="market-stale" role="status">
          Chưa xác nhận được tình trạng của quầy. Bạn vẫn có thể xem thực đơn. <button type="button" :class="v1 ? 'purchase-text-link' : undefined" @click="loadPartnerStores(true)">Thử lại</button>
        </p>

        <div v-if="partnerStoresLoading && !hasPartnerStoresSnapshot" class="v2-office-box v2-office-shop-empty" role="status">
          <Store :size="30" :stroke-width="1.5" aria-hidden="true" />
          <p>Đang tải danh sách gian hàng liên kết…</p>
        </div>
        <div v-else-if="partnerStoresError && !partnerStores.length" class="v2-office-box v2-office-shop-empty">
          <Store :size="30" :stroke-width="1.5" aria-hidden="true" />
          <p>Chưa tải được danh sách gian hàng. Vui lòng thử lại.</p>
          <button type="button" :class="v1 ? 'purchase-btn purchase-btn-outline' : 'v2-office-action'" @click="loadPartnerStores(true)">Thử lại</button>
        </div>
        <div v-else-if="!partnerStores.length" class="v2-office-box v2-office-shop-empty">
          <Store :size="30" :stroke-width="1.5" aria-hidden="true" />
          <p>{{ (v1 || v3) && requestedShop ? 'Gian hàng này không còn hiển thị.' : 'Hiện chưa có gian hàng liên kết nào mở kệ.' }}</p>
          <RouterLink
            v-if="(v1 || v3) && hasPartnerStoresSnapshot && !requestedShop"
            :to="{ name: 'seller' }"
            class="market-register"
            :class="v1 ? 'purchase-btn purchase-btn-primary' : 'v2-office-action'"
          >
            Đăng ký gian hàng <ArrowRight :size="16" aria-hidden="true" />
          </RouterLink>
        </div>
        <div v-else-if="!filteredBooths.length" class="v2-office-box v2-office-shop-empty">
          <Store :size="30" :stroke-width="1.5" aria-hidden="true" />
          <p>{{ requestedShop ? 'Gian hàng này không còn hiển thị.' : 'Không có gian hàng khớp với tìm kiếm hoặc bộ lọc.' }}</p>
          <button v-if="!requestedShop" type="button" :class="v1 ? 'purchase-btn purchase-btn-outline' : 'v2-office-action'" @click="resetFilters">Xóa bộ lọc</button>
        </div>
        <div v-else-if="v1" class="pm1-list">
          <article
            v-for="st in filteredBooths" :key="st.id" class="pm1-row"
            :data-store-id="st.id" :data-store-tone="st.themeTone" :data-store-closed="!st.isOpenNow || undefined"
          >
            <div class="pm1-stall">
              <span class="pm1-awning" aria-hidden="true"></span>
              <div class="pm1-stall-body">
                <span class="pm1-status">{{ boothStatusLabel(st) }}</span>
                <h3>{{ st.name }}</h3>
                <p v-if="st.tagline" class="pm1-tagline">{{ st.tagline }}</p>
                <ul class="pm1-facts">
                  <li><Clock3 :size="15" aria-hidden="true" /><span>{{ st.dailyHours ? st.dailyHours + ' (giờ Việt Nam)' : 'Không giới hạn giờ' }}</span></li>
                  <li><Store :size="15" aria-hidden="true" /><span>{{ st.activeProductCount }} món<template v-if="st.isOpenNow && st.availableProductCount !== st.activeProductCount"> · {{ st.availableProductCount }} còn hàng</template></span></li>
                  <li v-if="st.ownerName"><UserRound :size="15" aria-hidden="true" /><span>{{ st.ownerName }}</span></li>
                </ul>
                <RouterLink v-if="st.activeProductCount" class="pm1-visit" :to="{ name: 'catalog', query: { store: st.id } }">
                  Khám phá gian hàng <ArrowRight :size="16" aria-hidden="true" />
                </RouterLink>
                <span v-else class="pm1-visit pm1-visit--idle">Đang cập nhật kệ</span>
              </div>
            </div>
            <div class="pm1-shelf">
              <p v-if="addFeedback?.storeId === st.id" class="market-preview-label" role="status">{{ addFeedback.message }}</p>
              <p v-if="!st.isOpenNow" class="pm1-note" role="status">
                {{ st.availability === 'outside_hours' ? `Nhận đơn trong khung giờ ${st.dailyHours} (giờ Việt Nam). Bạn vẫn xem trước được kệ.` : 'Gian hàng đang tạm nghỉ nhận đơn mới.' }}
              </p>
              <PartnerVoucherOffers v-if="st.voucherEligible!==false" :store-id="st.id" />
              <p v-if="hasMorePreviewProducts(st)" class="market-preview-label">Xem trước {{ visiblePreviewProducts(st).length }} / {{ st.activeProductCount }} món</p>
              <div v-if="st.previewProducts.length" class="pm1-cards product-grid">
                <ProductCard
                  v-for="prod in visiblePreviewProducts(st)" :key="prod.id"
                  data-market-dish :product="cardProduct(st, prod)" :detail-unit="stageUnit(prod)"
                  @wish="actions.toggleWish"
                >
                  <template #purchase>
                    <div v-if="mobileCard && stageBasketLine(prod, basketLines)"
                      class="card-qty-stepper" role="group" :aria-label="'Số lượng ' + prod.name + ' trong giỏ'"
                      :aria-busy="addingSku === prod.id || undefined">
                      <button type="button" class="card-qty-btn"
                        :aria-label="dishBasket(prod).quantity === 1 ? 'Xóa ' + prod.name + ' khỏi giỏ' : 'Giảm số lượng ' + prod.name"
                        :disabled="groupBlocked || addingSku === prod.id" @click="decrementDish(prod)">
                        <Minus :size="14" aria-hidden="true" />
                      </button>
                      <span class="card-qty-value" aria-live="polite">{{ dishBasket(prod).quantity }}</span>
                      <button type="button" class="card-qty-btn card-qty-btn--plus" data-market-pick
                        :disabled="!!dishUnavailable(st, prod) || addingSku === prod.id"
                        :aria-label="'Tăng số lượng ' + prod.name + (dishUnavailable(st,prod) ? ' — ' + dishUnavailable(st,prod) : '')"
                        :title="dishUnavailable(st, prod) || 'Tăng số lượng'" @click="quickAddDish(st, prod)">
                        <Plus :size="14" aria-hidden="true" />
                      </button>
                    </div>
                    <button v-else type="button" class="cart-add-btn market-card-add" data-market-pick
                      :class="{ added: dishBasket(prod).quantity > 0 && !dishUnavailable(st, prod) }"
                      :disabled="!!dishUnavailable(st, prod) || addingSku === prod.id"
                      :aria-busy="addingSku === prod.id || undefined"
                      :aria-label="addingSku === prod.id ? 'Đang kiểm tra: ' + prod.name : (dishUnavailable(st, prod) ? dishUnavailable(st, prod) + ': ' : forGroup ? 'Thêm vào giỏ nhóm: ' : 'Thêm vào giỏ: ') + prod.name"
                      :title="dishUnavailable(st, prod) || (forGroup ? 'Thêm vào giỏ nhóm' : 'Thêm vào giỏ')"
                      @click="quickAddDish(st, prod)">
                      <span v-if="addingSku === prod.id" aria-hidden="true">…</span>
                      <span v-else-if="dishUnavailable(st, prod)" class="market-card-state">{{ dishUnavailable(st, prod) }}</span>
                      <Check v-else-if="dishBasket(prod).quantity > 0" :size="17" aria-hidden="true" />
                      <ShoppingCart v-else-if="mobileCard" :size="18" aria-hidden="true" />
                      <Plus v-else :size="19" aria-hidden="true" />
                      <span v-if="!dishUnavailable(st, prod) && dishBasket(prod).quantity > 0" class="sr-only">Trong giỏ · {{ dishBasket(prod).quantity }}</span>
                    </button>
                  </template>
                </ProductCard>
              </div>
              <div v-else class="v2-booth-empty-menu">
                <Store :size="22" :stroke-width="1.6" aria-hidden="true" />
                <span>Gian hàng đang cập nhật thực đơn cho đợt mở bán kế tiếp.</span>
              </div>
            </div>
          </article>
        </div>
        <div v-else class="v2-partner-booth-list">
          <article
            v-for="st in filteredBooths"
            :key="st.id"
            class="v2-partner-booth"
            :data-store-id="st.id"
            :data-store-tone="st.themeTone"
            :data-store-closed="!st.isOpenNow || undefined"
          >
            <span class="v2-booth-awning" aria-hidden="true"><i v-for="n in 9" :key="n" /></span>
            <header class="v2-booth-header">
              <div class="v2-booth-copy">
                <div class="v2-booth-badges">
                  <span class="v2-booth-status">{{ boothStatusLabel(st) }}</span>
                  <span class="v2-booth-hours"><Clock3 :size="14" aria-hidden="true" /> {{ st.dailyHours ? st.dailyHours + ' (giờ Việt Nam)' : 'Không giới hạn giờ' }}</span>
                  <span class="v2-booth-count">{{ st.activeProductCount }} món<span v-if="st.isOpenNow && st.availableProductCount !== st.activeProductCount"> · {{ st.availableProductCount }} còn hàng</span></span>
                </div>
                <h3>{{ st.name }}</h3>
                <p v-if="st.tagline" class="v2-booth-tagline">{{ st.tagline }}</p>
                <details v-if="st.description || st.ownerName || st.contactInfo" class="market-booth-info">
                  <summary>Thông tin gian hàng</summary>
                  <p v-if="st.description" class="v2-booth-desc">{{ st.description }}</p>
                  <div v-if="st.ownerName || st.contactInfo" class="v2-booth-owner">
                  <span v-if="st.ownerName"><UserRound :size="14" aria-hidden="true" /> {{ st.ownerName }}</span>
                  <span v-if="st.contactInfo">{{ st.contactInfo }}</span>
                  </div>
                </details>
              </div>
              <div class="v2-booth-cta">
                <RouterLink
                  v-if="st.activeProductCount" class="v2-booth-visit"
                  :to="{ name: 'catalog', query: { store: st.id } }"
                >
                  Xem kệ gian hàng <ArrowRight :size="17" aria-hidden="true" />
                </RouterLink>
              </div>
            </header>

            <div class="v2-booth-shelf">
              <p v-if="addFeedback?.storeId === st.id" class="market-preview-label" role="status">{{ addFeedback.message }}</p>
              <p v-if="!st.isOpenNow" class="v2-booth-paused-note" role="status">
                {{
                  st.availability === 'outside_hours'
                    ? `Gian hàng nhận đơn trong khung giờ ${st.dailyHours} (giờ Việt Nam). Bạn vẫn có thể xem trước thực đơn.`
                    : 'Gian hàng hiện đang tạm nghỉ nhận đơn mới. Các món bên dưới sẽ mở đặt lại ngay khi chủ quầy bật bán.'
                }}
              </p>

              <p v-if="hasMorePreviewProducts(st)" class="market-preview-label">Xem trước {{ visiblePreviewProducts(st).length }} / {{ st.activeProductCount }} món</p>
              <div v-if="stage && st.previewProducts.length" class="v2-booth-dishes market-cards product-grid">
                <ProductCard
                  v-for="prod in visiblePreviewProducts(st)" :key="prod.id"
                  data-market-dish :product="cardProduct(st, prod)" :detail-unit="stageUnit(prod)"
                  @wish="actions.toggleWish"
                >
                  <template #purchase>
                    <button type="button" class="cart-add-btn market-card-add" data-market-pick
                      :class="{ added: dishBasket(prod).quantity > 0 && !dishUnavailable(st, prod) }"
                      :disabled="!!dishUnavailable(st, prod) || addingSku !== null"
                      :aria-busy="addingSku === prod.id || undefined"
                      :aria-label="addingSku === prod.id ? 'Đang kiểm tra: ' + prod.name : (dishUnavailable(st, prod) ? dishUnavailable(st, prod) + ': ' : forGroup ? 'Thêm vào giỏ nhóm: ' : 'Thêm vào giỏ: ') + prod.name"
                      :title="dishUnavailable(st, prod) || (forGroup ? 'Thêm vào giỏ nhóm' : 'Thêm vào giỏ')"
                      @click="quickAddDish(st, prod)">
                      <span v-if="addingSku === prod.id" aria-hidden="true">…</span>
                      <span v-else-if="dishUnavailable(st, prod)" class="market-card-state">{{ dishUnavailable(st, prod) }}</span>
                      <Check v-else-if="dishBasket(prod).quantity > 0" :size="17" aria-hidden="true" />
                      <Plus v-else :size="19" aria-hidden="true" />
                      <span v-if="!dishUnavailable(st, prod) && dishBasket(prod).quantity > 0" class="sr-only">Trong giỏ · {{ dishBasket(prod).quantity }}</span>
                    </button>
                  </template>
                </ProductCard>
              </div>
              <div v-else-if="st.previewProducts.length" class="v2-booth-dishes">
                <article
                  v-for="prod in visiblePreviewProducts(st)"
                  :key="prod.id"
                  class="v2-booth-dish" data-market-dish
                >
                  <RouterLink
                    class="v2-booth-dish-art"
                    :to="homeUnitDetailLink(prod.id, stageUnit(prod))"
                    tabindex="-1"
                    aria-hidden="true"
                  >
                    <ProductArtworkImage :product="stageArtwork(prod)" alt="" />
                  </RouterLink>
                  <div class="v2-booth-dish-body">
                    <span v-if="v1" class="v1-seller-chip" :title="st.name"><Store :size="14" aria-hidden="true" /><span>{{ cardSellerLabel(st.name) }}</span></span>
                    <RouterLink class="v2-booth-dish-name" :to="homeUnitDetailLink(prod.id, stageUnit(prod))">
                      {{ prod.name }}
                    </RouterLink>
                    <small v-if="v1" class="v1-market-dish-spec">{{ dishUnitName(prod) }}</small>
                    <p class="v2-booth-dish-price">
                      <strong>{{ formatMoney(dishPrice(prod)) }}</strong>
                      <small v-if="!v1">/ {{ dishUnitName(prod) }}</small>
                    </p>
                    <button
                      type="button"
                      class="v2-booth-pick" data-market-pick
                      :data-in-basket="dishBasket(prod).quantity > 0 || undefined"
                      :disabled="!!dishUnavailable(st, prod) || addingSku !== null"
                      :aria-busy="addingSku === prod.id || undefined"
                      :aria-label="addingSku === prod.id ? 'Đang kiểm tra: ' + prod.name : !dishUnavailable(st, prod) ? (forGroup ? 'Thêm vào giỏ nhóm: ' : 'Thêm vào giỏ: ') + prod.name : undefined"
                      @click="quickAddDish(st, prod)"
                    >
                      <Check v-if="dishBasket(prod).quantity > 0 && !dishUnavailable(st, prod)" :size="15" aria-hidden="true" />
                      <Plus v-else-if="!dishUnavailable(st, prod)" :size="16" aria-hidden="true" />
                      <span v-if="addingSku === prod.id">Đang kiểm tra…</span>
                      <span v-else-if="dishUnavailable(st, prod)">{{ dishUnavailable(st, prod) }}</span>
                      <span v-else-if="dishBasket(prod).quantity > 0">Trong giỏ · {{ dishBasket(prod).quantity }}</span>
                      <span v-else>{{ forGroup ? 'Thêm nhóm' : 'Thêm vào giỏ' }}</span>
                    </button>
                  </div>
                </article>
              </div>
              <div v-else class="v2-booth-empty-menu">
                <Store :size="22" :stroke-width="1.6" aria-hidden="true" />
                <span>Gian hàng đang cập nhật thực đơn cho đợt mở bán kế tiếp.</span>
              </div>
            </div>
          </article>
        </div>
        </div>
      </section>
</template>
