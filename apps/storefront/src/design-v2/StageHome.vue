<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, type Directive } from 'vue';
import { ArrowRight, Store, MessageSquare } from '@lucide/vue';
import { RouterLink, useRouter } from 'vue-router';
import HeroBanner from '../components/home/HeroBanner.vue';
import CategoryBar from '../components/home/CategoryBar.vue';
import EmptyState from '../components/common/EmptyState.vue';
import ProductArtworkImage from '../components/common/ProductArtworkImage.vue';
import StageCard from './StageCard.vue';
import MotionTrack from './MotionTrack.vue';
import DiscoveryShelf from '../components/common/DiscoveryShelf.vue';
import { discovery, clearViewed } from '../stores/discovery';
import { commerce } from '../stores/commerce';
import { recommendations, resolveRecent } from '../utils/recommendations';
import { products, loadProducts, loadCategories, loadCombos, loading, error, hasCatalogSnapshot } from '../stores/catalog';
import { useBrowseBasket } from '../composables/useBrowseBasket';
import { formatMoney } from '../utils/formatMoney';
import { connected, request } from '../services/customer';
import { dealsState, saveVoucher } from '../stores/deals';
import { pickHeadlineOffer, pickSpotlightCombo, comboDealsOf, maxComboSaving, type Promotion } from '../utils/promoSpotlight';
import { discountPercent } from '../utils/discountPercent';
const scenes = [
  { id:'sleepy', label:'Buồn ngủ', title:'Đánh thức\nbuổi chiều.', word:'TỈNH TÁO', sku:'sku-07617', category:'drinks' },
  { id:'deadline', label:'Chạy deadline', title:'Mát đầu,\ngõ tiếp.', word:'MÁT LẠNH', sku:'sku-00334', category:'candy' },
  { id:'hungry', label:'Đói bụng', title:'Cứu đói\ntrước giờ trưa.', word:'GIÒN RỤM', sku:'sku-12880', category:'snacks' },
  { id:'sweet', label:'Cần ngọt', title:'Một vốc dẻo,\nvui cả chiều.', word:'DẺO DẺO', sku:'sku-03188',category:'candy' },
] as const;
type MoodId = (typeof scenes)[number]['id'];
const selected = ref<MoodId>('sleepy');
const moodSection = ref<HTMLElement>();
const warmMoodArtwork = ref(false);
const visitedMoods = ref(new Set<MoodId>([selected.value]));
let warmObserver: IntersectionObserver | undefined;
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
const scene = computed(() => scenes.find(s=>s.id===selected.value)!);
type HomeOffer = Promotion & { status: string; endsAt: string | null };
const offer = ref<HomeOffer>();
const clock = ref(Date.now());
let voucherClock: ReturnType<typeof setInterval> | undefined;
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
const basket = useBrowseBasket();
const busy = ref(false);
const ordinary = computed(() => products.filter(p=>p.category!=='combo'));
const deals = computed(() => ordinary.value.filter(p=>p.homeShelf==='sale'||(p.homeShelf===undefined&&discountPercent(p.price,p.oldPrice)>0)).slice(0,5));
const fresh = computed(() => ordinary.value.filter(p=>p.homeShelf==='new'||(p.homeShelf===undefined&&p.isNew&&!deals.value.includes(p))).slice(0,3));
const combos = computed(() => products.filter(p=>p.category==='combo').slice(0,4));
const recent = computed(() => resolveRecent(products, discovery.viewed, '', 6));
const best = computed(() => ordinary.value.filter(p=>p.homeShelf==='best').sort((a,b)=>(a.bestSellerRank??Infinity)-(b.bestSellerRank??Infinity)).slice(0,5));
const picks = computed(() => discovery.viewed.length || commerce.wishlist.length || commerce.cart.length
  ? recommendations(ordinary.value,{mode:'personal',viewed:discovery.viewed,wishlist:commerce.wishlist,cart:commerce.cart,limit:5})
  : []);
const comboDeals = computed(() => comboDealsOf(products));
const spotlight = computed(() => pickSpotlightCombo(comboDeals.value));
const comboSaving = computed(() => maxComboSaving(comboDeals.value));
const dealSaving = computed(() => Math.max(0,...deals.value.map(p=>{
  const unit = p.units?.find(u=>u.isDefault) ?? p.units?.[0];
  return discountPercent(unit?.price ?? p.price, unit?.oldPrice ?? p.oldPrice);
})));
const moodLayers = computed(() => scenes.map(s => {
  const product = ordinary.value.find(p=>p.id===s.sku)
    ?? (s.id==='sweet'?ordinary.value.find(p=>/zoo|jelly|kẹo dẻo/i.test(p.name)):undefined)
    ?? ordinary.value.find(p=>p.category===s.category && (p.inventory?.availableQuantity ?? p.inventory?.quantity ?? 0)>0);
  const unit = product?.units?.find(u=>u.isDefault) ?? product?.units?.[0];
  const artwork = product && { ...product, imagePath:unit?.imagePath || product.imagePath };
  return { id:s.id, product, unit, artwork };
}));
const moodPick = computed(() => moodLayers.value.find(item=>item.id===selected.value)!);
const moodProduct = computed(() => moodPick.value.product);
const moodUnit = computed(() => moodPick.value.unit);
const moodArtwork = computed(() => moodPick.value.artwork);
function pickMood(id: MoodId) {
  visitedMoods.value.add(id);
  selected.value = id;
}
function decodeMoodArtwork(event: Event) {
  const image = event.currentTarget as HTMLImageElement;
  void image.decode?.().catch(() => {/* Image component handles unavailable artwork. */});
}
function scheduleMoodWarmup() {
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  if (!moodSection.value || connection?.saveData || !('IntersectionObserver' in window)) return;
  warmObserver = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    warmMoodArtwork.value = true;
    warmObserver?.disconnect();
  }, { rootMargin:'420px 0px' });
  warmObserver.observe(moodSection.value);
}
const moodUnavailable = computed(() => !moodProduct.value || (moodProduct.value.inventory?.availableQuantity ?? moodProduct.value.inventory?.quantity ?? 0)<(moodUnit.value?.multiplier ?? 1));
const moodPrice = computed(() => formatMoney(moodUnit.value?.price ?? moodProduct.value?.price ?? 0));
const tones = ['orange','purple','sun','ice','green'];
const dealTones = ['cream','orange','ice','yellow','green'];
const duoTones = ['duo-sun','duo-ice','duo-apricot','duo-pink'];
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
  try {
    const {offers} = await request<{ offers: HomeOffer[] }>('/commerce/voucher-catalog');
    const eligible = offers.filter(p=>p.status==='available' && (!p.endsAt || Date.parse(p.endsAt)>Date.now()));
    const pick = pickHeadlineOffer(eligible);
    offer.value = eligible.find(p=>p.code===pick?.code);
  } catch { offer.value=undefined; }
}
async function saveHomeOffer() {
  const code = offer.value?.code;
  if (!code || offerSaved.value || dealsState.walletBusy) return;
  if (offer.value?.endsAt && Date.parse(offer.value.endsAt) <= Date.now()) {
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
async function addMood() {
  const item=moodProduct.value;
  if (!item||busy.value||basket.blocked.value||moodUnavailable.value) return;
  busy.value=true;
  try { await basket.add(item.id,1,moodUnit.value?.id); } finally { busy.value=false; }
}
onMounted(() => {
  scheduleMoodWarmup();
  void load();
  voucherClock = setInterval(() => {
    clock.value = Date.now();
    if (offer.value?.endsAt && Date.parse(offer.value.endsAt) <= clock.value) {
      offer.value = undefined;
      void loadHomeOffer();
    }
  }, 30000);
});
onBeforeUnmount(() => {
  warmObserver?.disconnect();
  stageMotionObserver?.disconnect();
  clearInterval(voucherClock);
});
</script>
<template>
  <main id="storefront-view" class="commerce-home v2-stage-home" lang="vi" tabindex="-1">
    <div id="top" tabindex="-1"></div>
    <HeroBanner />
    <div v-if="error&&!hasCatalogSnapshot" class="v2-wrap">
      <EmptyState variant="error" title="Chưa tải được sản phẩm" message="Kiểm tra kết nối và thử lại." action-label="Thử lại" @action="load" />
    </div>
    <section v-stage-motion ref="moodSection" class="v2-mood" :data-tone="scene.id" aria-labelledby="v2-mood-title">
      <span class="v2-mood-backdrops" aria-hidden="true">
        <span v-for="item in scenes" :key="item.id" :data-tone="item.id" :data-active="selected===item.id" />
      </span>
      <MotionTrack class="v2-wordmark" :text="scene.word" />
      <div class="v2-wrap v2-mood-layout">
        <div class="v2-mood-copy">
          <p class="v2-kicker">SÂN KHẤU THEO MOOD · {{ scene.label }}</p>
          <h2 id="v2-mood-title">{{ scene.title }}</h2>
          <p>{{ moodProduct ? moodProduct.name+' · '+(moodUnit?.name || moodProduct.unit) : 'Chọn mood để tìm món hợp giờ nghỉ.' }}</p>
          <div class="v2-mood-tabs" role="group" aria-label="Chọn mood">
            <button v-for="item in scenes" :key="item.id" type="button" :aria-pressed="selected===item.id" @click="pickMood(item.id)">{{ item.label }}</button>
          </div>
          <button v-if="moodProduct" class="v2-act" type="button" :disabled="busy||basket.blocked.value||moodUnavailable" @click="addMood">
            {{ moodUnavailable?'Tạm hết hàng':(basket.forGroup.value?'Thêm vào giỏ nhóm':'Thêm vào giỏ')+' · '+moodPrice }}
          </button>
          <RouterLink v-else class="v2-act" :to="{name:'catalog'}">Xem sản phẩm <ArrowRight :size="17" aria-hidden="true"/></RouterLink>
        </div>
        <div class="v2-mood-art">
          <div class="v2-mood-showcase" :role="moodArtwork ? 'img' : undefined" :aria-label="moodArtwork?.name">
            <!-- Keep the layers mounted, as in the mock: selection, opacity and movement change on the same frame. -->
            <span v-for="item in moodLayers" :key="item.id" class="v2-mood-pack" :data-tone="item.id"
              :data-active="item.id===selected" aria-hidden="true">
              <ProductArtworkImage v-if="item.artwork && (warmMoodArtwork || visitedMoods.has(item.id))"
                :product="item.artwork" alt="" eager @load="decodeMoodArtwork" />
            </span>
          </div>
          <span v-if="moodProduct" class="v2-price-sticker"><strong>{{ moodPrice }}</strong><small>{{ moodUnit?.name || moodProduct.unit }}</small></span>
        </div>
      </div>
    </section>
    <div v-stage-motion class="v2-ribbon"><span class="v2-ribbon-copy">{{ ticker }}</span><MotionTrack :text="ticker + ' ◆'" /></div>

    <section v-stage-motion class="v2-week" aria-label="Ưu đãi nổi bật">
      <div class="v2-wrap v2-two">
        <article class="v2-drop">
          <div class="v2-drop-stub"><small>VOUCHER</small><template v-if="offer"><strong>−{{ offer.value }}%</strong><span>cả đơn</span></template></div>
          <div class="v2-drop-copy"><p class="v2-kicker">ƯU ĐÃI DOP MART</p><h2>{{ offer?'Giảm thêm '+offer.value+'% cho cả đơn':'Khám phá mã giảm giá' }}</h2>
            <p v-if="offer">Đơn từ {{ formatMoney(offer.minimum) }}. <template v-if="offerExpiry">Đến {{ offerExpiry }}. </template>Kiểm tra điều kiện khi thanh toán.</p>
            <div v-if="timeLeft.length" class="v2-offer-clock"><span>Còn</span><span v-for="part in timeLeft" :key="part.unit"><strong>{{ part.value }}</strong>{{ part.unit }}</span></div>
            <div v-if="offer" class="v2-voucher-actions">
              <span class="v2-voucher-code">{{ offer.code }}</span>
              <button class="v2-act v2-voucher-save" type="button" :disabled="offerSaved||dealsState.walletBusy" @click="saveHomeOffer">{{ offerSaved ? 'Đã lưu mã' : 'Lưu mã' }}</button>
            </div>
            <RouterLink v-else class="v2-act v2-voucher-save" :to="{name:'deals',hash:'#deals-vouchers'}">Xem voucher <ArrowRight :size="17" aria-hidden="true"/></RouterLink>
            <p v-if="offerFeedback" role="status">{{ offerFeedback }}</p>
          </div>
        </article>
        <StageCard v-if="spotlight" :product="spotlight" kind="combo" tone="duo-sun" spotlight/>
        <article v-else class="v2-placeholder"><h2>DOP Combo</h2><RouterLink :to="{name:'catalog',query:{category:'combo'}}">Xem combo <ArrowRight :size="16" aria-hidden="true"/></RouterLink></article>
      </div>
    </section>

    <section v-if="fresh.length" id="new-shelf" class="v2-shelf v2-new" aria-labelledby="v2-new-heading">
      <div class="v2-wrap">
        <div class="v2-section-head"><div><p class="v2-kicker">TIẾT MỤC MỚI</p><h2 id="v2-new-heading">Vừa lên sân khấu</h2></div><RouterLink :to="{name:'catalog',query:{quick:'new'}}">Xem cả chương trình <ArrowRight :size="18" aria-hidden="true"/></RouterLink></div>
        <div class="v2-grid v2-grid-three"><StageCard v-for="(p,i) in fresh" :key="p.id" :product="p" kind="new" :tone="tones[i]!" :word="['GIÒN','MÁT','DẺO'][i]" /></div>
      </div>
    </section>
    <section v-if="deals.length" v-stage-motion id="sale-shelf" class="v2-shelf v2-deals" aria-labelledby="v2-deals-heading">
      <div class="v2-wrap">
        <div class="v2-section-head"><div><p class="v2-kicker">{{ dealSaving ? 'GIẢM ĐẾN '+dealSaving+'%' : 'MÓN ĐANG GIẢM GIÁ' }}</p><h2 id="v2-deals-heading">DOP Deals</h2></div><RouterLink :to="{name:'deals'}">Xem tất cả <ArrowRight :size="18" aria-hidden="true"/></RouterLink></div>
        <div class="v2-grid v2-grid-five"><StageCard v-for="(p,i) in deals" :key="p.id" :product="p" kind="deal" :tone="dealTones[i]!" /></div>
      </div>
    </section>
    <section v-if="combos.length" v-stage-motion id="combo-shelf" class="v2-shelf v2-combos" aria-labelledby="v2-combo-heading">
      <MotionTrack class="v2-wordmark" text="COMBO DUO" />
      <div class="v2-wrap">
        <div class="v2-section-head"><div><p class="v2-kicker">{{ comboSaving ? 'RẺ HƠN MUA LẺ ĐẾN '+comboSaving+'%' : 'CHỌN THEO CẶP' }}</p><h2 id="v2-combo-heading">DOP Combo</h2></div><RouterLink :to="{name:'catalog',query:{category:'combo'}}">Xem tất cả combo <ArrowRight :size="18" aria-hidden="true"/></RouterLink></div>
        <div class="v2-grid v2-two"><StageCard v-for="(p,i) in combos" :key="p.id" :product="p" kind="combo" :tone="duoTones[i]!" /></div>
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
        <div class="v2-ensemble"><div v-for="(step,i) in groupSteps" :key="step.title"><ProductArtworkImage v-if="ordinary[i]" :product="ordinary[i]" alt=""/><strong>{{ step.title }}</strong><small>{{ step.note }}</small></div></div>
      </div>
    </section>
    <section class="v2-shelf v2-office" aria-labelledby="v2-office-heading">
      <div class="v2-wrap v2-two">
        <div>
          <p class="v2-kicker">GIAN HÀNG ĐỒNG NGHIỆP</p>
          <h2 id="v2-office-heading">Món quê cũng lên sân khấu</h2>
          <div class="v2-home-office-empty"><Store aria-hidden="true"/><p>Gian hàng chưa mở đăng món.</p></div>
          <RouterLink class="v2-act" to="/community#v2-office-shops">Xem gian hàng <ArrowRight :size="17" aria-hidden="true"/></RouterLink>
        </div>
        <div>
          <h3>Rao vặt</h3>
          <div class="v2-home-office-empty"><MessageSquare aria-hidden="true"/><p>Chưa mở đăng tin rao vặt.</p></div>
          <RouterLink class="v2-act v2-home-office-board" to="/community">Xem rao vặt <ArrowRight :size="17" aria-hidden="true"/></RouterLink>
        </div>
      </div>
    </section>
    <CategoryBar :loading="loading&&!products.length" />
    <section v-if="best.length||picks.length||recent.length" class="v2-shelf v2-discovery" aria-label="Khám phá thêm">
      <div class="v2-wrap">
        <template v-if="best.length">
          <div class="v2-section-head"><div><p class="v2-kicker">ĐỒNG NGHIỆP HAY CHỌN</p><h2>DOP Best Seller</h2></div><RouterLink :to="{name:'catalog',query:{quick:'best'}}">Xem tất cả <ArrowRight :size="18" aria-hidden="true"/></RouterLink></div>
          <div class="v2-grid v2-grid-five"><StageCard v-for="(p,i) in best" :key="p.id" :product="p" :tone="tones[i]!" /></div>
        </template>
        <template v-if="picks.length">
          <div class="v2-section-head v2-discovery-more"><h2>Dành cho bạn</h2></div>
          <div class="v2-grid v2-grid-five"><StageCard v-for="(p,i) in picks" :key="p.id" :product="p" :tone="dealTones[i]!" /></div>
        </template>
        <DiscoveryShelf v-if="recent.length" class="v2-discovery-more" :items="recent" title="Đã xem gần đây" description="" kind="recent" clearable @clear="clearViewed"/>
      </div>
    </section>
  </main>
</template>
