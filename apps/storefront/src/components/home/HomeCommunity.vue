<script setup lang="ts">
import { ArrowLeft, ArrowRight, Gift, Heart, MessageCircle, Search, Store, Tag, UsersRound } from '@lucide/vue';
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { RouterLink, type LocationQueryRaw } from 'vue-router';
import {
  hasCatalogSnapshot, hasPartnerStoresSnapshot, loadPartnerStores, partnerStores, products, refreshProducts,
  partnerStoresError, partnerStoresLoading,
} from '../../stores/catalog';
import { connected, checkoutOwner, request, sessionReady, sessionRevision } from '../../services/customer';
import type { ClassifiedSnapshot } from '../../services/classifieds';
import { classifiedAgo, classifiedShortName } from '../../utils/classifiedTime';
import { filtersToQuery } from '../../utils/classifiedFilters';
import { selectHomeMarketRows, homeMarketRowTones, freshHomeMarketOffer, matchesHomeMarketOffer, homeMarketObservationConflict, selectHomeBoardPreviews, validHomeBoardSnapshot, nextHomeBoardExpiry, type HomeMarketPreview, type HomeMarketFilter, type HomeBoardFilter, type HomeBoardPreview } from '../../utils/homeCommunity';
import ProductCard from '../ProductCard.vue';
import HomeConnectBoard from './HomeConnectBoard.vue';
import { useBrowseBasket } from '../../composables/useBrowseBasket';
import { refreshGroup } from '../../stores/groupShopping';
import { actions, personalCartSession, reloadRemoteCart } from '../../runtime/storefront';
import { belongsToProduct, canonicalCartUnit } from '../../utils/productPurchase';
import { readStageMarketShop } from '../../utils/stageSellerDiscovery';
import type { PartnerStorePublic } from '../../types';

const props = defineProps<{ section: 'market' | 'classifieds' }>();
const emit = defineEmits<{ 'shown-products': [ids: readonly string[]] }>();
const root = ref<HTMLElement | null>(null);
const v1 = __STOREFRONT_DESIGN__ === 'v1';
const isMarket = computed(() => props.section === 'market');
const marketFilters = [
  {value:'new', label:'Mới nhất'}, {value:'deals', label:'Ưu đãi'}, {value:'budget', label:'≤ 20.000đ'},
] as const;
const marketFilter = ref<HomeMarketFilter>('new');
const hasRequested = ref(false);
const marketRefreshPending = ref(false);
const marketAvailabilityUnconfirmed = computed(()=>v1 && (marketRefreshPending.value || partnerStoresLoading.value || !!partnerStoresError.value));
const marketReady = computed(() => hasRequested.value && hasPartnerStoresSnapshot.value && (v1 || !partnerStoresError.value));
const marketRows = computed(() => selectHomeMarketRows(marketReady.value ? partnerStores : [], marketFilter.value, v1));
const marketRowTones = computed(() => homeMarketRowTones(marketRows.value));
watch(marketRows, rows => {
  if (isMarket.value) emit('shown-products', rows.flatMap(row => row.offers.map(offer => offer.productId)));
}, {immediate: true});
const { lines: basketLines, groupPlan, groupConflict, blocked: groupBlocked, blockedReason: basketBlockedReason, writing, add, step, target } = useBrowseBasket();
const addingSku = ref<string | null>(null);
const marketFeedback = ref('');
// A visible cue complements the existing native horizontal rail. It also
// acts as a 44px button for shoppers who prefer tapping to swiping.
const marketRailEnds = ref<Record<number, boolean>>({});
function updateMarketRailEnd(index: number, event: Event) {
  const rail = event.currentTarget as HTMLElement;
  marketRailEnds.value[index] = rail.scrollWidth - rail.clientWidth - rail.scrollLeft <= 2;
}
function cycleMarketRail(index: number) {
  const rail = root.value?.querySelector<HTMLElement>('#home-market-offers-' + index);
  if (!rail || rail.scrollWidth <= rail.clientWidth + 2) return;
  const end = rail.scrollWidth - rail.clientWidth - rail.scrollLeft <= 2;
  const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';
  rail.scrollTo({left:end ? 0 : rail.scrollWidth - rail.clientWidth, behavior});
}
watch(marketFilter, () => {
  marketRailEnds.value = {};
  root.value?.querySelectorAll<HTMLElement>('.community-offers').forEach(rail => rail.scrollLeft = 0);
});
function marketUnit(offer: HomeMarketPreview) {
  return offer.product.units?.find(unit => unit.id === offer.unitId);
}
function marketPlan(offer: HomeMarketPreview) {
  return groupPlan(offer.product,1,marketUnit(offer));
}
// Absence after a known catalogue observation means a listing may have been
// disabled. An independently loaded public preview is not inherently invalid.
const knownCatalogIds = new Set<string>();
watch(()=>products.map(product=>product.id), ids=>ids.forEach(id=>knownCatalogIds.add(id)),{immediate:true,flush:'sync'});
function marketConflict(offer: HomeMarketPreview) {
  if (!v1) return '';
  const current=products.find(product=>product.id===offer.productId);
  const conflicts:string[]=[];
  if(current){
    const conflict=homeMarketObservationConflict(offer,current);
    if(conflict)conflicts.push('catalog:'+conflict);
  } else if(hasCatalogSnapshot.value && knownCatalogIds.has(offer.productId)) conflicts.push('catalog:removed');
  if(target.value){
    const conflict=groupConflict(offer.product);
    if(conflict)conflicts.push('group:'+conflict);
  } else if(connected.value){
    for(const line of basketLines.value){
      if(line.qty<=0 || !belongsToProduct(line,offer.product))continue;
      const unitId=canonicalCartUnit(line,offer.product);
      const conflict=homeMarketObservationConflict(offer,line.product??{},{
        unitId,unitName:line.unitName,unitMultiplier:line.unitMultiplier,unitPrice:line.unitPrice,stock:line.stock,
      });
      if(conflict)conflicts.push('cart:'+unitId+':'+conflict);
    }
  }
  return conflicts.sort().join('|');
}
function marketTermsUnconfirmed(offer: HomeMarketPreview) { return !!marketConflict(offer); }
const marketConflicts = computed(()=>marketRows.value.flatMap(row=>row.offers.flatMap(offer=>{
  const conflict=marketConflict(offer);
  return conflict?[JSON.stringify([offer.productId,offer.unitId,conflict])]:[];
})).sort().join('|'));
function marketUnavailable(offer: HomeMarketPreview) {
  if (marketTermsUnconfirmed(offer)) return 'Thông tin món chưa xác nhận';
  if (partnerStoresError.value || partnerStoresLoading.value || marketRefreshPending.value) return 'Chưa xác nhận';
  if (!marketUnit(offer)?.id) return 'Chưa có quy cách';
  if (groupBlocked.value) return basketBlockedReason.value || 'Giỏ nhóm đã khóa';
  if (v1 && basketLines.value.some(line=>line.qty>0 && belongsToProduct(line,offer.product) &&
      !offer.product.units?.some(unit=>unit.id===canonicalCartUnit(line,offer.product))))
    return 'Kiểm tra quy cách trong giỏ';
  if (!marketPlan(offer).canAdd) return marketPlan(offer).reason || 'Đã đủ';
  return '';
}
// A routine public-shelf read or our own basket write must keep the
// existing icon/stepper appearance. This is presentation only: the purchase
// guard below still blocks every unverified increase.
function quietMarketGuard(offer: HomeMarketPreview) {
  if (!v1 || !hasPartnerStoresSnapshot.value || partnerStoresError.value || marketTermsUnconfirmed(offer)) return false;
  const reason = marketUnavailable(offer);
  return (reason === 'Chưa xác nhận' && (partnerStoresLoading.value || marketRefreshPending.value)) ||
    (writing.value && ['Đang cập nhật giỏ hàng','Đang tải giỏ hàng','Giỏ nhóm chưa sẵn sàng'].includes(reason));
}
function marketRoute(store: PartnerStorePublic | null) {
  const shop = readStageMarketShop(store?.id);
  return { name:'partner-market', ...(shop ? {query:{shop}} : {}) };
}
async function decrementMarket(offer: HomeMarketPreview) {
  if (addingSku.value || groupBlocked.value) return;
  const line = basketLines.value.find(item => item.qty > 0 &&
    belongsToProduct(item,offer.product) && canonicalCartUnit(item,offer.product) === offer.unitId);
  if (!line) return;
  addingSku.value = offer.productId;
  try { await step(line, -1); }
  finally { addingSku.value = null; }
}
async function addMarket(offer: HomeMarketPreview) {
  if (addingSku.value || marketUnavailable(offer)) return false;
  const destination = target.value, wasSignedIn = connected.value;
  const session = sessionRevision(), cartSession = personalCartSession();
  addingSku.value = offer.productId;
  marketFeedback.value = '';
  const report = (message:string) => { marketFeedback.value = message; return false; };
  try {
    // Match the linked-market route: verify a fresh shop offer before using the
    // ordinary browse basket, then verify the catalogue it will actually read.
    await loadPartnerStores(true);
    if (!alive) return false;
    if (partnerStoresError.value) return report('Chưa xác nhận được tình trạng của quầy. Vui lòng thử lại.');
    const fresh = freshHomeMarketOffer(partnerStores, offer, v1);
    if (!fresh) return report('Quầy, món, giá hoặc quy cách vừa thay đổi. Xem lại kệ trước khi thêm.');
    if (marketUnavailable(fresh)) return report(marketUnavailable(fresh) + '. Chưa thêm món.');
    const catalogMatches = () => products.some(product => matchesHomeMarketOffer(fresh, product, v1));
    if (!catalogMatches()) await refreshProducts();
    if (!alive) return false;
    if (destination !== target.value || wasSignedIn !== connected.value || session !== sessionRevision() ||
      cartSession !== personalCartSession() || groupBlocked.value)
      return report('Giỏ đang chọn đã thay đổi. Vui lòng thử lại.');
    if (!catalogMatches()) return report('Chưa đồng bộ được giá hoặc tồn kho của món. Vui lòng thử lại.');
    const added = await add(fresh.productId, 1, fresh.unitId, destination);
    if (v1 && added && alive && destination===target.value && wasSignedIn===connected.value &&
      session===sessionRevision() && cartSession===personalCartSession() && marketTermsUnconfirmed(fresh)) {
      marketFeedback.value = 'Đã thêm món. Giá hoặc quy cách vừa thay đổi, vui lòng kiểm tra giỏ.';
    }
    return added;
  } finally { addingSku.value = null; }
}

const boardFilters = [
  {value:'new', label:'Tin mới'}, {value:'hot', label:'Được quan tâm'},
  {value:'Cần bán', label:'Cần bán'}, {value:'Tặng đồ', label:'Tặng đồ'},
] as const;
const boardFilter = ref<HomeBoardFilter>('new');
const boardEntries = ref<HomeBoardPreview[]>([]);
const boardBusy = ref(false);
const boardFailed = ref(false);
const boardLoaded = ref(false);
const now = ref(Date.now());
const boardLastRead = ref(0);
const boardOnline = ref(typeof navigator==='undefined' || navigator.onLine);
const boardSignal = computed(() => !sessionReady.value ? 'checking' : !connected.value ? 'private' :
  !boardOnline.value || boardFailed.value || (boardLastRead.value>0 && now.value-boardLastRead.value>60_000) ? 'stale' :
  boardBusy.value || !boardLoaded.value ? 'checking' : 'ready');
const boardSignalLabel = computed(() => ({
  checking: 'Đang cập nhật', private: 'Mạng nội bộ', stale: 'Chưa cập nhật', ready: 'Đã cập nhật',
}[boardSignal.value]));
const boardComposeTarget = computed(() => connected.value || !sessionReady.value
  ? { name:'classifieds', query:{'dang-bai':'1'} }
  : { name:'login', query:{redirect:'/rao-vat?dang-bai=1'} });
const boardPosts = computed(() => !connected.value || !sessionReady.value || (!v1 && boardFailed.value)
  ? [] : selectHomeBoardPreviews(boardEntries.value, boardFilter.value, now.value));
const boardTopics = [
  {name: 'Cần bán', icon: Tag, note:'Món đồ còn dùng tốt'},
  {name: 'Tặng đồ', icon: Gift, note:'Chia sẻ để cùng vui'},
  {name: 'Tìm đồ thất lạc', icon: Search, note:'Tìm lại đồ của nhau'},
] as const;
function boardRouteFor(filter: HomeBoardFilter = 'new') {
  return { name:'classifieds', query:filtersToQuery({
    view:filter === 'hot' ? 'hot' : 'new', type:filter === 'hot' || filter === 'new' ? 'all' : filter,
    tag:'', author:'', query:'',
  }) as LocationQueryRaw };
}

let observer: IntersectionObserver | undefined;
let refreshTimer: number | undefined;
let nearViewport = false;
let alive = true;
let boardRequest: AbortController | undefined;
let boardRevision = 0;
let boardExpiryTimer: ReturnType<typeof setTimeout> | undefined;
// One in-flight request and one trailing authoritative refresh per Home block.
// A new invalidation may arrive after the server has made the earlier snapshot.
let refreshTask: Promise<void> | undefined;
let refreshQueued = false;
let refreshScheduled = false;
function drainCommunityRefresh() {
  if (!alive || document.hidden || !nearViewport || refreshTask || !refreshQueued || refreshScheduled) return;
  if (!isMarket.value && (!connected.value || !sessionReady.value)) return;
  refreshScheduled = true;
  queueMicrotask(() => {
    refreshScheduled = false;
    if (!alive || document.hidden || !nearViewport || refreshTask || !refreshQueued) return;
    if (!isMarket.value && (!connected.value || !sessionReady.value)) return;
    refreshQueued = false;
    if (isMarket.value) {
      hasRequested.value = true;
      marketRefreshPending.value = true;
    }
    // If the offer preflight (or another route consumer) already started a
    // public-store read, joining it does not satisfy this newer invalidation.
    if (isMarket.value && partnerStoresLoading.value) refreshQueued = true;
    const task = isMarket.value
      ? (v1 && marketConflicts.value
        ? Promise.all([loadPartnerStores(true),refreshProducts(),
          addingSku.value ? Promise.resolve() : target.value ? refreshGroup(target.value).catch(()=>undefined)
            : connected.value ? reloadRemoteCart(true).catch(()=>undefined) : Promise.resolve(),
        ]).then(()=>undefined)
        : loadPartnerStores(true))
      : refreshBoard();
    refreshTask = task;
    void task.finally(() => {
      refreshTask = undefined;
      if (!alive) return;
      if (isMarket.value && !refreshQueued) marketRefreshPending.value = false;
      drainCommunityRefresh();
    });
  });
}
function queueCommunityRefresh() {
  if (!alive) return;
  refreshQueued = true;
  if (isMarket.value) marketRefreshPending.value = true;
  drainCommunityRefresh();
}
watch(marketConflicts, conflict=>{
  if (v1 && isMarket.value && conflict) queueCommunityRefresh();
});
function scheduleBoardExpiry() {
  clearTimeout(boardExpiryTimer);
  boardExpiryTimer=undefined;
  if (!v1 || !alive || isMarket.value || !connected.value || !sessionReady.value) return;
  const current=Date.now();
  const expiry=nextHomeBoardExpiry(boardEntries.value,current);
  if (expiry===undefined) return;
  boardExpiryTimer=setTimeout(()=>{
    // Expiry is a local visibility boundary, even during an API outage or in a hidden tab.
    now.value=Date.now();
    scheduleBoardExpiry();
    if(nearViewport && !document.hidden) queueCommunityRefresh();
  },Math.min(2_147_483_647,Math.max(0,expiry-current)));
}
function resetBoard() {
  ++boardRevision;
  clearTimeout(boardExpiryTimer);boardExpiryTimer=undefined;
  boardRequest?.abort();
  boardRequest = undefined;
  boardEntries.value = [];
  boardBusy.value = false;
  boardLoaded.value = false;
  boardLastRead.value = 0;
  boardFailed.value = false;
}
async function refreshBoard() {
  if (isMarket.value || !sessionReady.value || !connected.value || boardRequest) return;
  const revision = boardRevision;
  const session = sessionRevision();
  const owner = checkoutOwner.value;
  const controller = new AbortController();
  boardRequest = controller;
  boardBusy.value = true;
  const current = () => alive && revision === boardRevision && connected.value &&
    sessionReady.value && sessionRevision() === session && checkoutOwner.value === owner && !controller.signal.aborted;
  try {
    // Office-only feed; never request it for guests. Only retain the limited
    // fields needed for visible content, not the caller's private "mine" feed,
    // contact details, body text or signed image links.
    const snapshot = await request<ClassifiedSnapshot>('/commerce/classifieds', 'GET', undefined, controller.signal);
    if (!current() || (v1 && refreshQueued)) return;
    if (!Array.isArray(snapshot?.entries) || (v1 && !validHomeBoardSnapshot(snapshot.entries))) throw Error('Invalid board preview');
    boardEntries.value = snapshot.entries.map(p => ({
      id:p.id, title:p.title, type:p.type, author:p.author, created:p.created,
      until:p.until, ended:p.ended, expired:p.expired, likeCount:p.likeCount, commentCount:p.commentCount,
    }));
    now.value = Date.now();
    boardLastRead.value = now.value;
    boardLoaded.value = true;
    boardFailed.value = false;
    scheduleBoardExpiry();
  } catch (error) {
    if (current()) {
      const denied = [401,403].includes((error as {status?:number})?.status??0);
      if(!v1 || denied)boardEntries.value = [];
      boardFailed.value = true;
      now.value=Date.now();
      scheduleBoardExpiry();
    }
  } finally {
    if (boardRequest === controller) {
      boardRequest = undefined;
      boardBusy.value = false;
    }
  }
}
function markBoardOffline() {
  if (!v1 || isMarket.value) return;
  boardOnline.value = false;
  now.value=Date.now();
}
function markBoardOnline() {
  if(v1 && !isMarket.value) {
    // Reconnection alone is not confirmation of a cached snapshot.
    if(!boardOnline.value && boardLoaded.value) boardFailed.value=true;
    boardOnline.value=true;
  }
  refreshVisible();
}
function refreshVisible() {
  now.value = Date.now();
  scheduleBoardExpiry();
  if (!nearViewport || document.hidden) return;
  if (v1) { queueCommunityRefresh(); return; }
  if (isMarket.value) {
    hasRequested.value = true;
    void loadPartnerStores();
  } else void refreshBoard();
}
function retryMarket() {
  hasRequested.value = true;
  if (v1) { queueCommunityRefresh(); return; }
  void loadPartnerStores(true);
}
function retryBoard() {
  if (v1) { queueCommunityRefresh(); return; }
  void refreshBoard();
}
// A logout or account switch must immediately clear authenticated posts, even
// if the last fetch was already resolving when the login state changed.
watch([connected, sessionReady, checkoutOwner], () => {
  if (isMarket.value) return;
  resetBoard();
  refreshQueued = false;
  refreshVisible();
}, {flush:'sync'});
onMounted(() => {
  if (!('IntersectionObserver' in window) || !root.value) {
    nearViewport = true;
    refreshVisible();
  } else {
    observer = new IntersectionObserver(entries => {
      nearViewport = entries.some(entry => entry.isIntersecting);
      if (nearViewport) refreshVisible();
    }, {rootMargin: '160px 0px'});
    observer.observe(root.value);
  }
  document.addEventListener('visibilitychange', refreshVisible);
  window.addEventListener('online', markBoardOnline);
  if(v1 && !isMarket.value) window.addEventListener('offline',markBoardOffline);
  if (v1) window.addEventListener('focus', refreshVisible);
  refreshTimer = window.setInterval(refreshVisible, 25_000);
});
onBeforeUnmount(() => {
  if (isMarket.value) emit('shown-products', []);
  alive = false;
  refreshQueued = false;
  resetBoard();
  observer?.disconnect();
  if (refreshTimer !== undefined) window.clearInterval(refreshTimer);
  document.removeEventListener('visibilitychange', refreshVisible);
  window.removeEventListener('online', markBoardOnline);
  window.removeEventListener('offline',markBoardOffline);
  if (v1) window.removeEventListener('focus', refreshVisible);
});
</script>

<template>
  <section ref="root" :id="isMarket ? 'home-market-community' : 'home-classifieds-community'"
    class="section-block home-community" :class="{'home-community--v1':v1}" :aria-labelledby="isMarket ? 'community-market-heading' : 'community-board-heading'">
    <div class="container">
      <div v-if="isMarket" class="community-market">
        <header class="community-market-heading">
          <div>
            <p class="community-market-kicker"><Store :size="17" aria-hidden="true" /> DOP COMMUNITY · GIAN HÀNG</p>
            <h2 id="community-market-heading">Gian hàng liên kết<span>.</span></h2>
          </div>
          <div class="community-filters" role="group" aria-label="Lọc món gian hàng">
            <button v-for="filter in marketFilters" :key="filter.value" type="button" :aria-pressed="marketFilter===filter.value" @click="marketFilter=filter.value">
              {{ filter.label }}
            </button>
          </div>
        </header>
        <p v-if="v1 && partnerStoresError && marketReady && marketRows.some(row=>row.offers.length)" role="status" class="community-market-feedback">Chưa cập nhật được món từ gian hàng. <button type="button" class="community-retry" @click="retryMarket">Thử lại</button></p>
        <p v-if="v1 && marketConflicts" role="status" class="community-market-feedback">Giá hoặc quy cách trên kệ chưa xác nhận. <button type="button" class="community-retry" :disabled="marketRefreshPending || partnerStoresLoading" @click="retryMarket">Thử lại</button></p>
        <p v-if="marketFeedback" role="status" class="community-market-feedback">{{ marketFeedback }}</p>
        <div v-for="(row,index) in marketRows" :key="row.store?.id || 'market-' + index"
          class="community-panel community-panel--market" :data-store-tone="marketRowTones[index]" :data-offer-count="row.offers.length" :class="{'community-panel--mirror':index%2===1,'community-panel--one':!v1 && row.offers.length===1,'community-panel--two':!v1 && row.offers.length===2}">
          <header class="community-stall-intro">
            <div class="community-stall-awning" aria-hidden="true"><span v-for="n in 11" :key="n"></span></div>
            <p class="community-stall-kicker"><Store :size="15" aria-hidden="true" /> {{ (marketAvailabilityUnconfirmed || row.offers.some(marketTermsUnconfirmed)) && row.offers.length ? (partnerStoresError || (!marketRefreshPending && !partnerStoresLoading) ? 'CHƯA XÁC NHẬN' : 'ĐANG XÁC MINH') : row.store ? 'ĐANG NHẬN ĐƠN' : 'GIAN HÀNG ĐỒNG NGHIỆP' }}</p>
            <h3>{{ row.store?.name || (index ? 'Khám phá thêm' : 'Mua gần, thêm gắn kết') }}</h3>
            <p class="community-stall-description">{{ row.store?.tagline?.trim() || (row.store ? 'Món ngon từ quầy của đồng nghiệp.' : 'Ủng hộ quầy nhỏ của đồng nghiệp ngay tại văn phòng.') }}</p>
            <RouterLink :to="marketRoute(row.store)" class="community-stall-cta">
              {{ row.store ? 'Xem gian hàng' : index ? 'Xem các gian hàng' : 'Khám phá gian hàng' }} <ArrowRight :size="17" aria-hidden="true" />
            </RouterLink>
          </header>
          <div class="community-content community-stall-content">
            <template v-if="row.offers.length">
              <div :id="'home-market-offers-' + index" class="community-offers product-grid"
                :aria-busy="marketRefreshPending || partnerStoresLoading || undefined" @scroll.passive="updateMarketRailEnd(index,$event)">
                <ProductCard v-for="offer in row.offers" :key="offer.productId" :product="offer.product"
                  :detail-unit="marketUnit(offer)"
                  :purchase-guard="{reason:marketUnavailable(offer),quiet:quietMarketGuard(offer),pending:addingSku!==null,busy:addingSku===offer.productId,
                    quantity:marketPlan(offer).inCart, priceUnconfirmed:marketTermsUnconfirmed(offer), availabilityUnconfirmed:marketAvailabilityUnconfirmed || marketTermsUnconfirmed(offer), add:()=>addMarket(offer),remove:()=>decrementMarket(offer)}"
                  @wish="actions.toggleWish" />
              </div>
              <button v-if="row.offers.length>2" type="button" class="community-swipe-cue"
                :aria-controls="'home-market-offers-' + index"
                :aria-label="(marketRailEnds[index] ? 'Về đầu sản phẩm' : 'Xem thêm sản phẩm') + (row.store ? ' · ' + row.store.name : ' · Kệ ' + (index + 1))"
                @click="cycleMarketRail(index)">
                <ArrowLeft v-if="marketRailEnds[index]" :size="14" aria-hidden="true" />
                {{ marketRailEnds[index] ? 'Về đầu' : 'Vuốt xem thêm' }}
                <ArrowRight v-if="!marketRailEnds[index]" :size="14" aria-hidden="true" />
              </button>
            </template>
            <div v-else class="community-status" role="status">
              <Store :size="30" :stroke-width="1.6" aria-hidden="true" />
              <p v-if="!hasRequested || partnerStoresLoading" :aria-busy="partnerStoresLoading || undefined">
                {{ hasRequested ? 'Đang cập nhật món từ gian hàng…' : 'Khám phá các quầy hàng của đồng nghiệp.' }}
              </p>
              <template v-else-if="partnerStoresError || !hasPartnerStoresSnapshot">
                <p>Chưa cập nhật được món từ gian hàng.</p>
                <button type="button" class="community-retry" @click="retryMarket">Thử lại</button>
              </template>
              <p v-else-if="marketFilter==='deals'">Chưa có món ưu đãi sẵn hàng.</p>
              <p v-else-if="marketFilter==='budget'">Chưa có món dưới hoặc bằng 20.000đ sẵn hàng.</p>
              <template v-else>
                <p>Chưa có món sẵn hàng để giới thiệu. Xem các quầy để biết thêm.</p>
                <div v-if="v1 && marketReady && !marketAvailabilityUnconfirmed" class="community-open-store">
                  <p>Bắt đầu gian hàng của bạn, chia sẻ món ngon cùng đồng nghiệp.</p>
                  <RouterLink :to="{name:'seller'}" class="community-stall-cta community-open-store-cta">Mở gian hàng <ArrowRight :size="16" aria-hidden="true" /></RouterLink>
                </div>
              </template>
            </div>
          </div>
        </div>
      </div>
      <HomeConnectBoard v-else-if="v1" :posts="boardPosts" :signal="boardSignal" :signal-label="boardSignalLabel"
        :now="now" :filter="boardFilter" :authenticated="sessionReady && connected" :compose-target="boardComposeTarget"
        @filter="boardFilter=$event" @retry="retryBoard" />
      <div v-else class="community-panel community-panel--board">
        <header class="community-banner">
          <p class="community-eyebrow"><MessageCircle :size="17" aria-hidden="true" /> DOP COMMUNITY · BẢNG TIN</p>
          <h2 id="community-board-heading">Rao vặt nội bộ<span>.</span></h2>
          <p class="community-description">Một món đồ, thêm một kết nối. Mua bán, cho tặng, tìm đồ thất lạc và chia sẻ cùng đồng nghiệp.</p>
          <RouterLink :to="boardRouteFor()" class="community-cta">
            Mở bảng tin <ArrowRight :size="18" aria-hidden="true" />
          </RouterLink>
          <div class="community-board-mark" aria-hidden="true">
            <span><Gift :size="30" :stroke-width="1.5" /></span>
            <span><MessageCircle :size="38" :stroke-width="1.5" /></span>
            <span><Heart :size="25" :stroke-width="1.5" /></span>
          </div>
          <span class="community-banner-caption" aria-hidden="true">TRAO ĐỔI · CHIA SẺ · KẾT NỐI</span>
        </header>
        <div class="community-content">
          <div class="community-content-head">
            <h3>Chuyện quanh văn phòng</h3>
            <RouterLink v-if="boardFilter!=='new'" :to="boardRouteFor(boardFilter)" class="community-all">Xem thêm <ArrowRight :size="16" aria-hidden="true" /></RouterLink>
          </div>
          <div v-if="sessionReady && connected" class="community-filters" role="group" aria-label="Lọc tin rao vặt">
            <button v-for="filter in boardFilters" :key="filter.value" type="button" :aria-pressed="boardFilter===filter.value" @click="boardFilter=filter.value">
              {{ filter.label }}
            </button>
          </div>
          <div v-else class="community-filters" role="group" aria-label="Khám phá chuyên mục rao vặt">
            <RouterLink v-for="filter in boardFilters" :key="filter.value" :to="boardRouteFor(filter.value)">
              {{ filter.label }}
            </RouterLink>
          </div>
          <p v-if="v1 && boardFailed && boardPosts.length" role="status" class="community-status">Chưa cập nhật được bảng tin. <button type="button" class="community-retry" @click="retryBoard">Thử lại</button></p>
          <p v-else-if="v1 && boardBusy && boardPosts.length" role="status" class="community-status">Đang cập nhật bảng tin…</p>
          <ul v-if="boardPosts.length" class="community-posts" aria-label="Tin từ đồng nghiệp">
            <li v-for="post in boardPosts" :key="post.id">
              <RouterLink :to="{name:'classifieds',query:{post:post.id}}" class="community-post">
                <span class="community-post-avatar" aria-hidden="true"><MessageCircle :size="21" :stroke-width="1.7" /></span>
                <span class="community-post-copy">
                  <small>{{ post.type }} · {{ classifiedAgo(post.created,now) }}</small>
                  <strong>{{ post.title }}</strong>
                  <span>{{ classifiedShortName(post.author) }}</span>
                </span>
                <span class="community-post-reactions" aria-label="Tương tác">
                  <span><Heart :size="14" aria-hidden="true" />{{ post.likeCount }}</span>
                  <span><MessageCircle :size="14" aria-hidden="true" />{{ post.commentCount }}</span>
                </span>
                <ArrowRight :size="16" class="community-post-arrow" aria-hidden="true" />
              </RouterLink>
            </li>
          </ul>
          <template v-else-if="sessionReady && !connected">
            <ul class="community-topics" aria-label="Chuyên mục rao vặt">
              <li v-for="topic in boardTopics" :key="topic.name">
                <RouterLink :to="boardRouteFor(topic.name)">
                  <component :is="topic.icon" :size="22" aria-hidden="true" />
                  <span><b>{{ topic.name }}</b><small>{{ topic.note }}</small></span>
                  <ArrowRight :size="15" aria-hidden="true" />
                </RouterLink>
              </li>
            </ul>
            <p class="community-note"><UsersRound :size="16" aria-hidden="true" /> Bảng tin dành riêng cho đồng nghiệp. <RouterLink :to="{name:'login',query:{redirect:'/rao-vat'}}">Đăng nhập xem tin</RouterLink></p>
          </template>
          <div v-else class="community-status" role="status">
            <MessageCircle :size="30" :stroke-width="1.6" aria-hidden="true" />
            <template v-if="boardFailed">
              <p>Chưa cập nhật được bảng tin.</p>
              <button type="button" class="community-retry" @click="retryBoard">Thử lại</button>
            </template>
            <p v-else-if="!sessionReady || (!boardLoaded && boardBusy)">Đang tải bảng tin…</p>
            <p v-else-if="!boardLoaded">Khám phá bảng tin của đồng nghiệp.</p>
            <p v-else-if="boardFilter==='hot'">Chưa có tin nhận tương tác.</p>
            <p v-else>Chưa có tin đang hiển thị ở mục này. Bạn có thể mở bảng tin để đăng bài.</p>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.home-community {
  box-sizing: border-box;
  margin: 0;
  inline-size: 100%;
  max-inline-size: none;
  padding: var(--commerce-section-gap) calc(max(0px, (100% - var(--container-max-width)) / 2) + var(--commerce-page-gutter));
  background: var(--home-community-ground, var(--commerce-canvas));
}
.home-community > .container { inline-size: 100%; max-inline-size: none; margin: 0; padding: 0; }
.community-panel {
  --community-ink: color-mix(in srgb,var(--commerce-status-info) 66%,var(--commerce-ink));
  --community-tint: var(--commerce-promo-gold);
  display: grid;
  grid-template-columns: minmax(285px, 1fr) minmax(0, 1.95fr);
  min-inline-size: 0;
  border-radius: var(--commerce-panel-radius);
  overflow: hidden;
  border: 1px solid color-mix(in srgb, var(--community-ink) 30%, var(--commerce-paper));
  background: color-mix(in srgb, var(--community-ink) 5%, var(--commerce-paper));
}
.community-market {
  --community-ink: var(--commerce-action-hover);
  display: grid;
  gap: 12px;
  min-inline-size: 0;
}
.community-market-heading {
  display: flex;
  flex-wrap: wrap;
  align-items: end;
  justify-content: space-between;
  gap: 8px;
  color: var(--commerce-ink);
}
.community-market-kicker {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0 0 5px;
  color: var(--commerce-action-hover);
  font: 750 var(--commerce-caption-size)/1.35 var(--font-body);
  letter-spacing: .06em;
}
.community-market-heading h2 {
  margin: 0;
  font: italic 850 clamp(26px, 2.8vw, 40px)/1.12 var(--font-heading);
  letter-spacing: -.035em;
}
.home-community--v1 .community-market-heading h2 {font:italic var(--font-bold) var(--text-2xl)/var(--leading-tight) var(--font-heading);}
.home-community--v1 .community-market-kicker {font-weight:var(--font-semibold);}
.community-market-heading h2 span { color: var(--commerce-action-hover); }
.community-panel--market {
  --community-ink: var(--commerce-action-hover);
  grid-template-columns: minmax(230px, .8fr) minmax(0, 2.2fr);
  --stall-tone: var(--commerce-action-hover);
  --stall-ink: var(--commerce-paper);
  background: var(--commerce-paper);
  border-color: color-mix(in srgb, var(--stall-tone) 45%, var(--commerce-paper));
}
.community-panel--market[data-store-tone="orange"] {
  --stall-tone: var(--accent);
  --stall-ink: var(--commerce-ink);
}
.community-panel--market[data-store-tone="navy"] { --stall-tone: var(--commerce-status-info); }
.community-panel--market[data-store-tone="green"] { --stall-tone: var(--commerce-success); }
.community-panel--market[data-store-tone="purple"] {
  --stall-tone: color-mix(in srgb, var(--commerce-status-info) 55%, var(--commerce-action));
}
.community-panel--mirror { grid-template-columns: minmax(0,2.2fr) minmax(230px,.8fr); }
.community-panel--one { grid-template-columns: minmax(230px,1fr) minmax(210px,27%); }
.community-panel--one.community-panel--mirror { grid-template-columns: minmax(210px,27%) minmax(230px,1fr); }
.community-panel--two { grid-template-columns: minmax(230px,1fr) minmax(0,1.3fr); }
.community-panel--two.community-panel--mirror { grid-template-columns: minmax(0,1.3fr) minmax(230px,1fr); }
.community-panel--mirror .community-stall-intro { grid-column: 2; grid-row: 1; }
.community-panel--mirror .community-stall-content { grid-column: 1; grid-row: 1; }
.community-stall-intro {
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  text-align: center;
  container-type: inline-size;
  padding: 60px clamp(16px,2vw,28px) 20px;
  gap: 8px;
  min-inline-size: 0;
  background: var(--stall-tone);
  color: var(--stall-ink);
}
.community-stall-awning {
  display: grid;
  grid-template-columns: repeat(7,minmax(0,1fr));
  position: absolute;
  inset: 0 0 auto;
}
.community-stall-awning span {
  block-size: clamp(38px,4vw,50px);
  border-radius: 0 0 999px 999px;
  background: linear-gradient(180deg, color-mix(in srgb,var(--stall-tone) 78%,var(--commerce-paper)),var(--stall-tone));
  box-shadow: 0 4px 6px color-mix(in srgb,var(--commerce-ink) 12%,transparent);
}
.community-stall-awning span:nth-child(n+8) { display: none; }
@container (min-width: 430px) {
  .community-stall-awning { grid-template-columns: repeat(11,minmax(0,1fr)); }
  .community-stall-awning span:nth-child(n+8) { display: block; }
}
.community-stall-awning span:nth-child(even) {
  background: linear-gradient(180deg,var(--commerce-paper),color-mix(in srgb,var(--commerce-paper) 75%,var(--commerce-line)));
}
.community-stall-kicker {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0;
  color: var(--stall-ink);
  font: 750 var(--commerce-caption-size)/1.3 var(--font-body);
  letter-spacing: .04em;
}
.community-stall-intro h3 {
  margin: 0;
  color: var(--stall-ink);
  font: 850 clamp(22px,2vw,30px)/1.12 var(--font-heading);
  letter-spacing: -.025em;
  overflow-wrap: anywhere;
}
.community-stall-description {
  margin: 0;
  max-inline-size: 32ch;
  color: var(--stall-ink);
  font: 500 var(--commerce-body-size)/1.5 var(--font-body);
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
  overflow-wrap: anywhere;
}
.community-stall-cta {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  min-block-size: var(--commerce-touch);
  margin-block-start: 4px;
  padding: 0 14px;
  color: var(--commerce-ink);
  background: var(--commerce-paper);
  border-radius: 999px;
  text-decoration: none;
  font: 750 var(--commerce-caption-size)/1.3 var(--font-body);
}
.home-community--v1 .community-stall-kicker {font-weight:var(--font-semibold);}
.home-community--v1 .community-stall-intro h3 {font-weight:var(--font-bold);font-size:var(--text-xl);}
.home-community--v1 .community-stall-description {font-weight:var(--font-regular);}
.home-community--v1 .community-stall-cta {font-weight:var(--font-semibold);}
.community-stall-cta:hover { background: var(--commerce-promo-gold); color: var(--commerce-ink); }
.community-stall-cta:focus-visible { outline: 2px solid var(--stall-ink); outline-offset: 3px; }
.community-market-feedback {
  color: var(--commerce-action-hover);
  background: var(--commerce-paper);
  border-radius: var(--commerce-control-radius);
  margin: 0;
  padding: 10px 12px;
  font: 600 var(--commerce-caption-size)/1.5 var(--font-body);
}
.community-content.community-stall-content { padding: clamp(10px,1.25vw,18px); }
.community-content.community-stall-content .community-offers {
  display: flex;
  align-items: stretch;
  justify-content: center;
  gap: 10px;
}
.community-stall-content .community-offers > .product-card { flex: 0 0 calc((100% - 20px) / 3); max-inline-size: 280px; }
.home-community--v1 .community-panel--market .community-offers { overflow-x:auto; scroll-snap-type:x proximity; }
.home-community--v1 .community-offers > * { scroll-snap-align:start; }
.community-panel--one .community-stall-content .community-offers > .product-card { flex-basis: 100%; }
.community-panel--two .community-stall-content .community-offers > .product-card { flex-basis: calc((100% - 10px) / 2); }
.community-panel--board {
  --community-ink: var(--home-board-stage);
  grid-template-columns: minmax(0, 1.95fr) minmax(285px, 1fr);
  background: transparent;
  border: 0;
  border-radius: 0;
}
.community-panel--board .community-content { padding-inline: 0; }
.community-panel--board .community-content-head :is(h3, a),
.community-panel--board .community-status,
.community-panel--board .community-status p,
.community-panel--board .community-note { color: var(--commerce-paper); }
.community-panel--board .community-note a,
.community-panel--board .community-retry { color: var(--community-tint); }
.community-panel--board .community-filters :is(button,a) {
  color: var(--commerce-paper);
  background: transparent;
  border-color: color-mix(in srgb,var(--commerce-paper) 65%,transparent);
}
.community-panel--board .community-filters button[aria-pressed="true"] {
  background: var(--community-tint);
  color: var(--commerce-ink);
  border-color: var(--community-tint);
}
.community-panel--board .community-filters :is(button,a):not([aria-pressed="true"]):hover { border-color: var(--community-tint); }
.community-panel--board .community-content :is(button,a):focus-visible,
.community-panel--board .community-note a:focus-visible { outline-color: var(--community-tint); }
.community-panel--board .community-banner { grid-column: 2; grid-row: 1; }
.community-panel--board .community-content { grid-column: 1; grid-row: 1; }
.community-banner {
  isolation: isolate;
  position: relative;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
  gap: 12px;
  padding: clamp(20px, 2.6vw, 36px);
  color: var(--commerce-paper);
  background: transparent;
  min-block-size: 250px;
}
.community-banner > :is(p,h2,a,span) { position: relative; z-index: 1; }
.community-eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  margin: 0;
  color: var(--community-tint);
  text-transform: uppercase;
  font: 750 var(--commerce-caption-size)/1.35 var(--font-body);
  letter-spacing: .055em;
}
.community-banner h2 {
  margin: 0;
  color: var(--commerce-paper);
  font: italic 850 clamp(30px, 3vw, 46px)/1.06 var(--font-heading);
  letter-spacing: -.035em;
}
.community-banner h2 span { color: var(--community-tint); }
.community-description {
  margin: 0;
  max-inline-size: 33ch;
  color: var(--commerce-paper);
  font: 500 var(--commerce-body-size)/1.55 var(--font-body);
  overflow-wrap: anywhere;
}
.community-cta {
  display: inline-flex;
  justify-content: center;
  align-items: center;
  gap: var(--space-2);
  min-block-size: var(--commerce-touch);
  padding: 0 14px;
  margin-top: 2px;
  background: var(--community-tint);
  color: var(--commerce-ink);
  font: 750 var(--commerce-caption-size)/1.35 var(--font-body);
  text-decoration: none;
  border-radius: 999px;
}
.community-cta:hover { background: color-mix(in srgb,var(--community-tint) 80%,var(--commerce-paper)); }
.community-cta:focus-visible { outline: 2px solid var(--commerce-paper); outline-offset: 3px; }
.community-banner-caption {
  color: var(--commerce-paper);
  font: 600 10px/1.4 var(--font-body);
  letter-spacing: .07em;
  margin-top: 5px;
}
.community-board-mark {
  display: flex;
  align-items: center;
  gap: 5px;
  position: absolute;
  inset-inline-end: 12px;
  inset-block-end: 16px;
  rotate: -12deg;
  color: color-mix(in srgb,var(--commerce-paper) 22%,transparent);
  z-index: -1;
}
.community-board-mark span {
  display: grid;
  place-items: center;
  inline-size: 50px;
  block-size: 50px;
  border-radius: 15px 15px 15px 3px;
  border: 1px solid currentColor;
}
.community-content {
  min-inline-size: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: clamp(14px, 1.8vw, 24px);
  color: var(--commerce-ink);
}
.community-content-head {
  display: flex; justify-content: space-between; align-items: center; gap: var(--space-2);
}
.community-content-head h3 {
  margin: 0;
  color: var(--community-ink);
  font: 750 clamp(16px, 1.4vw, 21px)/1.25 var(--font-heading);
}
.community-all {
  min-block-size: var(--commerce-touch);
  display: inline-flex;
  gap: 4px;
  align-items: center;
  color: var(--community-ink);
  white-space: nowrap;
  text-decoration: none;
  font: 700 var(--commerce-caption-size)/1.3 var(--font-body);
}
.community-all:hover { text-decoration: underline; }
.community-filters {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
}
.community-filters :is(button,a) {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-block-size: var(--commerce-touch);
  padding-inline: 12px;
  border: 1px solid color-mix(in srgb,var(--community-ink) 22%,var(--commerce-paper));
  border-radius: 999px;
  text-decoration: none;
  background: var(--commerce-paper);
  color: var(--community-ink);
  font: 650 var(--commerce-caption-size)/1.3 var(--font-body);
}
.community-filters button[aria-pressed="true"] {
  background: var(--community-ink); color: var(--commerce-paper); border-color: var(--community-ink);
}
.community-filters :is(button,a):not([aria-pressed="true"]):hover { border-color: var(--community-ink); }
.community-content .community-offers {
  display: grid;
  grid-template-columns: repeat(3,minmax(0,1fr));
  align-items: stretch;
  gap: 10px;
  margin: 0;
  min-width: 0;
}
.community-offers > * { min-inline-size: 0; }
.community-status {
  display: flex;
  flex: 1;
  flex-wrap: wrap;
  align-content: center;
  align-items: center;
  justify-content: center;
  gap: 8px 12px;
  min-block-size: 112px;
  padding-block: 16px;
  text-align: center;
  color: var(--community-ink);
}
.community-status p { margin: 0; color: var(--commerce-muted); font: 500 var(--commerce-caption-size)/1.5 var(--font-body); }
.community-open-store {display:grid;grid-template-columns:minmax(0,1fr);justify-items:center;gap:var(--space-2);flex-basis:100%;}
.community-open-store .community-open-store-cta {background:var(--cta-primary-bg);color:var(--cta-primary-text);margin:0;}
.community-open-store .community-open-store-cta:hover {background:var(--cta-primary-hover);color:var(--cta-primary-text);}
.home-community--v1 .community-status p {font-weight:var(--font-regular);}
.home-community--v1 .community-filters button[aria-pressed="true"] {background:var(--selection-bg);border-color:var(--selection-border);color:var(--selection-text);}
.community-retry { min-block-size: var(--commerce-touch); padding-inline: 12px; color: var(--commerce-action-hover); font-weight: 700; }
.community-posts, .community-topics { display: grid; gap: 8px; padding: 0; margin: 0; list-style: none; }
.community-post, .community-topics a {
  display: grid;
  gap: 10px;
  align-items: center;
  min-block-size: 60px;
  background: var(--commerce-paper);
  border: 1px solid var(--v1-border);
  border-radius: var(--commerce-control-radius);
  padding: 10px;
  text-decoration: none;
  color: var(--community-ink);
}
.community-post {
  grid-template-columns: 36px minmax(0, 1fr) auto 16px;
  min-block-size: 74px;
}
.community-post-avatar {
  display: grid;
  place-items: center;
  inline-size: 36px;
  block-size: 36px;
  background: color-mix(in srgb,var(--community-ink) 8%,var(--commerce-paper));
  border-radius: 50%;
}
.community-post-copy, .community-topics a > span { display: grid; gap: 3px; min-width: 0; }
.community-post-copy strong {
  overflow-wrap: anywhere;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  color: var(--commerce-ink);
  font: 750 var(--commerce-body-size)/1.3 var(--font-body);
}
.community-post-copy :is(small,span), .community-topics small {
  color: var(--commerce-muted);
  font: 500 var(--commerce-caption-size)/1.3 var(--font-body);
}
.community-post-reactions { display: grid; align-items: center; gap: 4px; font: 650 var(--commerce-caption-size)/1.3 var(--font-body); }
.community-post-reactions span { display: flex; gap: 4px; align-items: center; }
.community-post:hover, .community-topics a:hover { border-color: var(--community-ink); }
.community-topics { grid-template-columns: repeat(3,minmax(0,1fr)); }
.community-topics a {
  grid-template-columns: auto minmax(0,1fr) auto;
  min-block-size: 85px;
}
.community-topics b { font: 750 var(--commerce-caption-size)/1.3 var(--font-body); }
.community-note {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 6px;
  margin: 0;
  color: var(--commerce-muted);
  font: 500 var(--commerce-caption-size)/1.5 var(--font-body);
}
.community-note a { color: var(--community-ink); font-weight: 750; text-decoration: underline; }
.community-note a:focus-visible, .community-content :is(button,a):focus-visible {
  outline: 2px solid var(--commerce-focus); outline-offset: 2px;
}
/* Preserve the catalogue's desktop card width. V1 reserves the same
   three-card rail for every stall; legacy V2/V3 count variants are unchanged. */
@media (min-width: 1280px) {
  .community-market { container-type: inline-size; }
  .community-panel--market {
    --stall-card-width: calc((100cqw - (var(--v1-wide-card-count) - 1) * var(--v1-wide-card-gap)) / var(--v1-wide-card-count));
    --stall-rail-padding: clamp(10px,1.25vw,18px);
    --stall-card-rail: calc(3 * var(--stall-card-width) + 20px + 2 * var(--stall-rail-padding));
  }
  .community-panel--one { --stall-card-rail: calc(var(--stall-card-width) + 2 * var(--stall-rail-padding)); }
  .community-panel--two { --stall-card-rail: calc(2 * var(--stall-card-width) + 10px + 2 * var(--stall-rail-padding)); }
  .community-panel--market, .community-panel--one, .community-panel--two {
    grid-template-columns: minmax(0,1fr) minmax(0,var(--stall-card-rail));
  }
  .community-panel--market.community-panel--mirror,
  .community-panel--one.community-panel--mirror,
  .community-panel--two.community-panel--mirror {
    grid-template-columns: minmax(0,var(--stall-card-rail)) minmax(0,1fr);
  }
  .community-panel--market .community-stall-content .community-offers > .product-card {
    flex-basis: var(--stall-card-width);
    max-inline-size: var(--stall-card-width);
  }
  .community-stall-intro h3 { font-size: clamp(25px,2.3vw,34px); }
}
/* V1 awning occupies the remaining standard slot; keep fixed widths even
   when only one offer exists. Native scroll exposes offers beyond the row. */
@media (min-width: 1024px) {
  .home-community--v1 .community-panel--market {
    --stall-product-slots: calc(var(--commerce-product-columns) - 1);
    --stall-rail-padding: clamp(10px,1.25vw,18px);
    --stall-intro-width: calc((100% - (var(--commerce-product-columns) - 1) * var(--commerce-grid-gap)) / var(--commerce-product-columns) + var(--commerce-grid-gap) - 2 * var(--stall-rail-padding));
    grid-template-columns:minmax(0,var(--stall-intro-width)) minmax(0,1fr);
  }
  .home-community--v1 .community-panel--market.community-panel--mirror {
    grid-template-columns:minmax(0,1fr) minmax(0,var(--stall-intro-width));
  }
  .home-community--v1 .community-panel--market .community-offers {
    gap:var(--commerce-grid-gap);
    justify-content:safe center;
  }
  .home-community--v1 .community-panel--market .community-offers > .product-card {
    flex:0 0 calc((100% - (var(--stall-product-slots) - 1) * var(--commerce-grid-gap)) / var(--stall-product-slots));
    max-inline-size:calc((100% - (var(--stall-product-slots) - 1) * var(--commerce-grid-gap)) / var(--stall-product-slots));
  }
  .home-community--v1 .community-stall-intro {padding-inline:var(--space-3);}
  .home-community--v1 .community-stall-intro h3 {font-size:var(--text-xl);}
  .home-community--v1 .community-stall-cta {max-inline-size:100%;padding-inline:var(--space-2);white-space:normal;}
}
.community-swipe-cue { display: none; }
@media (min-width:1024px) {
  .home-community--v1 .community-swipe-cue { display:inline-flex; align-items:center; justify-content:flex-end; align-self:flex-end; gap:4px; min-block-size:var(--commerce-touch); border:0; background:transparent; color:var(--link-default); font:var(--font-semibold) var(--text-xs)/var(--leading-tight) var(--font-body); }
  .home-community--v1 .community-panel--market:is([data-offer-count="0"],[data-offer-count="1"],[data-offer-count="2"],[data-offer-count="3"]) .community-swipe-cue {display:none;}
}
@media (min-width:1280px) {
  @container commerce-card-rail (min-width:1000px) {
    .home-community--v1 .community-panel--market[data-offer-count="4"] .community-swipe-cue {display:none;}
  }
}
@media (min-width:1440px) {
  @container commerce-card-rail (min-width:1280px) {
    .home-community--v1 .community-panel--market[data-offer-count="5"] .community-swipe-cue {display:none;}
  }
}
@media (max-width: 1023px) {
  .community-panel, .community-panel--board { grid-template-columns: minmax(240px, 1fr) minmax(0, 1.7fr); }
  .community-panel--board .community-banner, .community-panel--board .community-content { grid-column: auto; grid-row: auto; }
  .community-panel--market { grid-template-columns: minmax(195px,.9fr) minmax(0,1.7fr); }
  .community-panel--mirror { grid-template-columns: minmax(0,1.7fr) minmax(195px,.9fr); }
  .community-panel--one { grid-template-columns: minmax(195px,1fr) minmax(180px,36%); }
  .community-panel--one.community-panel--mirror { grid-template-columns:minmax(180px,36%) minmax(195px,1fr); }
  .community-panel--two { grid-template-columns: minmax(195px,1fr) minmax(0,1.7fr); }
  .community-panel--two.community-panel--mirror { grid-template-columns:minmax(0,1.7fr) minmax(195px,1fr); }
  .community-content .community-offers {
    grid-template-columns: repeat(2, minmax(0,1fr));
    grid-auto-columns: calc((100% - 10px) / 2);
    grid-auto-flow: column;
    overflow-x: auto;
    scroll-snap-type: x proximity;
  }
  .community-content.community-stall-content .community-offers { justify-content: flex-start; }
  .community-stall-content .community-offers > .product-card { flex-basis: calc((100% - 10px) / 2); }
  .community-panel--one .community-content.community-stall-content .community-offers,
  .home-community--v1 .community-panel--market:is([data-offer-count="1"],[data-offer-count="2"]) .community-content.community-stall-content .community-offers { justify-content: center; }
  .community-offers > * { scroll-snap-align: start; }
  .community-swipe-cue {
    display: inline-flex;
    align-self: flex-end;
    align-items: center;
    justify-content: flex-end;
    gap: 4px;
    min-block-size: var(--commerce-touch);
    padding: 0 4px;
    color: var(--commerce-muted);
    font: 650 var(--commerce-caption-size)/1.3 var(--font-body);
    background: transparent;
    border: 0;
  }
  .community-swipe-cue:hover { color: var(--commerce-action-hover); }
  .community-topics { grid-template-columns: minmax(0,1fr); }
  .community-topics a { min-block-size: 54px; }
}
@media (max-width: 767px) {
  .home-community { padding-block: var(--space-3); }
  .community-panel, .community-panel--board, .community-panel--market, .community-panel--mirror,
  .community-panel--one.community-panel--mirror, .community-panel--two.community-panel--mirror { grid-template-columns: minmax(0,1fr); }
  .community-panel--one .community-stall-content .community-offers > .product-card { flex-basis: 58%; max-inline-size: 220px; }
  .community-panel--mirror .community-stall-intro, .community-panel--mirror .community-stall-content { grid-column:auto; grid-row:auto; }
  .community-market { gap: 8px; }
  .community-market-heading h2 { font-size: 28px; }
  .home-community--v1 .community-market-heading h2 {font-size:var(--text-lg);}
  .home-community--v1 .community-stall-intro h3 {font-size:var(--text-md);}
  .community-open-store .community-open-store-cta {grid-column:auto;grid-row:auto;justify-self:center;align-self:center;}
  .community-market-heading .community-filters { min-inline-size: 0; max-inline-size: 100%; }
  .community-stall-intro {
    display: grid;
    grid-template-columns: minmax(0,1fr) auto;
    align-items: center;
    text-align: start;
    padding: 36px 12px 12px;
    gap: 4px 8px;
  }
  .community-stall-awning span { block-size: 25px; }
  .community-stall-kicker { grid-column: 1/-1; font-size: 11px; }
  .community-stall-intro h3 { grid-column: 1; font-size: 20px; }
  .community-stall-description { grid-column: 1; font-size: 12px; line-height: 1.3; max-inline-size: 27ch; -webkit-line-clamp: 2; }
  .community-stall-cta {
    grid-column: 2;
    grid-row: 2/4;
    align-self: center;
    margin: 0;
    min-block-size: var(--commerce-touch);
    padding-inline: 10px;
    font-size: 12px;
    white-space: nowrap;
  }
  .community-stall-cta svg { inline-size: 14px; flex: none; }
  .community-content.community-stall-content { padding: 8px; gap: 0; }
  .community-stall-content .community-offers { padding-block-end: 4px; }
  .community-banner { min-block-size: 0; padding: 16px; gap: 8px; }
  .community-banner h2 { font-size: 29px; }
  .community-banner h2 br { display: none; }
  .community-banner-caption { display: none; }
  .community-description { font-size: 13px; max-inline-size: 34ch; }
  .community-content { gap: 8px; padding: 12px; }
  .community-content-head h3 { font-size: 16px; }
  .community-filters { gap: 5px; overflow-x: auto; flex-wrap: nowrap; padding: 2px; }
  .community-filters > * { flex: none; white-space: nowrap; }
  .community-topics a { padding: 8px; }
  .community-post { grid-template-columns: 32px minmax(0,1fr) auto; padding: 8px; gap: 7px; }
  .community-post-avatar { width: 32px; height: 32px; }
  .community-post-arrow { display: none; }
}
/* Avoid forcing long seller names into an unreadable 100px column. */
@media (max-width:359px) {
  .community-stall-intro { grid-template-columns: minmax(0,1fr); }
  .community-stall-cta { grid-column: 1; grid-row: auto; justify-self: start; }
}
</style>
