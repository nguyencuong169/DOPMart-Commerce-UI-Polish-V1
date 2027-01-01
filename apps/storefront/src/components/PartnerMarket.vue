<script setup lang="ts">
import { useVisibleRefresh } from '../composables/useVisibleRefresh';
import DopSearchField from "./common/DopSearchField.vue";
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { ArrowRight, Check, Clock3, Plus, Search, Store, UserRound, SlidersHorizontal } from '@lucide/vue';
import { RouterLink, useRoute } from 'vue-router';
import { readStageMarketShop, stageMarketLink } from '../utils/stageSellerDiscovery';
import PartnerVoucherOffers from './deals/PartnerVoucherOffers.vue';
import {dealsState, loadPartnerVouchers} from '../stores/deals';
import DopSelect from './common/DopSelect.vue';
import ProductArtworkImage from './common/ProductArtworkImage.vue';
import ProductCard from './ProductCard.vue';
import SmartCartButton from './common/SmartCartButton.vue';
import { actions, personalCartSession } from '../runtime/storefront';
import { useCheckoutConnectivity } from '../composables/useCheckoutConnectivity';
import { reviewedSaleTerms } from '../utils/reviewedSaleTerms';
import { useBrowseBasket } from '../composables/useBrowseBasket';
import { hasPartnerStoresSnapshot, hasCatalogSnapshot, error as catalogError, loading as catalogLoading, loadPartnerStores, refreshProducts, partnerStores, partnerStoresError, partnerStoresLoading, products } from '../stores/catalog';
import { connected, sessionRevision } from '../services/customer';
import type { PartnerStorePublic, Product, ProductUnit } from '../types';
import { formatMoney } from '../utils/formatMoney';
import { normalizeSearch } from '../utils/smartSearch';
import { homeUnitDetailLink } from '../utils/homeSaleUnit';
import { sameStageOffer, stageArtwork, stageAvailable, stageBasketLine, stageBasketState, stageOfferId, stageUnit } from '../utils/stageSalePresentation';

defineProps<{ stage?: boolean }>();
const v1 = __STOREFRONT_DESIGN__ === 'v1';
const online = useCheckoutConnectivity(v1);
const marketReady = ref(!v1), voucherReady = ref(!v1);
const networkEpoch = ref(0);
let active = false;
const marketLocked = computed(() => v1 && (!online.value || !marketReady.value || !!partnerStoresError.value || !!catalogError.value));
const voucherLocked = computed(() => v1 && (marketLocked.value || !voucherReady.value || !!dealsState.partnerError));
const networkMessage = computed(() => !online.value ? (hasPartnerStoresSnapshot.value ? 'Mất kết nối mạng. Bạn vẫn có thể xem kệ đã tải.' : 'Mất kết nối mạng. Chưa tải được gian hàng.') :
  !marketReady.value && !partnerStoresError.value && !catalogError.value ? 'Đang đối chiếu gian hàng, giá và tồn kho…' :
  'Chưa xác nhận được tình trạng của quầy. Bạn vẫn có thể xem thực đơn.');
watch(online, value => {
  if (!value) { ++networkEpoch.value; marketReady.value = false; voucherReady.value = false; }
}, {flush:'sync'});
function refreshVisibleMarket() {
  if (document.hidden || (v1 && !online.value)) return;
  if (v1 && (!marketReady.value || !voucherReady.value)) { resumeVisibleMarket(); return; }
  void loadPartnerStores();
  if (v1) void loadPartnerVouchers();
}
let resumeTask: Promise<void> | undefined;
let resumeAgain = false;
function resumeVisibleMarket() {
  if (!v1) return refreshVisibleMarket();
  if (document.hidden || !online.value) return;
  marketReady.value = false; voucherReady.value = false;
  if (resumeTask) { resumeAgain = true; return; }
  const epoch = networkEpoch.value;
  // Catalog/booth reads share an existing request; follow an earlier request
  // with a fresh one instead of trusting a snapshot begun before reconnect.
  const readStores = async () => {
    const pending = partnerStoresLoading.value;
    await loadPartnerStores(true);
    if (pending && active && online.value && epoch === networkEpoch.value) await loadPartnerStores(true);
  };
  const readProducts = async () => {
    const pending = catalogLoading.value;
    await refreshProducts();
    if (pending && active && online.value && epoch === networkEpoch.value) await refreshProducts();
  };
  const current = () => active && online.value && epoch === networkEpoch.value && !resumeAgain;
  const marketRead = Promise.all([readStores(), readProducts()]).then(() => {
    if (current()) marketReady.value = hasPartnerStoresSnapshot.value && hasCatalogSnapshot.value && !partnerStoresError.value && !catalogError.value;
  });
  const voucherRead = loadPartnerVouchers(true).then(ok => {
    if (current()) voucherReady.value = ok && !dealsState.partnerError;
  });
  resumeTask = Promise.all([marketRead, voucherRead]).then(() => {}).finally(() => {
    resumeTask = undefined;
    const again = resumeAgain;
    resumeAgain = false;
    if (again && active && online.value && !document.hidden) resumeVisibleMarket();
  });
}
function retryMarket() { if (v1) resumeVisibleMarket(); else void loadPartnerStores(true); }
useVisibleRefresh(resumeVisibleMarket, {
  focus: v1, intervalMs: 25_000, onInterval: refreshVisibleMarket,
});
watch(connected, () => { if(v1 && active) resumeVisibleMarket(); });
onMounted(() => { active = true; resumeVisibleMarket(); });
onUnmounted(() => { active = false; ++networkEpoch.value; });
const boothFilter = ref<'all' | 'open' | 'closed'>('all');
const shopQuery = ref('');
const route = useRoute();
const requestedShop = computed(() => (__STOREFRONT_DESIGN__ === 'v3' && route.name === 'stage-community'||__STOREFRONT_DESIGN__==='v1'&&route.name==='partner-market')
  ? readStageMarketShop(route.query.shop)
  : '');

const addingSku = ref<string | null>(null);
const addFeedback = ref<{ storeId: string; message: string } | null>(null);
const { add, step, lines: basketLines, blocked: groupBlocked, forGroup, target } = useBrowseBasket(v1 ? {available:()=>!marketLocked.value && active,epoch:()=>networkEpoch.value}:undefined);

const v3 = __STOREFRONT_DESIGN__ === 'v3';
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
const closedBoothCount = computed(() => partnerStores.length - openBoothCount.value);
const boothFilterOptions = computed(() => [
  { value: 'all', label: 'Tất cả · ' + partnerStores.length },
  { value: 'open', label: 'Đang nhận đơn · ' + openBoothCount.value },
  { value: 'closed', label: 'Chưa nhận đơn · ' + closedBoothCount.value },
]);
const previewLimits = [3, 4, 5] as const;
const partnerMarketRoute = { name: 'partner-market' };
const sellerRoute = { name: 'seller' };
const searchTerms = computed(() => normalizeSearch(shopQuery.value).trim().split(/\s+/).filter(Boolean));
const filteredBooths = computed(() => partnerStores.filter(store => {
  if (requestedShop.value) return store.id === requestedShop.value;
  if (boothFilter.value === 'open' && !store.isOpenNow) return false;
  if (boothFilter.value === 'closed' && store.isOpenNow) return false;
  const text = normalizeSearch([store.name, store.tagline].filter(Boolean).join(' '));
  return searchTerms.value.every(term => text.includes(term));
}));
const filteredBoothIds = computed(() => new Set(filteredBooths.value.map(st => st.id)));
const hasVoucherEligibleBooth = computed(() => filteredBooths.value.some(st => st.voucherEligible !== false));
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

function selectedOffer(product: Product, unit?: ProductUnit): Product { return unit ? {...product, units: [unit]} : product; }
function dishUnavailable(store: PartnerStorePublic, product: Product, unit?: ProductUnit) {
  const offer = selectedOffer(product, unit);
  if (marketLocked.value) return !online.value ? 'Mất kết nối mạng' : 'Chưa xác nhận';
  if (!store.isOpenNow) return store.availability === 'outside_hours' ? 'Ngoài giờ' : 'Tạm nghỉ';
  if (partnerStoresError.value) return 'Chưa xác nhận';
  if (stageOfferId(offer, v1) === undefined) return 'Chưa có quy cách';
  if (!stageAvailable(offer)) return 'Hết hàng';
  if (groupBlocked.value) return 'Giỏ nhóm đã khóa';
  if (stageBasketState(product,basketLines.value,unit).atLimit) return 'Đã đủ';
  return '';
}

async function decrementDish(product: Product, unit?: ProductUnit) {
  if (addingSku.value || groupBlocked.value || marketLocked.value) return;
  const line = stageBasketLine(product,basketLines.value,unit,v1);
  if (!line) return;
  // Closing a booth blocks increases, not removal of an existing exact unit.
  addingSku.value = product.id;
  try { await step(line, -1); }
  finally { addingSku.value = null; }
}
async function quickAddDish(store: PartnerStorePublic, product: Product, unit?: ProductUnit) {
  if (addingSku.value || dishUnavailable(store, product, unit)) return false;
  const offer = selectedOffer(product, unit);
  const epoch = networkEpoch.value, path = route.fullPath;
  const stillCurrent = () => active && (!v1 || (!marketLocked.value && epoch === networkEpoch.value && path === route.fullPath));
  const destination = target.value;
  const wasSignedIn = connected.value;
  const session = sessionRevision(), cartSession = personalCartSession();
  addingSku.value = product.id;
  addFeedback.value = null;
  const report = (message: string) => { addFeedback.value = { storeId: store.id, message }; };
  try {
    await loadPartnerStores(true);
    if (!stillCurrent()) return false;
    if (partnerStoresError.value) {
      report('Chưa xác nhận được tình trạng của quầy. Vui lòng thử lại.');
      return false;
    }
    const freshStore = partnerStores.find(st => st.id === store.id);
    if (!freshStore?.isOpenNow) {
      report(freshStore ? boothStatusLabel(freshStore) + '. Chưa thêm món.' : 'Gian hàng không còn nhận đơn.');
      return false;
    }
    const freshDish = freshStore.previewProducts.find(dish => dish.id === product.id);
    const freshUnit = unit ? freshDish?.units?.find(u=>u.id===unit.id) : undefined;
    if (!freshDish || (unit && !freshUnit) || !sameStageOffer(offer, selectedOffer(freshDish, freshUnit), v1) || (v1 && reviewedSaleTerms(offer, stageOfferId(offer,true)) !== reviewedSaleTerms(freshDish, stageOfferId(selectedOffer(freshDish,freshUnit),true)))) {
      report('Món, giá hoặc quy cách vừa thay đổi. Xem lại kệ trước khi thêm.');
      return false;
    }
    const reason = dishUnavailable(freshStore, freshDish, freshUnit);
    if (reason) {
      report(reason + '. Chưa thêm món.');
      return false;
    }
    // The existing basket action reads its product from the main catalogue.
    const catalogHasOffer = () => {
      const current = products.find(dish => dish.id === freshDish.id);
      const currentUnit = unit ? current?.units?.find(u=>u.id===unit.id) : undefined;
      return current && (!unit || currentUnit) && sameStageOffer(selectedOffer(freshDish, freshUnit), selectedOffer(current, currentUnit), v1) && stageAvailable(selectedOffer(current, currentUnit)) && (!v1 || reviewedSaleTerms(current,stageOfferId(selectedOffer(current,currentUnit),true)) === reviewedSaleTerms(freshDish,stageOfferId(selectedOffer(freshDish,freshUnit),true)));
    };
    if (!catalogHasOffer()) await refreshProducts();
    if (!stillCurrent()) return false;
    if (destination !== target.value || wasSignedIn !== connected.value || session !== sessionRevision() || cartSession !== personalCartSession() || groupBlocked.value) {
      report('Giỏ đang chọn đã thay đổi. Vui lòng thử lại.');
      return false;
    }
    if (!catalogHasOffer()) {
      report('Chưa đồng bộ được giá hoặc tồn kho của món. Vui lòng thử lại.');
      return false;
    }
    const unitId = stageOfferId(selectedOffer(freshDish, freshUnit), v1);
    return unitId === undefined ? false : await add(freshDish.id, 1, unitId, destination);
  } finally {
    addingSku.value = null;
  }
}

</script>

<template>
      <section id="v2-office-shops" class="partner-market" :class="{ 'partner-market--stage': stage }" :aria-busy="partnerStoresLoading || undefined" :aria-labelledby="stage ? 'v2-community-title' : v1 ? 'market-v1-title' : 'v2-office-shops-title'">
        <slot v-if="v1 && !stage" name="workspace-heading" />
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

          <DopSearchField v-if="v1" v-model="shopQuery" class="market-search" :maxlength="100"
            label="Tìm gian hàng" placeholder="Tìm gian hàng…" clear-label="Xóa từ khóa tìm gian hàng" />
          <label v-else class="market-search">
            <Search :size="18" aria-hidden="true"/>
            <input v-model="shopQuery" type="search" maxlength="100" aria-label="Tìm gian hàng" placeholder="Tìm gian hàng…">
          </label>
          <DopSelect v-if="v1" class="v1-market-filter-menu v1-select-toolbar v1-mobile-toolbar-icon"
            label="Lọc trạng thái gian hàng" :show-label="false" :active="boothFilter !== 'all'"
            :model-value="boothFilter" :options="boothFilterOptions"
            @change="boothFilter = $event as 'all' | 'open' | 'closed'">
            <template #trigger-icon><SlidersHorizontal class="v1-mobile-toolbar-symbol" :size="18" aria-hidden="true" /></template>
          </DopSelect>
        </div>
          </div>
        </header>
        <div :class="stage ? 'market-content v2-office-wrap' : undefined">
        <h2 v-if="stage || v1" class="commerce27-sr-only">Danh sách gian hàng</h2>
        <div v-if="requestedShop" class="v2-seller-market-return">
          <RouterLink :to="v1 ? partnerMarketRoute : stageMarketLink()">Mọi gian hàng <ArrowRight :size="16" aria-hidden="true" /></RouterLink>
        </div>
        <p v-if="partnerStores.length && !requestedShop && (!v3 || boothFilter !== 'all' || searchTerms.length)"
          class="market-results" role="status">{{ filteredBooths.length }} / {{ partnerStores.length }} gian hàng</p>
        <p v-if="addFeedback && !filteredBoothIds.has(addFeedback.storeId)" class="market-preview-label" role="status">{{ addFeedback.message }}</p>
        <p v-if="v1 && marketLocked && (hasPartnerStoresSnapshot || !online || partnerStoresError || catalogError)" class="dop-offline-banner market-stale" :data-tone="online?'info':'warning'" role="status">{{ networkMessage }}
          <button v-if="online && (partnerStoresError || catalogError) && partnerStores.length" type="button" class="purchase-text-link" @click="retryMarket">Thử lại</button>
        </p>
        <p v-if="!v1 && partnerStoresError && partnerStores.length" class="market-stale" role="status">
          Chưa xác nhận được tình trạng của quầy. Bạn vẫn có thể xem thực đơn. <button type="button" :class="v1 ? 'purchase-text-link' : undefined" @click="loadPartnerStores(true)">Thử lại</button>
        </p>

        <p v-if="v1 && dealsState.partnerError && hasVoucherEligibleBooth" class="purchase-note" role="status">
          {{ dealsState.partnerError }} <button type="button" class="purchase-text-link" :disabled="!online || dealsState.partnerLoading" @click="retryMarket">Thử lại</button>
        </p>
        <div v-if="(partnerStoresLoading || (v1 && online && !marketReady && !partnerStoresError && !catalogError)) && !hasPartnerStoresSnapshot" class="v2-office-box v2-office-shop-empty" :data-feedback="v1 ? 'info' : undefined" role="status">
          <Store :size="30" :stroke-width="1.5" aria-hidden="true" />
          <p>Đang tải danh sách gian hàng liên kết…</p>
        </div>
        <div v-else-if="(partnerStoresError || (v1 && (!online || catalogError))) && !hasPartnerStoresSnapshot" class="v2-office-box v2-office-shop-empty" :data-feedback="v1 ? 'danger' : undefined">
          <Store :size="30" :stroke-width="1.5" aria-hidden="true" />
          <p>Chưa tải được danh sách gian hàng. Vui lòng thử lại.</p>
          <button type="button" :class="v1 ? 'purchase-btn purchase-btn-outline' : 'v2-office-action'" :disabled="v1 && (!online || partnerStoresLoading)" @click="retryMarket">Thử lại</button>
        </div>
        <div v-else-if="!partnerStores.length && (!v1 || marketReady)" class="v2-office-box v2-office-shop-empty">
          <Store :size="30" :stroke-width="1.5" aria-hidden="true" />
          <p>{{ (v1 || v3) && requestedShop ? 'Gian hàng này không còn hiển thị.' : 'Hiện chưa có gian hàng liên kết nào mở kệ.' }}</p>
          <RouterLink
            v-if="(v1 || v3) && hasPartnerStoresSnapshot && !requestedShop && !marketLocked"
            :to="sellerRoute"
            class="market-register"
            :class="v1 ? 'purchase-btn purchase-btn-primary' : 'v2-office-action'"
          >
            Đăng ký gian hàng <ArrowRight :size="16" aria-hidden="true" />
          </RouterLink>
        </div>
        <div v-else-if="!filteredBooths.length && (!v1 || marketReady || !!partnerStores.length)" class="v2-office-box v2-office-shop-empty">
          <Store :size="30" :stroke-width="1.5" aria-hidden="true" />
          <p>{{ requestedShop ? 'Gian hàng này không còn hiển thị.' : 'Không có gian hàng khớp với tìm kiếm hoặc bộ lọc.' }}</p>
          <button v-if="!requestedShop" type="button" :class="v1 ? 'purchase-btn purchase-btn-outline' : 'v2-office-action'" @click="resetFilters">Xóa bộ lọc</button>
        </div>
        <div v-else-if="v1" class="pm1-list">
          <article
            v-for="st in filteredBooths" :key="st.id" class="pm1-row"
            :data-store-id="st.id" :data-store-tone="st.themeTone" :data-store-closed="!st.isOpenNow || undefined" :data-store-availability="st.availability"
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
              <PartnerVoucherOffers v-if="st.voucherEligible!==false" :store-id="st.id" :market-locked="voucherLocked" :market-epoch="networkEpoch" hide-load-error />
              <template v-for="limit in previewLimits" :key="limit">
                <p v-if="st.previewProducts.length && Math.min(limit, st.previewProducts.length) < st.activeProductCount"
                  class="market-preview-label pm1-preview-count" :data-preview-limit="limit">Xem trước {{ Math.min(limit, st.previewProducts.length) }} / {{ st.activeProductCount }} món</p>
              </template>
              <div v-if="st.previewProducts.length" class="pm1-cards product-grid">
                <ProductCard
                  v-for="prod in visiblePreviewProducts(st)" :key="prod.id"
                  data-market-dish :product="{ ...prod, partnerStoreId: st.id, partnerStore: st }" :detail-unit="stageUnit(prod)"
                  :purchase-guard="{ reason: dishUnavailable(st, prod), pending: addingSku !== null || marketLocked, networkLocked: marketLocked, busy: addingSku === prod.id, quantity: dishBasket(prod).quantity, add: () => quickAddDish(st, prod), remove: () => decrementDish(prod), addUnit: (unit) => quickAddDish(st, prod, unit), removeUnit: (unit) => decrementDish(prod, unit), unitReason: (unit) => dishUnavailable(st, prod, unit) }"
                  @wish="id => !marketLocked && actions.toggleWish(id)"
                />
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
                    <SmartCartButton mode="add" :product-name="prod.name" :quantity="dishBasket(prod).quantity"
                      :busy="addingSku === prod.id" :pending-side="addingSku === prod.id ? 'add' : null"
                      :disabled="!!dishUnavailable(st, prod) || addingSku !== null" :disabled-reason="dishUnavailable(st, prod)"
                      :confirmed="dishBasket(prod).quantity > 0 && !dishUnavailable(st, prod)" market-pick stage-plus-icon
                      :add-label="addingSku === prod.id ? 'Đang kiểm tra: ' + prod.name : (forGroup ? 'Thêm vào giỏ nhóm: ' : 'Thêm vào giỏ: ') + prod.name"
                      :add-title="dishUnavailable(st, prod) || (forGroup ? 'Thêm vào giỏ nhóm' : 'Thêm vào giỏ')" @add="quickAddDish(st, prod)" />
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
