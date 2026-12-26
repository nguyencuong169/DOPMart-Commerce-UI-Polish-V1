<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, type Directive } from 'vue';
import { ArrowRight, Store, MessageSquare } from '@lucide/vue';
import { RouterLink, useRouter } from 'vue-router';
import HeroBanner from '../components/home/HeroBanner.vue';
import EmptyState from '../components/common/EmptyState.vue';
import ProductArtworkImage from '../components/common/ProductArtworkImage.vue';
import { PRODUCT_CARD_SIZES } from '../../../product-artwork-variants';
import StageCard from './StageCard.vue';
import StageMood from './StageMood.vue';
import MotionTrack from './MotionTrack.vue';
import { products, loadProducts, loadCategories, loadCombos, loading, error, hasCatalogSnapshot } from '../stores/catalog';
import { formatMoney } from '../utils/formatMoney';
import { connected, request } from '../services/customer';
import { dealsState, saveVoucher } from '../stores/deals';
import { pickHeadlineOffer, pickSpotlightCombo, comboDealsOf, maxComboSaving } from '../utils/promoSpotlight';
import { homeUnitDisplay } from '../utils/homeSaleUnit';
import { discountPercent } from '../utils/discountPercent';
import { offerAvailable, stageAvailable, stageComboShelf, stageUnit, type HomeOffer } from './stageMerchandising';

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
const deals = computed(() => ordinary.value.filter(p=>(p.homeShelf==='sale'||p.homeShelf===undefined)&&stageHasDiscount(p)).slice(0,5));
const fresh = computed(() => ordinary.value.filter(p=>p.homeShelf==='new'||(p.homeShelf===undefined&&p.isNew&&!deals.value.includes(p))).slice(0,3));
const combos = computed(() => stageComboShelf(products.filter(p=>p.category==='combo' && stageAvailable(p)).slice(0,4)));
const comboDeals = computed(() => comboDealsOf(products.filter(stageAvailable)));
const spotlight = computed(() => pickSpotlightCombo(comboDeals.value));
const comboSaving = computed(() => maxComboSaving(comboDeals.value));
function stageHasDiscount(p: (typeof products)[number]) {
  const {price, oldPrice} = homeUnitDisplay(p);
  return oldPrice != null && oldPrice > price;
}
function stageDiscount(p: (typeof products)[number]) {
  const unit = stageUnit(p);
  return discountPercent(unit?.price ?? p.price, unit ? unit.oldPrice : p.oldPrice);
}
const dealSaving = computed(() => Math.max(0,...deals.value.map(stageDiscount)));
const groupSteps = [
  {title:'Mời team', note:'Gửi mã nhóm'},
  {title:'Chọn món', note:'Mỗi người tự chọn'},
  {title:'Chốt giỏ', note:'Trưởng nhóm xác nhận'},
  {title:'Nhận hàng', note:'Giao chung đến bàn'},
] as const;
const ticker=computed(()=>offer.value
  ? 'DOP DEALS · MÃ '+offer.value.code+' GIẢM '+offer.value.value+'% · CHỌN COMBO · ĐẶT HÀNG NHÓM'
  : 'DOP MART · DOP NEW · DOP DEALS · DOP COMBO · DỄ CHỌN, NHANH ĐẶT');
async function load() {
  await Promise.all([loadProducts(),loadCategories(),loadCombos(),loadHomeOffer()]);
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

    <section v-stage-motion class="v2-week" aria-label="Ưu đãi nổi bật">
      <div class="v2-wrap v2-two">
        <article class="v2-drop">
          <div class="v2-drop-stub"><small>VOUCHER</small><template v-if="offer"><strong>−{{ offer.value }}%</strong><span>cả đơn</span></template></div>
          <div class="v2-drop-copy"><p class="v2-kicker">ƯU ĐÃI DOP MART</p><h2>{{ offer?'Giảm thêm '+offer.value+'% cho cả đơn':'Khám phá mã giảm giá' }}</h2>
            <p v-if="offer">Đơn từ {{ formatMoney(offer.minimum) }}. <template v-if="offerExpiry">Đến {{ offerExpiry }}. </template>Kiểm tra điều kiện khi thanh toán.</p>
            <div v-if="timeLeft.length" class="v2-offer-clock"><span>Còn</span><span v-for="part in timeLeft" :key="part.unit"><strong>{{ part.value }}</strong>{{ part.unit }}</span></div>
            <div v-if="offerPhase==='loading'" role="status">Đang tải voucher…</div>
            <div v-else-if="offerPhase==='error'" class="v2-voucher-actions"><p role="status">Chưa tải được voucher.</p><button class="v2-act" type="button" @click="loadHomeOffer">Thử lại</button></div>
            <div v-else-if="offer" class="v2-voucher-actions">
              <span class="v2-voucher-code">{{ offer.code }}</span>
              <button class="v2-act v2-voucher-save" type="button" :disabled="offerSaved||dealsState.walletBusy" @click="saveHomeOffer">{{ offerSaved ? 'Đã lưu mã' : 'Lưu mã' }}</button>
            </div>
            <RouterLink class="v2-voucher-all" :to="{name:'deals',hash:'#deals-vouchers'}">Xem tất cả voucher <ArrowRight :size="15" aria-hidden="true"/></RouterLink>
            <p v-if="offerFeedback" role="status">{{ offerFeedback }}</p>
          </div>
        </article>
        <StageCard v-if="spotlight" :product="spotlight" kind="combo" spotlight/>
        <article v-else class="v2-placeholder"><h2>DOP Combo</h2><RouterLink :to="{name:'catalog',query:{category:'combo'}}">Xem combo <ArrowRight :size="16" aria-hidden="true"/></RouterLink></article>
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
      <MotionTrack class="v2-wordmark" text="DOP COMBO" />
      <div class="v2-wrap">
        <div class="v2-section-head"><div><p class="v2-kicker">{{ comboSaving ? 'RẺ HƠN MUA LẺ ĐẾN '+comboSaving+'%' : 'PHỐI MÓN, GIÁ TỐT' }}</p><h2 id="v2-combo-heading">DOP Combo</h2></div><RouterLink :to="{name:'catalog',query:{category:'combo'}}">Xem tất cả combo <ArrowRight :size="18" aria-hidden="true"/></RouterLink></div>
        <div class="v2-grid v2-two"><StageCard v-for="p in combos" :key="p.id" :product="p" kind="combo" /></div>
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
        <div class="v2-ensemble"><div v-for="(step,i) in groupSteps" :key="step.title"><ProductArtworkImage v-if="ordinary[i]" :product="ordinary[i]" alt="" :responsive-sizes="PRODUCT_CARD_SIZES"/><strong>{{ step.title }}</strong><small>{{ step.note }}</small></div></div>
      </div>
    </section>
    <div class="v2-shelf v2-office">
      <div class="v2-wrap v2-two">
        <section class="v2-home-office-card" aria-labelledby="v2-office-shops-heading">
          <span class="v2-home-office-icon"><Store aria-hidden="true"/></span>
          <p class="v2-kicker">MÓN TỪ ĐỒNG NGHIỆP</p>
          <h2 id="v2-office-shops-heading">Gian hàng đồng nghiệp</h2>
          <p class="v2-home-office-empty">Xem các gian hàng và giờ nhận đơn.</p>
          <RouterLink class="v2-act" to="/community#v2-office-shops">Xem gian hàng <ArrowRight :size="17" aria-hidden="true"/></RouterLink>
        </section>
        <section class="v2-home-office-card" aria-labelledby="v2-office-board-heading">
          <span class="v2-home-office-icon"><MessageSquare aria-hidden="true"/></span>
          <p class="v2-kicker">BẢNG TIN NỘI BỘ</p>
          <h2 id="v2-office-board-heading">Rao vặt</h2>
          <p class="v2-home-office-empty">Chưa mở đăng tin rao vặt.</p>
          <RouterLink class="v2-act v2-home-office-board" to="/community#v2-office-board">Xem rao vặt <ArrowRight :size="17" aria-hidden="true"/></RouterLink>
        </section>
      </div>
    </div>
  </main>
</template>
