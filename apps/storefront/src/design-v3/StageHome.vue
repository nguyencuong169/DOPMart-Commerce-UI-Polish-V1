<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, type Directive } from 'vue';
import { ArrowRight, Handshake, MessageSquare, Search, Store, Utensils } from '@lucide/vue';
import { RouterLink, useRouter } from 'vue-router';
import HeroBanner from '../components/home/HeroBanner.vue';
import EmptyState from '../components/common/EmptyState.vue';
import ProductArtworkImage from '../components/common/ProductArtworkImage.vue';
import { PRODUCT_CARD_SIZES } from '../../../product-artwork-variants';
import StageCard from './StageCard.vue';
import StageMood from './StageMood.vue';
import MotionTrack from './MotionTrack.vue';
import { products, comboCardArtwork, loadProducts, loadCategories, loadCombos, loading, error, hasCatalogSnapshot, loadPartnerStores, partnerStores, partnerStoresLoading, partnerStoresError, hasPartnerStoresSnapshot } from '../stores/catalog';
import { formatMoney } from '../utils/formatMoney';
import { connected, request } from '../services/customer';
import { dealsState, saveVoucher } from '../stores/deals';
import { pickHeadlineOffer, pickSpotlightCombo, comboDealsOf, maxComboSaving } from '../utils/promoSpotlight';
import { discountPercent } from '../utils/discountPercent';
import { deepestDiscountFirst, newestFirst } from '../utils/homeShelfOrder';
import { offerAvailable, pickVaried, stageArtwork, stageAvailable, stageOnSale, type HomeOffer } from './stageMerchandising';
import { stageTones } from './packTone';
import { fillComboRows } from '../utils/comboRows';
import { useComboColumns } from '../composables/useComboColumns';

const motionPaused = ref(false);
let stageMotionObserver: IntersectionObserver | undefined;
// Keep all four mock motions, but do not spend frames on off-screen stages.
const vStageMotion: Directive<HTMLElement> = {
  mounted(el) {
    if (!('IntersectionObserver' in window)) return;
    stageMotionObserver ??= new IntersectionObserver(entries => {
      for (const entry of entries) {
        (entry.target as HTMLElement).dataset.stageMotion = entry.isIntersecting ? 'live' : 'idle';
      }
    }, {rootMargin:'96px 0px'});
    el.dataset.stageMotion = 'idle';
    stageMotionObserver.observe(el);
  },
  unmounted(el) { stageMotionObserver?.unobserve(el); },
};
const offers = ref<HomeOffer[]>([]);
const clock = ref(Date.now());
const offerPhase = ref<'loading'|'ready'|'error'>('loading');
const eligibleOffers = computed(() => offers.value.filter(p => offerAvailable(p, clock.value)));
const offer = computed(() => {
  const pick = pickHeadlineOffer(eligibleOffers.value);
  return eligibleOffers.value.find(p=>p.code===pick?.code);
});
let offerLoading=false;
let disposed=false;
let voucherClock: ReturnType<typeof setTimeout> | undefined;
const router = useRouter();
const offerSaved = computed(() => !!offer.value && dealsState.saved.includes(offer.value.code));
const offerFeedback = ref('');
const expiryFormat = new Intl.DateTimeFormat('vi-VN', { dateStyle:'short', timeStyle:'short', timeZone:'Asia/Ho_Chi_Minh' });
const offerExpiry = computed(() => {
  const stamp = Date.parse(offer.value?.endsAt ?? '');
  return Number.isFinite(stamp) ? expiryFormat.format(stamp) : '';
});
const timeLeft = computed(() => {
  const minutes = Math.ceil((Date.parse(offer.value?.endsAt ?? '') - clock.value) / 60000);
  if (!Number.isFinite(minutes) || minutes <= 0) return [];
  return [
    { value: Math.floor(minutes / 1440), unit: 'ngày' },
    { value: Math.floor(minutes / 60) % 24, unit: 'giờ' },
    { value: minutes % 60, unit: 'phút' },
  ];
});
const ordinary = computed(() => products.filter(p=>p.category!=='combo' && stageAvailable(p)));
const deals = computed(() => ordinary.value.filter(stageOnSale).sort((a,b)=>deepestDiscountFirst(stageArtwork(a),stageArtwork(b))).slice(0,5));
const fresh = computed(() => pickVaried(ordinary.value.filter(p=>p.homeShelf==='new'||(p.homeShelf===undefined&&p.isNew&&!stageOnSale(p))).sort(newestFirst),3));
const comboColumns = useComboColumns();
/** Products shown on a combo card. The card is that many columns wide, so packs stay one size. */
const comboSize = (p: (typeof products)[number]) => Math.max(2, comboCardArtwork.value.get(p.id)?.items.length ?? 0);
// Two full rows on a desktop: one combo of each size first, then whatever closes the rows.
const combos = computed(() => {
  const available = products.filter(p => p.category==='combo' && stageAvailable(p) && p.id !== spotlight.value?.id);
  const picked: typeof available = [];
  for (const sizes of comboColumns.value === 6 ? [[4,2],[3,3],[4,2],[2,2,2]] : [[2,2],[3],[4],[3],[2,2],[4]]) {
    const row = sizes.map((size, i) => available.filter(p => !picked.includes(p) && comboSize(p) === size)[sizes.slice(0, i).filter(s => s === size).length]);
    if (row.every(Boolean) && picked.length < 4) picked.push(...row.filter(p => !!p));
  }
  return fillComboRows(picked.length ? picked : available.slice(0, 4), comboSize, comboColumns.value);
});
const comboDeals = computed(() => comboDealsOf(products.filter(stageAvailable)));
const voucherEmpty = computed(() => offerPhase.value === 'ready' && eligibleOffers.value.length === 0);
const comboEmpty = computed(() => hasCatalogSnapshot.value && !loading.value && !error.value
  && !products.some(p => p.category === 'combo' && stageAvailable(p)));
const storesEmpty = computed(() => hasPartnerStoresSnapshot.value && !partnerStoresLoading.value
  && !partnerStoresError.value && partnerStores.length === 0);
const spotlight = computed(() => pickSpotlightCombo(comboDeals.value));
const comboSaving = computed(() => maxComboSaving(comboDeals.value));
function stageDiscount(p: (typeof products)[number]) {
  const { price, oldPrice } = stageArtwork(p);
  return discountPercent(price, oldPrice);
}
const dealSaving = computed(() => Math.max(0,...deals.value.map(stageDiscount)));
// Card papers follow the pack printed on the photo, never the card's position.
const groupPacks = computed(() => pickVaried(ordinary.value, groupSteps.length).map(stageArtwork));
const groupTones = computed(() => stageTones(groupPacks.value));
const groupSteps = [
  {title:'Mời team', note:'Gửi mã nhóm'},
  {title:'Chọn món', note:'Mỗi người tự chọn'},
  {title:'Chốt giỏ', note:'Trưởng nhóm xác nhận'},
  {title:'Nhận hàng', note:'Giao chung đến bàn'},
] as const;
const boardTopics = [
  {title:'Chia sẻ', icon:Handshake},
  {title:'Tìm đồ thất lạc', icon:Search},
  {title:'Giới thiệu món ngon', icon:Utensils},
] as const;
const ticker=computed(()=>offer.value
  ? 'DOP DEALS · MÃ '+offer.value.code+' GIẢM '+offer.value.value+'% · CHỌN COMBO · ĐẶT HÀNG NHÓM'
  : 'DOP MART · DOP NEW · DOP DEALS · DOP COMBO · DỄ CHỌN, NHANH ĐẶT');
async function load() {
  await Promise.all([loadProducts(),loadCategories(),loadCombos(),loadHomeOffer(),loadPartnerStores()]);
}
async function loadHomeOffer() {
  if (offerLoading || disposed) return;
  offerLoading=true;
  offerPhase.value='loading';
  try {
    const result = await request<{ offers: HomeOffer[] }>('/commerce/voucher-catalog');
    if (!Array.isArray(result.offers)) throw new Error('Invalid voucher catalog');
    if (disposed) return;
    offers.value=result.offers;
    clock.value=Date.now();
    offerPhase.value='ready';
    scheduleVoucherClock();
  } catch {
    if (!disposed) { offers.value=[]; offerPhase.value='error'; }
  } finally { offerLoading=false; }
}
async function saveHomeOffer() {
  const code = offer.value?.code;
  if (!code || offerSaved.value || dealsState.walletBusy) return;
  if (!offer.value || !offerAvailable(offer.value, Date.now())) {
    offerFeedback.value = 'Mã vừa hết hạn. Đang cập nhật ưu đãi.';
    await loadHomeOffer();
    return;
  }
  if (!connected.value) {
    await router.push({name:'login',query:{redirect:'/deals#deals-vouchers'}});
    return;
  }
  offerFeedback.value = '';
  if (await saveVoucher(code)) offerFeedback.value = 'Đã lưu mã '+code+'.';
  else {
    offerFeedback.value = 'Chưa lưu được mã. Vui lòng kiểm tra ưu đãi.';
    await loadHomeOffer();
  }
}
function scheduleVoucherClock() {
  clearTimeout(voucherClock);
  if (disposed || !offers.value.length) return;
  // Update the minute-level display without ticking the entire home each second.
  // Wake at the exact next offer boundary if it comes sooner.
  const now = Date.now();
  let delay = 30_000;
  for (const item of offers.value) {
    for (const date of [item.startsAt, item.endsAt]) {
      const delta = date ? Date.parse(date) - now : 0;
      if (delta > 0) delay = Math.min(delay, delta);
    }
  }
  voucherClock = setTimeout(() => {
    const previous = offer.value;
    const oldTime = clock.value;
    clock.value = Date.now();
    const opened = offers.value.some(item => {
      const starts = item.startsAt ? Date.parse(item.startsAt) : NaN;
      return item.status === 'scheduled' && starts > oldTime && starts <= clock.value;
    });
    if (opened || (previous && !offerAvailable(previous, clock.value))) void loadHomeOffer();
    scheduleVoucherClock();
  }, delay);
}
onMounted(() => { void load(); });
onBeforeUnmount(() => {
  disposed=true;
  stageMotionObserver?.disconnect();
  clearTimeout(voucherClock);
});
</script>
<template>
  <main id="storefront-view" class="commerce-home v2-stage-home" :data-stage-paused="motionPaused || undefined" lang="vi" tabindex="-1">
    <div id="top" tabindex="-1"></div>
    <HeroBanner />
    <div v-if="error&&!hasCatalogSnapshot" class="v2-wrap">
      <EmptyState variant="error" title="Chưa tải được sản phẩm" message="Kiểm tra kết nối và thử lại." action-label="Thử lại" @action="load" />
    </div>
    <StageMood v-stage-motion :products="ordinary" :paused="motionPaused" @toggle-motion="motionPaused=!motionPaused" />
    <div v-stage-motion class="v2-ribbon"><span class="v2-ribbon-copy">{{ ticker }}</span><MotionTrack :text="ticker + ' ◆'" /></div>

    <section v-stage-motion class="v2-week" :class="{'v3-week-quiet': voucherEmpty && comboEmpty}" aria-label="Ưu đãi nổi bật">
      <div class="v2-wrap v2-two" :data-combo-count="spotlight ? comboSize(spotlight) : undefined">
        <article class="v2-drop" :class="{'v3-offer-quiet': voucherEmpty}">
          <div class="v2-drop-stub"><small>VOUCHER</small><template v-if="offer"><strong>−{{ offer.value }}%</strong><span>nguyên giá</span></template></div>
          <div class="v2-drop-copy"><p class="v2-kicker">ƯU ĐÃI DOP MART</p><h2>{{ offer?'Giảm '+offer.value+'% món nguyên giá':voucherEmpty?'Chưa có voucher mới':offerPhase==='error'?'Kho mã ưu đãi':offerPhase==='loading'?'Kho mã ưu đãi':'Khám phá mã giảm giá' }}</h2>
            <p v-if="offer">Món lẻ nguyên giá từ {{ formatMoney(offer.minimum) }}. <template v-if="offerExpiry">Đến {{ offerExpiry }}. </template>Không cộng dồn với combo hoặc món đã giảm.</p>
            <div v-if="timeLeft.length" class="v2-offer-clock"><span>Còn</span><span v-for="part in timeLeft" :key="part.unit"><strong>{{ part.value }}</strong>{{ part.unit }}</span></div>
            <div v-if="offerPhase==='loading'" role="status">Đang tải voucher…</div>
            <div v-else-if="offerPhase==='error'" class="v2-voucher-actions"><p role="status">Chưa tải được voucher.</p><button class="v2-act" type="button" @click="loadHomeOffer">Thử lại</button></div>
            <div v-else-if="offer" class="v2-voucher-actions">
              <span class="v2-voucher-code">{{ offer.code }}</span>
              <button class="v2-act v2-voucher-save" :class="{ 'is-saved': offerSaved }" type="button" :disabled="offerSaved||dealsState.walletBusy" @click="saveHomeOffer">{{ offerSaved ? 'Đã lưu mã' : 'Lưu mã' }}</button>
            </div>
            <RouterLink v-else class="v2-act v2-voucher-save" :to="voucherEmpty ? {name:'deals'} : {name:'deals',hash:'#deals-vouchers'}">{{ voucherEmpty ? 'Xem món giảm giá' : 'Xem voucher' }} <ArrowRight :size="17" aria-hidden="true"/></RouterLink>
            <RouterLink v-if="offer&&eligibleOffers.length>1" class="v2-voucher-all" :to="{name:'deals',hash:'#deals-vouchers'}">Xem cả {{ eligibleOffers.length }} mã đang có <ArrowRight :size="16" aria-hidden="true"/></RouterLink>
            <p v-if="offerFeedback" role="status">{{ offerFeedback }}</p>
          </div>
        </article>
        <StageCard v-if="spotlight" :product="spotlight" kind="combo" spotlight/>
        <article v-else class="v2-placeholder" :class="{'v3-offer-quiet': comboEmpty}">
          <h2>DOP Combo</h2>
          <p v-if="comboEmpty">Chưa có combo đang bán.</p>
          <p v-else-if="error" role="status">Chưa cập nhật được combo.</p>
          <p v-else-if="loading || !hasCatalogSnapshot" role="status">Đang tải combo…</p>
          <RouterLink :to="comboEmpty ? {name:'catalog',query:{category:'all'}} : {name:'catalog',query:{category:'combo'}}">{{ comboEmpty ? 'Xem sản phẩm' : 'Xem combo' }} <ArrowRight :size="16" aria-hidden="true"/></RouterLink>
        </article>
      </div>
    </section>

    <section v-if="fresh.length" id="new-shelf" class="v2-shelf v2-new" aria-labelledby="v2-new-heading">
      <div class="v2-wrap">
        <div class="v2-section-head"><div><p class="v2-kicker">TIẾT MỤC MỚI</p><h2 id="v2-new-heading">Vừa lên sân khấu</h2></div><RouterLink :to="{name:'catalog',query:{quick:'new'}}">Xem cả chương trình <ArrowRight :size="18" aria-hidden="true"/></RouterLink></div>
        <div class="v2-grid v2-grid-three"><StageCard v-for="p in fresh" :key="p.id" :product="p" kind="new" /></div>
      </div>
    </section>
    <section v-if="deals.length" v-stage-motion id="sale-shelf" class="v2-shelf v2-deals" aria-labelledby="v2-deals-heading">
      <div class="v2-wrap">
        <div class="v2-section-head"><div><p class="v2-kicker">{{ dealSaving ? 'GIẢM ĐẾN '+dealSaving+'%' : 'MÓN ĐANG GIẢM GIÁ' }}</p><h2 id="v2-deals-heading">DOP Deals</h2></div><RouterLink :to="{name:'deals'}">Xem tất cả <ArrowRight :size="18" aria-hidden="true"/></RouterLink></div>
        <div class="v2-grid v2-grid-five"><StageCard v-for="p in deals" :key="p.id" :product="p" kind="deal" /></div>
      </div>
    </section>
    <section v-if="combos.length" v-stage-motion id="combo-shelf" class="v2-shelf v2-combos" aria-labelledby="v2-combo-heading">
      <MotionTrack class="v2-wordmark" text="COMBO DUO" />
      <div class="v2-wrap">
        <div class="v2-section-head"><div><p class="v2-kicker">{{ comboSaving ? 'RẺ HƠN MUA LẺ ĐẾN '+comboSaving+'%' : 'CHỌN THEO CẶP' }}</p><h2 id="v2-combo-heading">DOP Combo</h2></div><RouterLink :to="{name:'catalog',query:{category:'combo'}}">Xem tất cả combo <ArrowRight :size="18" aria-hidden="true"/></RouterLink></div>
        <div class="v2-grid v2-combo-rows"><StageCard v-for="p in combos" :key="p.id" :product="p" kind="combo" /></div>
      </div>
    </section>
    <section v-stage-motion class="v2-shelf v2-group" aria-labelledby="v2-group-heading">
      <div class="v2-wrap v2-two">
        <div><p class="v2-kicker">ĐẶT HÀNG NHÓM</p><h2 id="v2-group-heading">Một người đặt.<br><em>Cả team chọn.</em></h2>
          <p>Chia sẻ giỏ để mỗi người tự chọn món. Trưởng nhóm kiểm tra và chốt đơn chung.</p>
          <div class="v2-group-entry-actions">
            <RouterLink class="v2-act v2-group-create" :to="{name:'group-orders',hash:'#v2-group-create'}">Tạo nhóm</RouterLink>
            <RouterLink class="v2-act v2-group-join" :to="{name:'group-orders',hash:'#v2-group-join'}">Nhập mã nhóm</RouterLink>
          </div>
        </div>
        <div class="v2-ensemble"><div v-for="(step,i) in groupSteps" :key="step.title" data-v2-tone="pack" :style="groupTones[i]"><span class="v2-ensemble-slot"><ProductArtworkImage v-if="groupPacks[i]" :product="groupPacks[i]" alt="" :responsive-sizes="PRODUCT_CARD_SIZES"/></span><strong>{{ step.title }}</strong><small>{{ step.note }}</small></div></div>
      </div>
    </section>
    <section class="v2-shelf v2-shops" :class="{'v3-shops-quiet': storesEmpty}" aria-labelledby="v2-shops-heading">
      <div class="v2-wrap v2-two">
        <div class="v2-shops-copy">
          <p class="v2-kicker">GIAN HÀNG ĐỒNG NGHIỆP</p>
          <h2 id="v2-shops-heading">Món quê cũng lên sân khấu</h2>
          <p>{{ storesEmpty ? 'Chưa có gian hàng liên kết mở kệ. Bạn có thể là đồng nghiệp đầu tiên đăng ký.' : 'Quầy riêng cho món nhà làm và đặc sản quê của đồng nghiệp.' }}</p>
          <RouterLink class="v2-act" :to="storesEmpty ? {name:'seller'} : '/community#v2-office-shops'">{{ storesEmpty ? 'Đăng ký gian hàng' : 'Xem gian hàng' }} <ArrowRight :size="17" aria-hidden="true"/></RouterLink>
        </div>
        <div v-if="!storesEmpty" class="v2-stall">
          <span class="v2-stall-awning" aria-hidden="true"><i v-for="n in 7" :key="n" /></span>
          <div class="v2-stall-counter"><Store :size="44" :stroke-width="1.5" aria-hidden="true"/><p>{{ partnerStoresLoading ? 'Đang tải gian hàng…' : partnerStoresError ? 'Chưa cập nhật được gian hàng.' : 'Xem các gian hàng và giờ nhận đơn.' }}</p></div>
        </div>
      </div>
    </section>
    <section class="v2-shelf v2-board" aria-labelledby="v2-board-heading">
      <div class="v2-wrap v2-two">
        <div class="v2-board-copy">
          <p class="v2-kicker">RAO VẶT</p>
          <h2 id="v2-board-heading">Bảng tin của cả công ty</h2>
          <p>Đăng tin mua bán, trao đổi hoặc tặng đồ cho đồng nghiệp ở mọi tầng.</p>
          <RouterLink class="v2-act v2-board-link" to="/rao-vat">Xem rao vặt <ArrowRight :size="17" aria-hidden="true"/></RouterLink>
        </div>
        <ul class="v2-board-notes"><li v-for="topic in boardTopics" :key="topic.title"><component :is="topic.icon" :size="30" :stroke-width="1.6" aria-hidden="true"/><strong>{{ topic.title }}</strong></li></ul>
      </div>
    </section>
  </main>
</template>
