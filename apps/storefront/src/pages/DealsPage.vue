<script setup lang="ts">
import BreadcrumbTrail from "../components/common/BreadcrumbTrail.vue";
import { actions } from "../runtime/storefront";
import {
  dealsState,
  hotItems,
  products,
  loadProducts,
  loading,
  error,
  saveVoucher as storeVoucher,
} from "../stores/deals";
import { useBrowseBasket } from "../composables/useBrowseBasket";
import EmptyState from "../components/common/EmptyState.vue";
import ProductGrid from "../components/ProductGrid.vue";
import VoucherCard, { type VoucherItem } from "../components/deals/VoucherCard.vue";
import { ArrowDown, ArrowRight, Check, Gift, Ticket } from "@lucide/vue";
import DealsFilter from "../components/deals/DealsFilter.vue";
import { contentArtwork } from "../utils/productArtwork";
import SectionHeader from "../components/common/SectionHeader.vue";
import { formatMoney } from "../utils/formatMoney";
import { computed, ref, onMounted, watch } from "vue";
import { useRouter } from "vue-router";

import { initialLoading, hasCatalogSnapshot } from "../stores/catalog";
import { discountPercent } from "../utils/discountPercent";
import * as customer from "../services/customer";

const router = useRouter();
const v2 = __STOREFRONT_DESIGN__ !== "v1";
const showPrepaidCards = __STOREFRONT_DESIGN__ !== "v2";
const v3 = __STOREFRONT_DESIGN__ === "v3";
const { lines: basketLines, forGroup, route: basketRoute } = useBrowseBasket();
const basketCount = computed(() => basketLines.value.reduce((sum, line) => sum + line.qty, 0));
import { voucherStatus, type VoucherStatus as StageVoucherStatus } from "../utils/savedVouchers";
type StageVoucher = {
  code: string;
  kind: string | null;
  value: number | null;
  minimum: number | null;
  startsAt: string | null;
  endsAt: string | null;
  status: StageVoucherStatus;
  saved: boolean;
  ownUses: number | null;
};
const vouchers = ref<VoucherItem[]>([]);
const stageVouchers = ref<StageVoucher[]>([]);
const showAllVouchers = ref(false);
const visibleStageVouchers = computed(() => showAllVouchers.value
  ? stageVouchers.value : stageVouchers.value.slice(0, 3));
const discountLabel = (offer: StageVoucher) => {
  if (offer.value === null) return "Ưu đãi";
  if (offer.kind === "percent") return "−" + offer.value + "%";
  if (offer.kind === "fixed" || (v3 && offer.kind === "shipping")) return "−" + formatMoney(offer.value);
  return "Ưu đãi";
};
const voucherDate = new Intl.DateTimeFormat("vi-VN", {
  dateStyle: "short", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh",
});
function formatVoucherDate(value: string) {
  return voucherDate.format(new Date(value));
}
function isVoucherSaved(offer: StageVoucher) {
  return dealsState.saved.includes(offer.code) || offer.saved;
}
let voucherLoadSequence = 0;
const voucherError = ref(false);
const vouchersLoading = ref(true);
const comboDeals = computed(() =>
  products
    .filter(
      (p) => p.category === "combo" && discountPercent(p.price, p.oldPrice) > 0,
    )
    .slice(0, 5),
);
// Keep the offer filter complete, but give bundles their own wider tracks
// when the results include both individual products and combos.
const filteredDealProducts = computed(() => hotItems.value.filter(p => p.category !== 'combo'));
const filteredDealCombos = computed(() => hotItems.value.filter(p => p.category === 'combo'));
const comboOnlyDeals = computed(() => dealsState.category === 'combo'
  || (!filteredDealProducts.value.length && filteredDealCombos.value.length > 0));
const dealItems = computed(() => comboOnlyDeals.value ? filteredDealCombos.value : filteredDealProducts.value);
void loadProducts();

async function loadVouchers() {
  const sequence = ++voucherLoadSequence;
  vouchersLoading.value = true;
  voucherError.value = false;
  try {
    if (v2) {
      const result = await customer.request<{ offers: StageVoucher[] }>("/commerce/voucher-catalog");
      if (sequence === voucherLoadSequence) stageVouchers.value = result.offers;
      return;
    }
    const rows =
      await customer.request<
        { code: string; kind: string; value: number; minimum: number }[]
      >("/promotions");
    if (sequence !== voucherLoadSequence) return;
    vouchers.value = rows.map((p) => ({
      code: p.code,
      title: p.code,
      desc: `${p.kind === "percent" ? "Giảm " + p.value + "%" : p.kind === "shipping" ? "Giảm phí giao tối đa " + formatMoney(p.value) : "Giảm " + formatMoney(p.value)} ·\u00a0Đơn\u00a0từ\u00a0${formatMoney(p.minimum)}`,
      amount: p.kind === "percent" ? 0 : p.value,
      tone: "peach",
      icon: "ticket",
      iconBg: "var(--primary-tint)",
    }));
  } catch {
    if (sequence === voucherLoadSequence) voucherError.value = true;
  } finally {
    if (sequence === voucherLoadSequence) vouchersLoading.value = false;
  }
}
onMounted(loadVouchers);
if (v2) {
  watch(customer.connected, () => {
    // Do not show the previous account’s saved or historical vouchers during a reload.
    stageVouchers.value = [];
    showAllVouchers.value = false;
    void loadVouchers();
  }, { flush: "sync" });
}

async function saveVoucher(code: string) {
  if (v2) {
    const offer = stageVouchers.value.find(v => v.code === code);
    if (!offer || offer.status !== "available" || isVoucherSaved(offer) || dealsState.walletBusy) return;
  }
  if (!customer.connected.value) {
    void router.push({ name: "login", query: { redirect: "/deals#deals-vouchers" } });
    return;
  }
  if (!(await storeVoucher(code))) {
    actions.showToast("Chưa lưu được mã. Kiểm tra hiệu lực và thử lại.", "error");
    if (v2) await loadVouchers();
    return;
  }
  actions.showToast(
    "Đã lưu mã " + code + ". Chọn mã đã lưu tại trang thanh toán.",
    "success",
  );
}
function pick(id: string) {
  dealsState.category = id === 'sale' ? 'all' : id;
  actions.scrollToSection("deals-hot-shelf");
}
const snackArtwork = contentArtwork("premium-snack-mobile.webp");
</script>

<template>
  <section role="main"
    aria-label="Ưu đãi và khuyến mãi DOP Mart"
    class="deals-view active"
    :class="{ 'v2-deals-view': v2, 'v3-deals-refresh': v3 }"
    id="deals-view"
    lang="vi"
  >
    <!-- Skip link for keyboard users -->
    <a href="#deals-view" class="skip-link">Bỏ qua nội dung chính</a>

    <div v-if="!v2" class="container">
      <BreadcrumbTrail current="Ưu đãi" />
    </div>

    <!-- V2 keeps document and tab order identical: hero → voucher shelf → deals. -->
    <section v-if="v2" class="v2-deals-stage" id="deals-hero" aria-labelledby="deals-hero-heading">
      <span v-if="!v3" class="v2-deals-stage-word v2-motion-track" aria-hidden="true"><span v-for="copy in 4" :key="copy" class="v2-motion-track-lap">GIÁ HỜI</span></span>
      <div class="v2-wrap v2-deals-stage-inner">
        <p class="v2-deals-kicker">KHUYẾN MÃI</p>
        <h1 id="deals-hero-heading"><template v-if="v3">Giờ nghỉ giá hời.</template><template v-else>Giá hời<br />cho giờ nghỉ.</template></h1>
        <p class="v2-deals-stage-desc">{{ v3 ? "Lưu mã cho đơn tới hoặc tìm ngay món đang giảm." : "Ghé kho mã và chọn món đang giảm giá cho giờ nghỉ văn phòng." }}</p>
        <div v-if="v3" class="v3-deals-hero-art" aria-hidden="true">
          <span class="v3-deals-hero-loop"></span><span class="v3-deals-hero-loop v3-deals-hero-loop--echo"></span>
          <span class="v3-deals-hero-flyer v3-deals-hero-flyer--back"><Gift :size="34" :stroke-width="1.5" /></span>
          <span class="v3-deals-hero-flyer"><Ticket :size="32" :stroke-width="1.55" /><b>DOP DEALS</b></span>
        </div>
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
      v-else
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
              <p class="deals-hero-desc">
                Khám phá mã giảm giá, combo và các sản phẩm đang có ưu đãi tại DOP Mart.
              </p>
              <div class="deals-hero-actions">
                <button type="button" class="purchase-btn purchase-btn-primary" @click="pick('all')">
                  <span>Xem món giảm giá</span><span aria-hidden="true">→</span>
                </button>
                <a class="purchase-text-link deals-voucher-jump" href="#deals-vouchers">Mã ưu đãi</a>
              </div>
            </div>

            <div class="deals-hero-visual">
              <img
                :src="snackArtwork"
                alt=""
                width="768"
                height="576"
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
            <p class="v2-deals-kicker">KHO MÃ</p>
            <h2 id="deals-vouchers-heading">{{ v3 ? "Chọn mã ưu đãi" : "Lưu mã cho đơn tiếp theo." }}</h2>
            <p>{{ v3 ? "Lưu mã ngay, chọn khi thanh toán." : "Lưu mã vào tài khoản và chọn mã phù hợp khi thanh toán." }}</p>
          </div>
          <div v-if="v3" class="v3-deals-wallet-tools">
            <RouterLink class="purchase-text-link" to="/prepaid"><Gift :size="16" aria-hidden="true" /> Thẻ trả trước <ArrowRight :size="15" aria-hidden="true" /></RouterLink>
            <RouterLink v-if="customer.connected.value" class="inline-link" :to="{ name: 'account', query: { tab: 'vouchers' } }">Mã đã lưu <ArrowRight :size="15" aria-hidden="true" /></RouterLink>
          </div>
          <RouterLink v-else-if="customer.connected.value" class="inline-link"
            :to="{ name: 'account', query: { tab: 'vouchers' } }">
            Mã đã lưu <ArrowRight :size="17" aria-hidden="true" />
          </RouterLink>
        </div>

        <RouterLink v-if="!v3 && showPrepaidCards" class="purchase-text-link" to="/prepaid">Thẻ trả trước DOP Mart <ArrowRight :size="16" aria-hidden="true" /></RouterLink>
        <div v-if="vouchersLoading" class="commerce27-voucher-loading" role="status">
          <span class="commerce27-placeholder"></span><span class="commerce27-placeholder"></span>
          <span class="commerce27-placeholder"></span><span class="commerce27-sr-only">Đang tải mã ưu đãi</span>
        </div>
        <EmptyState v-else-if="voucherError" variant="error" message="Chưa tải được mã ưu đãi."
          action-label="Thử lại" @action="loadVouchers" />
        <template v-else-if="stageVouchers.length">
          <ul id="v2-deals-offer-list" class="v2-deals-offer-list" aria-label="Mã ưu đãi">
            <li v-for="offer in visibleStageVouchers" :key="offer.code" class="v2-deals-ticket"
              :data-status="offer.status" :data-kind="v3 ? offer.kind : undefined" :data-saved="isVoucherSaved(offer) || undefined">
              <div class="v2-deals-ticket-stub">
                <Ticket :size="21" aria-hidden="true" />
                <span v-if="v3" class="v3-deals-stub-kind">{{ offer.kind === "shipping" ? "Phí giao" : "Giảm giá" }}</span>
                <strong :class="{ 'voucher-value-long': discountLabel(offer).length > 8 }">{{ discountLabel(offer) }}</strong>
              </div>
              <div class="v2-deals-ticket-body">
                <h3>{{ offer.code }}</h3>
                <p v-if="offer.minimum !== null && offer.minimum > 0">Đơn từ {{ formatMoney(offer.minimum) }}</p>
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
                  :aria-label="(isVoucherSaved(offer) ? 'Đã lưu ' : 'Lưu mã ') + offer.code"
                  @click="saveVoucher(offer.code)">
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
            <h2 id="deals-hot-heading">{{ v3 && comboOnlyDeals ? "Combo đang giảm giá" : "Món đang giảm giá." }}</h2>
            <p>Giá ưu đãi cập nhật theo từng danh mục.</p>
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
            <h2 id="deals-hot-heading" class="section-heading">Sản phẩm đang giảm giá</h2>
            <p>Giá ưu đãi cập nhật theo từng danh mục.</p>
          </div>
          <div class="v1-deals-list-tools">
            <DealsFilter v-model="dealsState.category" compact />
            <button type="button" class="v1-deals-list-cart inline-link"
              :aria-label="`${forGroup ? 'Đến giỏ nhóm' : 'Đến giỏ hàng'} (${basketCount})`"
              @click="router.push(basketRoute)">
              {{ forGroup ? 'Giỏ nhóm' : 'Giỏ hàng' }} <span>({{ basketCount }})</span><ArrowRight :size="15" aria-hidden="true" />
            </button>
          </div>
        </div>
        <DealsFilter v-if="v2" v-model="dealsState.category" />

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
          <h3>Combo đang giảm giá</h3>
          <RouterLink :to="{ name: 'catalog', query: { category: 'combo', quick: 'sale' } }" class="inline-link">Xem tất cả combo <ArrowRight :size="16" aria-hidden="true" /></RouterLink>
        </div>
        <div
          v-if="!comboOnlyDeals && filteredDealCombos.length"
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
          <div class="coupon-strip-head">
            <svg
              class="coupon-strip-icon"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
              focusable="false"
            >
              <rect x="3" y="4" width="18" height="16" rx="2" ry="2"></rect>
              <line x1="7" y1="8" x2="7" y2="8.01"></line>
              <line x1="7" y1="12" x2="7" y2="12.01"></line>
              <line x1="7" y1="16" x2="7" y2="16.01"></line>
              <line x1="11" y1="8" x2="11" y2="8.01"></line>
              <line x1="11" y1="12" x2="11" y2="12.01"></line>
              <line x1="11" y1="16" x2="11" y2="16.01"></line>
            </svg>
            <div>
              <h2 class="coupon-strip-title" id="deals-vouchers-heading">
                Mã ưu đãi
              </h2>
              <p class="coupon-strip-desc">Lưu mã để sử dụng khi thanh toán.</p>
            </div>
          </div>

          <RouterLink class="deals-prepaid" to="/prepaid">
            <Gift :size="28" aria-hidden="true" />
            <span>
              <strong>Thẻ trả trước DOP Mart</strong>
              <small>Mua để dùng dần, gửi tặng đồng nghiệp hoặc nhận thẻ bằng mã.</small>
            </span>
            <span class="deals-prepaid-action">Xem thẻ <ArrowRight :size="17" aria-hidden="true" /></span>
          </RouterLink>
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
            v-else-if="voucherError"
            variant="error"
            message="Chưa tải được mã ưu đãi."
            action-label="Thử lại"
            @action="loadVouchers"
          />
          <div v-else-if="vouchers.length" class="voucher-strip" role="region" :aria-label="'Danh sách ' + vouchers.length + ' mã ưu đãi'">
            <VoucherCard
              v-for="v in vouchers"
              :key="v.code"
              :v="v"
              :is-saved="dealsState.saved.includes(v.code)"
              :busy="dealsState.walletBusy"
              @save="saveVoucher"
            />
          </div>
          <div v-else class="coupon-strip-empty">
            <p>Hiện chưa có voucher.</p><a href="#deals-hot-shelf" class="purchase-text-link">Xem sản phẩm giảm giá</a>
          </div>
        </div>
      </div>
    </section>

    <!-- Combo ưu đãi -->
    <section
      v-if="(!v3 || (!comboOnlyDeals && !filteredDealCombos.length)) && (comboDeals.length || (!v3 && (initialLoading || (error && !hasCatalogSnapshot))))"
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
          <button class="purchase-text-link" @click="loadProducts">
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

  </section>
</template>

<style scoped>
.deals-voucher-jump {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
}
.deals-voucher-jump:focus-visible {
  outline: 2px solid var(--commerce-focus);
  outline-offset: 3px;
}
#deals-vouchers {
  margin-top: 0;
  scroll-margin-top: var(--commerce-anchor-offset, 96px);
}
</style>
