<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { ArrowRight, PackagePlus, TicketPercent, UsersRound, Store, MessageSquare } from '@lucide/vue';
import { RouterLink } from 'vue-router';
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
import { request } from '../services/customer';
import { pickHeadlineOffer, pickSpotlightCombo, comboDealsOf, type Promotion } from '../utils/promoSpotlight';
import { discountPercent } from '../utils/discountPercent';
import { groupCartEntryHash } from '../utils/groupLifecycle';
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
const scene = computed(() => scenes.find(s=>s.id===selected.value)!);
const offer = ref<Promotion>();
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
const spotlight = computed(() => pickSpotlightCombo(comboDealsOf(products)));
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
const tones = ['orange','purple','yellow','ice','green'];
const dealTones = ['cream','orange','ice','yellow','green'];
const duoTones = ['duo-sun','duo-ice','duo-apricot','duo-pink'];
const groupRoute={name:'cart',hash:groupCartEntryHash};
const ticker=computed(()=>offer.value
  ? 'DOP DEALS · MÃ '+offer.value.code+' GIẢM '+offer.value.value+'% · CHỌN COMBO · ĐẶT HÀNG NHÓM'
  : 'DOP MART · DOP NEW · DOP DEALS · DOP COMBO · DỄ CHỌN, NHANH ĐẶT');
async function load() {
  await Promise.all([loadProducts(),loadCategories(),loadCombos(),request<Promotion[]>('/promotions').then(p=>{ offer.value=pickHeadlineOffer(p); }).catch(()=>{ offer.value=undefined; })]);
}
async function addMood() {
  const item=moodProduct.value;
  if (!item||busy.value||basket.blocked.value||moodUnavailable.value) return;
  busy.value=true;
  try { await basket.add(item.id,1,moodUnit.value?.id); } finally { busy.value=false; }
}
onMounted(() => { scheduleMoodWarmup(); void load(); });
onBeforeUnmount(() => warmObserver?.disconnect());
</script>
<template>
  <main id="storefront-view" class="commerce-home v2-stage-home" lang="vi" tabindex="-1">
    <div id="top" tabindex="-1"></div>
    <HeroBanner />
    <CategoryBar :loading="loading&&!products.length" />
    <div v-if="error&&!hasCatalogSnapshot" class="v2-wrap">
      <EmptyState variant="error" title="Chưa tải được sản phẩm" message="Kiểm tra kết nối và thử lại." action-label="Thử lại" @action="load" />
    </div>
    <section ref="moodSection" class="v2-mood" :data-tone="scene.id" aria-labelledby="v2-mood-title">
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
            <PackagePlus :size="18" aria-hidden="true"/>{{ moodUnavailable?'Tạm hết hàng':(basket.forGroup.value?'Thêm vào giỏ nhóm':'Thêm vào giỏ')+' · '+moodPrice }}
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
    <div class="v2-ribbon"><span class="v2-ribbon-copy">{{ ticker }}</span><MotionTrack :text="ticker + ' ◆'" /></div>

    <section class="v2-week" aria-label="Ưu đãi nổi bật">
      <div class="v2-wrap v2-two">
        <article class="v2-drop">
          <div class="v2-drop-stub"><TicketPercent :size="23" aria-hidden="true"/><small>VOUCHER</small><strong v-if="offer">−{{ offer.value }}%</strong></div>
          <div class="v2-drop-copy"><p class="v2-kicker">ƯU ĐÃI DOP MART</p><h2>{{ offer?'Giảm thêm cho cả đơn':'Khám phá mã giảm giá' }}</h2>
            <p v-if="offer">Đơn từ {{ formatMoney(offer.minimum) }}. Kiểm tra điều kiện trong giỏ hàng.</p>
            <div><span v-if="offer" class="v2-voucher-code">{{ offer.code }}</span><RouterLink class="v2-act v2-act-light" :to="{name:'deals',hash:'#deals-vouchers'}">Xem voucher <ArrowRight :size="17" aria-hidden="true"/></RouterLink></div>
          </div>
        </article>
        <StageCard v-if="spotlight" :product="spotlight" kind="combo" tone="duo-sun" word="COMBO NỔI BẬT"/>
        <article v-else class="v2-placeholder"><h2>DOP Combo</h2><RouterLink :to="{name:'catalog',query:{category:'combo'}}">Xem combo <ArrowRight :size="16" aria-hidden="true"/></RouterLink></article>
      </div>
    </section>

    <section v-if="fresh.length" id="new-shelf" class="v2-shelf v2-new" aria-labelledby="v2-new-heading">
      <div class="v2-wrap">
        <div class="v2-section-head"><div><p class="v2-kicker">TIẾT MỤC MỚI</p><h2 id="v2-new-heading">DOP New</h2></div><RouterLink :to="{name:'catalog',query:{quick:'new'}}">Xem tất cả <ArrowRight :size="18" aria-hidden="true"/></RouterLink></div>
        <div class="v2-grid v2-grid-three"><StageCard v-for="(p,i) in fresh" :key="p.id" :product="p" kind="new" :tone="tones[i]!" :word="['MỚI','BẬT','VUI'][i]" /></div>
      </div>
    </section>
    <section v-if="deals.length" id="sale-shelf" class="v2-shelf v2-deals" aria-labelledby="v2-deals-heading">
      <div class="v2-wrap">
        <div class="v2-section-head"><div><p class="v2-kicker">MÓN ĐANG GIẢM GIÁ</p><h2 id="v2-deals-heading">DOP Deals</h2></div><RouterLink :to="{name:'deals'}">Xem tất cả <ArrowRight :size="18" aria-hidden="true"/></RouterLink></div>
        <div class="v2-grid v2-grid-five"><StageCard v-for="(p,i) in deals" :key="p.id" :product="p" kind="deal" :tone="dealTones[i]!" /></div>
      </div>
    </section>
    <section v-if="combos.length" id="combo-shelf" class="v2-shelf v2-combos" aria-labelledby="v2-combo-heading">
      <MotionTrack class="v2-wordmark" text="COMBO DUO" />
      <div class="v2-wrap">
        <div class="v2-section-head"><div><p class="v2-kicker">CHỌN THEO CẶP</p><h2 id="v2-combo-heading">DOP Combo</h2></div><RouterLink :to="{name:'catalog',query:{category:'combo'}}">Xem tất cả <ArrowRight :size="18" aria-hidden="true"/></RouterLink></div>
        <div class="v2-grid v2-two"><StageCard v-for="(p,i) in combos" :key="p.id" :product="p" kind="combo" :tone="duoTones[i]!" /></div>
      </div>
    </section>
    <section class="v2-shelf v2-group" aria-labelledby="v2-group-heading">
      <div class="v2-wrap v2-two">
        <div><p class="v2-kicker">ĐẶT HÀNG NHÓM</p><h2 id="v2-group-heading">Một người đặt.<br><em>Cả team chọn.</em></h2>
          <p>Chia sẻ giỏ để mỗi người tự chọn món. Trưởng nhóm kiểm tra và chốt đơn chung.</p>
          <RouterLink class="v2-act v2-act-light" :to="groupRoute"><UsersRound :size="18" aria-hidden="true"/> Mở giỏ nhóm <ArrowRight :size="17" aria-hidden="true"/></RouterLink>
        </div>
        <div class="v2-ensemble" aria-hidden="true"><div v-for="(p,i) in ordinary.slice(0,4)" :key="p.id" :data-tone="dealTones[i]"><ProductArtworkImage :product="p" alt=""/><span>{{ ['Mời team','Chọn món','Chốt giỏ','Nhận hàng'][i] }}</span></div></div>
      </div>
    </section>
    <section class="v2-shelf v2-office" aria-labelledby="v2-office-heading">
      <div class="v2-wrap v2-two"><div><p class="v2-kicker">KHÔNG GIAN ĐỒNG NGHIỆP</p><h2 id="v2-office-heading">Món quê cũng lên sân khấu</h2>
        <p>Gian hàng đồng nghiệp và rao vặt là phần minh họa trong mẫu, chưa mở trên Storefront.</p></div>
        <div class="v2-office-panels"><div><Store aria-hidden="true"/> Gian hàng đồng nghiệp</div><div><MessageSquare aria-hidden="true"/> Rao vặt</div></div>
      </div>
    </section>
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
