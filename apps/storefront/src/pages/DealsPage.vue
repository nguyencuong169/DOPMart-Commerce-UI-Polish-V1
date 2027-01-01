<script setup lang="ts">
import { useVisibleRefresh } from '../composables/useVisibleRefresh';
import { viDateTimeShort } from '../utils/formatDate';
import BreadcrumbTrail from "../components/common/BreadcrumbTrail.vue";
import { actions, queueCartRefresh, personalCartStatus } from "../runtime/storefront";
import {
  dealsState, dealsOffline, dealsBrowsePurchaseReason,
  hotItems,
  products,
  loadProducts,
  loading,
  error,
  saveVoucher as storeVoucher,
  loadSavedVouchers,
  loadPartnerVouchers, savePartnerVoucher, partnerVoucherIssue,
  voucherIssue,
} from "../stores/deals";
import { useVoucherCardAction } from "../composables/useVoucherCardAction";
import { useBrowseBasket } from "../composables/useBrowseBasket";
import EmptyState from "../components/common/EmptyState.vue";
import ProductGrid from "../components/ProductGrid.vue";
import VoucherCard, { type VoucherItem } from "../components/deals/VoucherCard.vue";
import { ArrowDown, ArrowRight, ArrowUpDown, Check, Gift, Ticket, ShoppingCart } from "@lucide/vue";
import PartnerVoucherOffers from "../components/deals/PartnerVoucherOffers.vue";
import DealsFilter from "../components/deals/DealsFilter.vue";
import snackArtwork from "../assets/banner/premium-snack.webp";
import snackCompact from "../assets/banner/compact/premium-snack-mobile.webp";
import { responsiveHeroSrcset } from "../utils/heroArtwork";
import SectionHeader from "../components/common/SectionHeader.vue";
import { formatMoney } from "../utils/formatMoney";
import { computed, ref, onMounted, onUnmounted, watch, defineAsyncComponent, nextTick, provide } from "vue";
import { useRouter } from "vue-router";

import { initialLoading, hasCatalogSnapshot, comboCardArtwork, refreshProducts, categories, listingPrices, listingDiscountPercent } from "../stores/catalog";
import { discountPercent } from "../utils/discountPercent";
import { selectDealSpotlight } from "../utils/dealSpotlight";
import DopSelect from "../components/common/DopSelect.vue";
import DopAsyncButton from "../components/common/DopAsyncButton.vue";
import { validPromotionSnapshot } from "../utils/promoSpotlight";
import { voucherStatus, type VoucherStatus as StageVoucherStatus } from "../utils/savedVouchers";
import * as customer from "../services/customer";

const router = useRouter();
const voucherAction=useVoucherCardAction();
const v2 = __STOREFRONT_DESIGN__ !== "v1";
const showPrepaidCards = __STOREFRONT_DESIGN__ !== "v2";
const v3 = __STOREFRONT_DESIGN__ === "v3";
if (!v2) { dealsOffline.value=!navigator.onLine; provide("deals-browse-purchase-reason",dealsBrowsePurchaseReason); }
// A healthy recheck (including a quick-add preflight) locks the existing
// Smart Cart controls without inserting a banner above their current row.
// Retain the visible recovery notice when a failed/offline read is retried.
const dealsProductRecovery=ref(!v2 && (dealsOffline.value || !!error.value));
const quietDealsProductRead=computed(()=>!v2 && hasCatalogSnapshot.value &&
  loading.value && !dealsOffline.value && !error.value && !dealsProductRecovery.value);
if(!v2){
  watch(error, value=>{if(value)dealsProductRecovery.value=true;},{flush:'sync'});
  watch(loading, value=>{if(!value&&!error.value&&!dealsOffline.value)dealsProductRecovery.value=false;},{flush:'sync'});
}

if (!v2 && dealsState.category === 'combo') dealsState.category = 'all';
const DealSpotlight = __STOREFRONT_DESIGN__ === "v3" ? defineAsyncComponent(() => import("../design-v3/DealSpotlight.vue")) : null;
const { lines: basketLines, forGroup, route: basketRoute } = useBrowseBasket();
const basketCount = computed(() => basketLines.value.reduce((sum, line) => sum + line.qty, 0));
const snackHeroSrcset = responsiveHeroSrcset(snackArtwork, snackCompact);
const reserveRetryLabels = ['Thử lại', 'Đang tải…'];
const v3DealSortOptions = [
  { value: 'default', label: 'Sắp xếp' },
  { value: 'discount', label: 'Giảm nhiều nhất' },
  { value: 'price-asc', label: 'Giá thấp đến cao' },
  { value: 'price-desc', label: 'Giá cao đến thấp' },
];
type StageVoucher = {
  id?:string; issuerName?:string;
  code: string;
  kind: string | null;
  value: number | null;
  minimum: number | null;
  startsAt: string | null;
  endsAt: string | null;
  status: StageVoucherStatus;
  saved: boolean;
  ownUses: number | null;
  dailyAccountLimited?: boolean;
  accountLimit?:number;
};
const vouchers = ref<(VoucherItem & { endsAt?: string | null })[]>([]);
const eligibleDopVouchers=computed(()=>vouchers.value.filter(v=>!voucherIssue(v.code)));
const dopOffers = ref<StageVoucher[]>([]);
const stageVouchers = computed<StageVoucher[]>(()=>v3 ? [
  ...dopOffers.value,
  ...dealsState.partnerOffers.map(p=>({...p,kind:p.kind??null,value:p.value??null,minimum:p.minimum??null,
    startsAt:null,ownUses:p.ownUses??null,saved:!!p.saved,
    status:p.status==='available'&&partnerVoucherIssue(p)?'expired' as const:p.status})),
] : dopOffers.value);
const showAllVouchers = ref(false);
const visibleStageVouchers = computed(() => showAllVouchers.value
  ? stageVouchers.value : stageVouchers.value.slice(0, 3));
const discountLabel = (offer: StageVoucher) => {
  if (offer.value === null) return "Ưu đãi";
  if (offer.kind === "percent") return "−" + offer.value + "%";
  if (offer.kind === "fixed" || (v3 && offer.kind === "shipping")) return "−" + formatMoney(offer.value);
  return "Ưu đãi";
};
const voucherDate = viDateTimeShort;
function formatVoucherDate(value: string) {
  return voucherDate.format(new Date(value));
}
const savedVoucherSet = computed(() => new Set(dealsState.saved));
function isVoucherSaved(offer: StageVoucher) {
  return offer.saved || (!offer.id && savedVoucherSet.value.has(offer.code));
}
let voucherLoadSequence = 0;
const voucherError = ref(false);
const voucherStale = ref(false);
let expiryTimer: ReturnType<typeof setTimeout> | undefined;
let mounted = false;
const vouchersLoading = ref(true);
const voucherRevalidating = ref(false);
const comboDeals = computed(() =>
  products
    .filter(
      (p) => p.category === "combo" && discountPercent(p.price, p.oldPrice) > 0,
    )
    .slice(0, 5),
);
// Keep the offer filter complete, but give bundles their own wider tracks
// when the results include both individual products and combos.
const spotlight = computed(() => v3 ? selectDealSpotlight(products, comboCardArtwork.value) : undefined);
const dealSort = ref('default');
const v1DealSortOptions = [
  { value: 'default', label: 'Mặc định' },
  { value: 'discount', label: 'Giảm nhiều nhất' },
  { value: 'price-asc', label: 'Giá thấp đến cao' },
  { value: 'price-desc', label: 'Giá cao đến thấp' },
];
const sortedDeals = computed(() => {
  const result = [...hotItems.value];
  if (v2 && !v3) return result;
  if (dealSort.value === 'discount') return result.sort((a,b) => listingDiscountPercent(b) - listingDiscountPercent(a));
  if (dealSort.value === 'price-asc') return result.sort((a,b) => listingPrices(a).price-listingPrices(b).price);
  if (dealSort.value === 'price-desc') return result.sort((a,b) => listingPrices(b).price-listingPrices(a).price);
  return result;
});
const activeDealCategoryName = computed(() => dealsState.category !== 'all' ? categories.find(c => c.id === dealsState.category)?.name ?? '' : '');
const filteredDealProducts = computed(() => sortedDeals.value.filter(p => p.category !== 'combo'));
const filteredDealCombos = computed(() => sortedDeals.value.filter(p => p.category === 'combo'));
const comboOnlyDeals = computed(() => v2 && (dealsState.category === 'combo'
  || (!filteredDealProducts.value.length && filteredDealCombos.value.length > 0)));
const dealItems = computed(() => comboOnlyDeals.value ? filteredDealCombos.value : filteredDealProducts.value);
if(v2)void loadProducts();else if(!dealsOffline.value)void refreshProducts();

function pruneExpiredVouchers() {
  const now = Date.now();
  if (v3) {
    for (const offer of dopOffers.value) {
      if (offer.endsAt && Date.parse(offer.endsAt) <= now) offer.status = "expired";
    }
  }
  if (v2) return;
  vouchers.value = vouchers.value.filter(v => !v.endsAt || Date.parse(v.endsAt) > now);
}
function trackVoucherExpiry() {
  clearTimeout(expiryTimer);
  if ((v2 && !v3) || !mounted) return;
  pruneExpiredVouchers();
  const ends = (v3 ? dopOffers.value : vouchers.value).map(v => Date.parse(v.endsAt || '')).filter(t => t > Date.now());
  if (ends.length) expiryTimer = setTimeout(() => {
    pruneExpiredVouchers();
    trackVoucherExpiry();
    void loadVouchers(true);
  }, Math.max(1, Math.min(2147483647, Math.min(...ends) - Date.now() + 1)));
}
let voucherRead:Promise<void>|undefined;
let voucherReconnectQueued=false;
function loadVouchers(silent = false):Promise<void> {
  if(v2)return readVouchers(silent);
  if(!mounted||dealsOffline.value){vouchersLoading.value=false;return Promise.resolve();}
  if(voucherRead)return voucherRead;
  voucherRevalidating.value=true;
  voucherRead=readVouchers(silent).finally(()=>{
    voucherRead=undefined;
    if(voucherReconnectQueued&&mounted&&!dealsOffline.value){
      voucherReconnectQueued=false;void loadVouchers(true);return;
    }
    voucherRevalidating.value=false;
  });
  return voucherRead;
}
async function readVouchers(silent = false) {
  const sequence = ++voucherLoadSequence;
  if (!silent) { vouchersLoading.value = true; voucherError.value = false; }
  try {
    if (v2) {
      const result = await customer.request<{ offers: StageVoucher[] }>("/commerce/voucher-catalog");
      if (sequence === voucherLoadSequence) {
        dopOffers.value = result.offers;
        if(v3){ trackVoucherExpiry(); void loadPartnerVouchers(); }
      }
      return;
    }
    const rows =
      await customer.request<
        { code: string; kind: string; value: number; minimum: number; startsAt?: string | null; endsAt?: string | null; active?:boolean; dailyAccountLimited?:boolean; accountLimit?:number }[]
      >("/promotions");
    if (sequence !== voucherLoadSequence) return;
    if (!validPromotionSnapshot(rows)) throw new Error("Invalid promotion catalog");
    vouchers.value = rows.filter(p=>p.active!==false&&(!p.startsAt||Date.parse(p.startsAt)<=Date.now())).map((p) => ({
      code: p.code,
      endsAt: p.endsAt,
      title: p.code,
      issuer:"DOP Mart",
      expiry:p.endsAt?"Đến "+formatVoucherDate(p.endsAt):undefined,
      desc: `${p.kind === "percent" ? "Giảm " + p.value + "%" : p.kind === "shipping" ? "Giảm phí giao tối đa " + formatMoney(p.value) : "Giảm " + formatMoney(p.value)} ·\u00a0Đơn\u00a0từ\u00a0${formatMoney(p.minimum)}`,
      amount: p.kind === "percent" ? 0 : p.value,
      benefit: p.kind === "percent" ? p.value + "%" : formatMoney(p.value),
      benefitLabel: p.kind === "shipping" ? "Giảm phí giao tối đa" : "Giảm",
      condition: (p.minimum > 0 ? "Món nguyên giá từ " + formatMoney(p.minimum) : "Chỉ món nguyên giá") + (p.dailyAccountLimited ? " · 1 mã khai trương/ngày/tài khoản" : p.accountLimit ? " · "+p.accountLimit+" lượt/tài khoản" : ""),
      tone: "peach",
      icon: "ticket",
      iconBg: "var(--bg-subtle)",
    }));
    voucherError.value = false;
    voucherStale.value = false;
    trackVoucherExpiry();
  } catch {
    if (sequence === voucherLoadSequence) {
      if (!silent) voucherError.value = true;
      else if (!v2 && !voucherError.value) voucherStale.value = true;
    }
  } finally {
    if (sequence === voucherLoadSequence) vouchersLoading.value = false;
  }
}
function retryProducts(){
  if(!dealsOffline.value&&!loading.value)void refreshProducts();
}
function markDealsOffline(){dealsOffline.value=true;dealsProductRecovery.value=true;voucherReconnectQueued=false;}
function refreshDeals() {
  if (document.visibilityState !== 'visible') return;
  const reconnected=dealsOffline.value&&navigator.onLine;
  if(reconnected||error.value)dealsProductRecovery.value=true;
  dealsOffline.value=!navigator.onLine;
  pruneExpiredVouchers();
  if(dealsOffline.value)return;
  if(reconnected&&loading.value)void refreshProducts().then(()=>{if(mounted&&!dealsOffline.value)void refreshProducts();});
  else void refreshProducts();
  if(reconnected&&voucherRead)voucherReconnectQueued=true;
  if (!vouchersLoading.value && !voucherRevalidating.value) void loadVouchers(!voucherError.value);
  void loadPartnerVouchers(reconnected);
  if (customer.connected.value) {
    if(personalCartStatus.value!=='loading')queueCartRefresh();
    if(!dealsState.walletLoading && !dealsState.walletBusy)void loadSavedVouchers();
  }
}
useVisibleRefresh(refreshDeals, { enabled: !v2 });
onMounted(() => {
  mounted = true;
  if(!v2){window.addEventListener('offline',markDealsOffline);if(!dealsOffline.value)void loadPartnerVouchers();}
  void loadVouchers();
});
onUnmounted(() => {
  mounted = false;
  voucherLoadSequence++;
  clearTimeout(expiryTimer);
  if(!v2)window.removeEventListener('offline',markDealsOffline);
});
if (v2) {
  watch(customer.connected, () => {
    // Do not show the previous account’s saved or historical vouchers during a reload.
    dopOffers.value = [];
    showAllVouchers.value = false;
    void loadVouchers();
  }, { flush: "sync" });
}

async function saveVoucher(code: string, partnerId?:string) {
  if (voucherRevalidating.value || dealsState.walletBusy) return;
  const offer = stageVouchers.value.find(v => v.code === code && v.id===partnerId);
  if (v2) {
    if (!offer || offer.status !== "available" || isVoucherSaved(offer) || dealsState.walletBusy) return;
  }
  if (!customer.connected.value) {
    void router.push({ name: "login", query: { redirect: "/deals#deals-vouchers" } });
    return;
  }
  const revision = customer.sessionRevision();
  const ok = partnerId ? await savePartnerVoucher(partnerId) : await storeVoucher(code);
  if (revision !== customer.sessionRevision()) return;
  if (!ok) {
    actions.showToast(dealsState.mutationError || (v2 ? "Chưa lưu được mã. Kiểm tra hiệu lực và thử lại." : "Chưa xác nhận được mã đã lưu. Kiểm tra hiệu lực và thử lại."), "error");
    if (v2) await loadVouchers();
    else if (customer.connected.value) {
      // A quota may have expired since the public catalogue was loaded. Re-read
      // without hiding the other vouchers; transient errors retain the known list.
      const focus = document.activeElement;
      try { await loadVouchers(true); }
      finally {
        await nextTick();
        if (!vouchers.value.some(v => v.code === code) && focus instanceof HTMLElement && !focus.isConnected && document.activeElement === document.body)
          document.getElementById('deals-vouchers-heading')?.focus();
      }
    }
    return;
  }
  actions.showToast(
    "Đã lưu mã " + code + (offer?.issuerName ? " · " + offer.issuerName : "") + ". Chọn mã đã lưu tại trang thanh toán.",
    "success",
  );
}
async function saveV1Voucher(v:VoucherItem){
  const focus=document.activeElement;
  if(dealsOffline.value||voucherRevalidating.value||voucherStale.value)return;
  await voucherAction.save(v);
  if(mounted&&voucherAction.problem(v)){
    try{await loadVouchers(true);}
    finally{
      await nextTick();
      if(!eligibleDopVouchers.value.some(row=>row.code===v.code)&&focus instanceof HTMLElement&&!focus.isConnected&&document.activeElement===document.body)
        document.getElementById('deals-vouchers-heading')?.focus();
    }
  }
}
function pick(id: string) {
  dealsState.category = id === 'sale' ? 'all' : id;
  actions.scrollToSection("deals-hot-shelf");
}
</script>

<template>
  <main
    aria-label="Ưu đãi và khuyến mãi DOP Mart"
    class="deals-view active"
    :class="{ 'v1-deals-refresh': !v2, 'v2-deals-view': v2, 'v3-deals-refresh': v3, 'v3-deals-studio': v3, 'v3-deals-no-spotlight': v3 && !spotlight, 'v3-deals-vouchers-expanded': v3 && showAllVouchers }"
    id="deals-view"
    tabindex="-1"
    lang="vi"
  >
    <div v-if="!v2" class="container">
      <BreadcrumbTrail current="Ưu đãi" />
    </div>

    <header v-if="v3" class="v3-deal-studio-heading">
      <div><h1>Ưu đãi.</h1><p>Thêm niềm vui cho giờ nghỉ. Mua ngon, tiết kiệm hơn.</p></div>
      <a href="#deals-vouchers" class="inline-link"><Ticket :size="18" aria-hidden="true" /> Kho mã của bạn <ArrowRight :size="16" aria-hidden="true" /></a>
    </header>
    <DealSpotlight v-if="DealSpotlight && spotlight" :offer="spotlight" :refreshing="loading" />
    <section v-else-if="v2 && !v3" class="v2-deals-stage" id="deals-hero" aria-labelledby="deals-hero-heading">
      <span class="v2-deals-stage-word v2-motion-track" aria-hidden="true"><span v-for="copy in 4" :key="copy" class="v2-motion-track-lap">GIÁ HỜI</span></span>
      <div class="v2-wrap v2-deals-stage-inner">
        <p class="v2-deals-kicker">KHUYẾN MÃI</p>
        <h1 id="deals-hero-heading">Giá hời<br />cho giờ nghỉ.</h1>
        <p class="v2-deals-stage-desc">Ghé kho mã và chọn món đang giảm giá cho giờ nghỉ văn phòng.</p>
        <div class="v2-deals-stage-actions">
          <a class="v2-act v2-act-light deals-voucher-jump" href="#deals-vouchers">
            Xem kho mã <ArrowDown :size="17" aria-hidden="true" />
          </a>
          <a class="v2-deals-stage-link" href="#deals-hot-shelf">Món đang giảm <ArrowRight :size="17" aria-hidden="true" /></a>
        </div>
      </div>
    </section>

    <!-- 1. Hero Banner -->
    <section
      v-else-if="!v2"
      class="deals-hero"
      id="deals-hero"
      aria-labelledby="deals-hero-heading"
    >
      <div class="container">
        <div class="deals-hero-card">
          <div class="deals-hero-grid">
            <div class="deals-hero-copy">
              <p class="purchase-kicker">DOP MART · ƯU ĐÃI</p>
              <h1 class="deals-hero-brand" id="deals-hero-heading">
                Món ngon, <span>giá hời.</span>
              </h1>
              <p class="deals-slogan">Thêm vui cho giờ nghỉ văn phòng.</p>

              <div class="deals-hero-actions">
                <button type="button" class="btn-primary purchase-btn purchase-btn-primary v1-deals-desktop-cta" aria-label="Xem món giảm giá" @click="pick('all')">
                  <span>Xem món giảm giá</span><span aria-hidden="true">→</span>
                </button>
                <a class="btn-ghost purchase-text-link deals-voucher-jump" href="#deals-vouchers"><Ticket :size="17" aria-hidden="true" /> Mã ưu đãi</a>
                <RouterLink class="btn-ghost purchase-text-link deals-voucher-jump" to="/prepaid"><Gift :size="17" aria-hidden="true" /> DOP Gift</RouterLink>
              </div>
            </div>

            <div class="deals-hero-visual">
              <img
                :src="snackArtwork"
                :srcset="snackHeroSrcset"
                sizes="(max-width: 767px) min(280px, calc(100vw - 60px)), (min-width: 1500px) 570px, 38vw"
                alt=""
                width="1448"
                height="1086"
                decoding="async"
                fetchpriority="high"
              />
            </div>
          </div>
        </div>
      </div>
    </section>

    <section v-if="v2" id="deals-vouchers" class="v2-deals-wallet" aria-labelledby="deals-vouchers-heading">
      <div class="v2-wrap">
        <div class="v2-deals-wallet-head">
          <div>
            <p v-if="!v3" class="v2-deals-kicker">KHO MÃ</p>
            <h2 id="deals-vouchers-heading">{{ v3 ? "Kho mã ưu đãi" : "Lưu mã cho đơn tiếp theo." }}</h2>
            <p v-if="!v3">Lưu mã vào tài khoản và chọn mã phù hợp khi thanh toán.</p>
          </div>
          <RouterLink v-if="!v3 && customer.connected.value" class="inline-link"
            :to="{ name: 'account', query: { tab: 'vouchers' } }">
            Mã đã lưu <ArrowRight :size="17" aria-hidden="true" />
          </RouterLink>
        </div>

        <RouterLink v-if="!v3 && showPrepaidCards" class="purchase-text-link" to="/prepaid">Thẻ trả trước DOP Mart <ArrowRight :size="16" aria-hidden="true" /></RouterLink>
        <p v-if="v3 && dealsState.partnerError" role="status">{{ dealsState.partnerError }} <button type="button" class="purchase-text-link" @click="loadPartnerVouchers(true)">Thử lại</button></p>
        <div v-if="vouchersLoading" class="commerce27-voucher-loading" role="status">
          <span class="commerce27-placeholder"></span><span class="commerce27-placeholder"></span>
          <span class="commerce27-placeholder"></span><span class="commerce27-sr-only">Đang tải mã ưu đãi</span>
        </div>
        <EmptyState v-else-if="voucherError" variant="error" message="Chưa tải được mã ưu đãi."
          action-label="Thử lại" @action="loadVouchers" />
        <template v-else-if="stageVouchers.length">
          <ul id="v2-deals-offer-list" class="v2-deals-offer-list" aria-label="Mã ưu đãi">
            <li v-for="offer in visibleStageVouchers" :key="offer.id?'partner:'+offer.id:'dop:'+offer.code" class="v2-deals-ticket"
              :data-status="offer.status" :data-kind="v3 ? offer.kind : undefined" :data-saved="isVoucherSaved(offer) || undefined">
              <div class="v2-deals-ticket-stub">
                <Ticket :size="21" aria-hidden="true" />
                <span v-if="v3" class="v3-deals-stub-kind">{{ offer.kind === "shipping" ? "Phí giao" : "Giảm giá" }}</span>
                <strong :class="{ 'voucher-value-long': discountLabel(offer).length > 8 }">{{ discountLabel(offer) }}</strong>
              </div>
              <div class="v2-deals-ticket-body">
                <h3>{{ offer.code }}</h3>
                <p v-if="offer.issuerName">{{offer.issuerName}}</p>
                <p v-if="offer.minimum !== null && offer.minimum > 0">Món nguyên giá từ {{ formatMoney(offer.minimum) }}</p>
                <p v-if="offer.dailyAccountLimited">1 mã khai trương/ngày/tài khoản</p>
                <p v-if="offer.endsAt && offer.status !== 'scheduled'">
                  {{ offer.status === 'expired' ? 'Hết hạn lúc' : 'Đến' }}
                  <time :datetime="offer.endsAt">{{ formatVoucherDate(offer.endsAt) }}</time>
                </p>
                <p v-else-if="offer.status === 'scheduled' && offer.startsAt">
                  Mở lúc <time :datetime="offer.startsAt">{{ formatVoucherDate(offer.startsAt) }}</time>
                </p>
                <p v-if="offer.ownUses && offer.status !== 'available'">Bạn đã dùng mã này</p>
                <button v-if="offer.status === 'available'" type="button" class="v2-deals-ticket-action"
                  :aria-disabled="isVoucherSaved(offer) || dealsState.walletBusy || undefined"
                  :aria-label="(isVoucherSaved(offer) ? 'Đã lưu ' : 'Lưu mã ') + offer.code + (offer.id?' · '+offer.issuerName:'')"
                  @click="saveVoucher(offer.code,offer.id)">
                  <Check v-if="isVoucherSaved(offer)" :size="15" aria-hidden="true" />
                  {{ isVoucherSaved(offer) ? 'Đã lưu' : 'Lưu mã' }}
                </button>
                <span v-else class="v2-deals-ticket-status">{{ voucherStatus[offer.status] }}</span>
              </div>
            </li>
          </ul>
          <button v-if="stageVouchers.length > 3" type="button" class="v2-deals-more-vouchers inline-link"
            :aria-expanded="showAllVouchers" aria-controls="v2-deals-offer-list"
            @click="showAllVouchers = !showAllVouchers">
            {{ showAllVouchers ? 'Thu gọn kho mã' : 'Xem thêm mã (' + (stageVouchers.length - 3) + ')' }}
          </button>
        </template>
        <div v-else class="v2-deals-wallet-empty"><p>Hiện chưa có voucher.</p><a href="#deals-hot-shelf" class="purchase-text-link">Xem sản phẩm giảm giá</a></div>
          <div v-if="v3" class="v3-deals-wallet-tools">
            <RouterLink class="purchase-text-link" to="/prepaid"><Gift :size="16" aria-hidden="true" /> Thẻ trả trước <ArrowRight :size="15" aria-hidden="true" /></RouterLink>
            <RouterLink v-if="customer.connected.value" class="inline-link" :to="{ name: 'account', query: { tab: 'vouchers' } }">Mã đã lưu <ArrowRight :size="15" aria-hidden="true" /></RouterLink>
          </div>

      </div>
    </section>

    <!-- Món giảm giá -->
    <section
      id="deals-hot-shelf"
      class="section-block"
      aria-labelledby="deals-hot-heading"
    >
      <div class="container commerce-grid-rail" :class="{'v1-deals-list-panel':!v2}">
        <div v-if="v2" class="v2-deals-shelf-head">
          <div>
            <p class="v2-deals-kicker">DOP DEALS</p>
            <h2 id="deals-hot-heading">{{ v3 ? (comboOnlyDeals ? "Combo đang giảm giá" : "Món ngon, giá hời.") : "Món đang giảm giá." }}</h2>
            <p v-if="v3">{{ dealItems.length }} {{ comboOnlyDeals ? "combo" : "sản phẩm" }} đang giảm giá</p><p v-else>Giá ưu đãi cập nhật theo từng danh mục.</p>
          </div>
          <div class="v2-deals-shelf-links">
            <RouterLink v-if="!v3" class="inline-link" :to="{ name: 'catalog', query: { category: 'combo', quick: 'sale' } }">
              Xem combo đang giảm <ArrowRight :size="17" aria-hidden="true" />
            </RouterLink>
            <RouterLink class="inline-link" :to="basketRoute">
              {{ forGroup ? 'Đến giỏ nhóm' : 'Đến giỏ hàng' }} ({{ basketCount }}) <ArrowRight :size="17" aria-hidden="true" />
            </RouterLink>
          </div>
        </div>
        <div v-else class="v1-deals-list-head">
          <div>
            <span class="v1-deals-mobile-kicker" aria-hidden="true">DOP DEALS</span>
            <h2 id="deals-hot-heading" class="section-heading" tabindex="-1">Sản phẩm đang giảm giá</h2>
            <p v-if="activeDealCategoryName" class="v1-deals-category-label">{{ activeDealCategoryName }}</p>
          </div>
          <div class="v1-deals-list-tools">
            <DealsFilter v-model="dealsState.category" compact />
            <DopSelect
              class="v1-select-toolbar v1-mobile-toolbar-icon"
              label="Sắp xếp ưu đãi"
              :show-label="false"
              :model-value="dealSort"
              :active="dealSort !== 'default'"
              :options="v1DealSortOptions"
              @change="dealSort = String($event)"
            >
              <template #trigger-icon><ArrowUpDown class="v1-mobile-toolbar-symbol" :size="18" aria-hidden="true" /></template>
            </DopSelect>
            <button type="button" class="btn-ghost v1-deals-list-cart inline-link"
              :aria-label="`${forGroup ? 'Đến giỏ nhóm' : 'Đến giỏ hàng'} (${basketCount})`"
              @click="router.push(basketRoute)">
              <ShoppingCart class="v1-deals-cart-symbol" :size="17" aria-hidden="true" />
              <span class="v1-deals-cart-label">{{ forGroup ? 'Giỏ nhóm' : 'Giỏ hàng' }}</span>
              <span>({{ basketCount }})</span><ArrowRight class="v1-deals-cart-arrow" :size="15" aria-hidden="true" />
            </button>
          </div>
        </div>
        <div v-if="v3" class="v3-deals-filter-bar">
          <DealsFilter v-model="dealsState.category" />
          <DopSelect :model-value="dealSort" label="Sắp xếp" :show-label="false" :options="v3DealSortOptions" @change="dealSort = String($event)" />
        </div>
        <DealsFilter v-else-if="v2" v-model="dealsState.category" />

        <p v-if="!v2" id="deals-offer-quiet-status" class="sr-only" role="status">{{ quietDealsProductRead ? 'Đang cập nhật giá và tồn kho…' : '' }}</p>
        <p v-if="!v2 && (dealsOffline || (hasCatalogSnapshot && (error || loading))) && !quietDealsProductRead" class="commerce214-stale" role="status">
          {{ dealsOffline ? 'Mất kết nối. Bạn đang xem dữ liệu gần nhất.' : loading ? 'Đang cập nhật giá và tồn kho…' : 'Chưa cập nhật được sản phẩm mới.' }}
          <DopAsyncButton variant="ghost" class="purchase-text-link" icon="refresh" lock-width
            :phase="loading?'checking':'retry'" :label="loading?'Đang tải…':'Thử lại'" :reserve-labels="reserveRetryLabels"
            :disabled="dealsOffline||loading" @click="retryProducts"/>
        </p>
        <div
          id="deals-hot-grid"
          class="product-grid commerce-deals-grid commerce-adaptive-grid"
          :class="{ 'commerce-adaptive-grid--combo': comboOnlyDeals }"
          :aria-busy="loading"
        >
          <ProductGrid
            :items="dealItems"
            :loading="initialLoading"
            :error="hasCatalogSnapshot ? null : error"
            empty-message="Hiện chưa có sản phẩm giảm giá trong mục này."
            empty-action-label="Khám phá sản phẩm"
            @empty-action="actions.openCatalogCategory('all')"
            @retry="loadProducts"
            @wish="actions.toggleWish"
          />
        </div>
        <div v-if="v3 && !comboOnlyDeals && filteredDealCombos.length" class="v3-deals-combo-heading">
          <h3>Chia vui, thêm hời.</h3>
          <RouterLink :to="{ name: 'catalog', query: { category: 'combo', quick: 'sale' } }" class="inline-link">Xem tất cả combo <ArrowRight :size="16" aria-hidden="true" /></RouterLink>
        </div>
        <div
          v-if="v2 && !comboOnlyDeals && filteredDealCombos.length"
          class="product-grid commerce-deals-grid commerce-adaptive-grid commerce-adaptive-grid--combo deals-filtered-combos"
          role="group"
          aria-label="Combo giảm giá trong kết quả lọc"
        >
          <ProductGrid :items="filteredDealCombos" @wish="actions.toggleWish" />
        </div>
      </div>
    </section>
    <section v-if="!v2" class="section-block deals-wallet-shelf" aria-labelledby="deals-vouchers-heading">
      <div class="container">
        <div
          class="coupon-strip-card"
          id="deals-vouchers"
          aria-labelledby="deals-vouchers-heading"
        >
          <div class="coupon-strip-head" data-voucher-issuer="dop">
            <Ticket class="coupon-strip-icon" :size="24" aria-hidden="true" />
            <div>
              <span class="v1-deals-mobile-kicker" aria-hidden="true">KHO MÃ</span>
              <h2 class="coupon-strip-title" id="deals-vouchers-heading" tabindex="-1">
                Voucher DOP Mart
              </h2>
              <p class="coupon-strip-desc">Dùng riêng cho món DOP Mart.</p>
            </div>
            <span v-if="eligibleDopVouchers.length" class="voucher-shelf-count">{{ eligibleDopVouchers.length }} mã</span>
          </div>

          <p v-if="dealsOffline || (voucherStale && !voucherError)" class="commerce214-stale" role="status">
            {{ dealsOffline ? 'Mất kết nối. Chưa thể kiểm tra mã ưu đãi.' : 'Chưa cập nhật được mã ưu đãi.' }}
            <DopAsyncButton variant="ghost" class="purchase-text-link" icon="refresh" lock-width
              :phase="voucherRevalidating?'checking':'retry'" :label="voucherRevalidating?'Đang tải…':'Thử lại'" :reserve-labels="reserveRetryLabels"
              :disabled="dealsOffline||voucherRevalidating" @click="loadVouchers(true)"/>
          </p>
          <div
            v-if="vouchersLoading"
            class="commerce27-voucher-loading"
            role="status"
          >
            <span class="commerce27-placeholder"></span
            ><span class="commerce27-placeholder"></span
            ><span class="commerce27-placeholder"></span
            ><span class="commerce27-sr-only">Đang tải mã ưu đãi</span>
          </div>
          <EmptyState
            v-else-if="voucherError && !dealsOffline"
            variant="error"
            message="Chưa tải được mã ưu đãi."
            action-label="Thử lại"
            @action="loadVouchers"
          />
          <div v-else-if="eligibleDopVouchers.length" class="voucher-strip" role="region" :tabindex="eligibleDopVouchers.length>1?0:undefined" :aria-label="'Danh sách ' + eligibleDopVouchers.length + ' mã ưu đãi DOP Mart'">
            <VoucherCard
              v-for="v in eligibleDopVouchers"
              :key="v.code"
              :v="v"
              :is-saved="savedVoucherSet.has(v.code)"
              :busy="dealsOffline || voucherStale || dealsState.walletBusy || voucherRevalidating || !!voucherAction.active.value || !!voucherAction.checking.value"
              :saving="voucherAction.active.value===voucherAction.key(v)"
              :checking="voucherAction.checking.value===voucherAction.key(v)"
              :problem="voucherAction.problem(v)"
              @save="saveV1Voucher(v)"
              @check="voucherAction.check(v)"
              @use="voucherAction.use(v)"
            />
          </div>
          <div v-else class="coupon-strip-empty">
            <p>{{ dealsOffline ? 'Chưa tải được mã khi mất kết nối.' : 'Hiện chưa có voucher.' }}</p><a href="#deals-hot-shelf" class="purchase-text-link">Xem sản phẩm giảm giá</a>
          </div>
          <PartnerVoucherOffers />
        </div>
      </div>
    </section>

    <section v-if="!v2" class="section-block v1-deals-gift-shelf" aria-label="Thẻ trả trước DOP Mart">
      <div class="container">
          <RouterLink class="deals-prepaid" to="/prepaid">
            <span class="v1-deals-gift-art" aria-hidden="true"><Gift :size="23" /><b>DOP Gift</b></span>
            <span>
              <strong>Thẻ trả trước DOP Mart</strong>
              <small>Dùng dần hoặc gửi tặng đồng nghiệp.</small>
            </span>
            <span class="deals-prepaid-action">Xem thẻ <ArrowRight :size="17" aria-hidden="true" /></span>
          </RouterLink>
      </div>
    </section>

    <!-- Combo ưu đãi -->
    <section
      v-if="v2 && (!v3 || (!comboOnlyDeals && !filteredDealCombos.length)) && (comboDeals.length || (!v3 && (initialLoading || (error && !hasCatalogSnapshot))))"
      id="deals-combos-sec"
      class="section-block"
      aria-labelledby="deals-combos-heading"
    >
      <div class="container commerce-grid-rail">
        <SectionHeader
          title="Combo ưu đãi"
          description="Tiết kiệm hơn mỗi ngày với combo giờ nghỉ văn phòng."
          heading-id="deals-combos-heading"
          action-label="Xem tất cả combo →"
          @action="actions.openCollection('Tất cả Combo tiết kiệm', 'combo')"
        />

        <p
          v-if="error && hasCatalogSnapshot"
          class="commerce214-stale"
          role="status"
        >
          Chưa cập nhật được sản phẩm mới.
          <button type="button" class="purchase-text-link" @click="loadProducts">
            Thử lại
          </button>
        </p>
        <div
          class="product-grid commerce-deals-grid commerce-adaptive-grid commerce-adaptive-grid--combo"
          id="deals-combos-grid"
          :aria-busy="loading"
        >
          <ProductGrid
            :items="comboDeals"
            :loading="initialLoading"
            :error="hasCatalogSnapshot ? null : error"
            @retry="loadProducts"
            @wish="actions.toggleWish"
          />
        </div>
      </div>
    </section>

  </main>
</template>

<style scoped>
.deals-voucher-jump {
  display: inline-flex;
  align-items: center;
  min-height: var(--btn-height-md);
}
.deals-voucher-jump:focus-visible {
  outline: var(--focus-outline);
  outline-offset: 3px;
}
#deals-vouchers {
  margin-top: 0;
  scroll-margin-top: var(--commerce-anchor-offset, calc(var(--space-12) * 2));
}
</style>
