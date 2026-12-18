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
import VoucherCard from "../components/deals/VoucherCard.vue";
import DealsFilter from "../components/deals/DealsFilter.vue";
import { contentArtwork } from "../utils/productArtwork";
import SectionHeader from "../components/common/SectionHeader.vue";
import { formatMoney } from "../utils/formatMoney";
import { computed, ref, onMounted } from "vue";
import { useRouter } from "vue-router";

import { initialLoading, hasCatalogSnapshot } from "../stores/catalog";
import { discountPercent } from "../utils/discountPercent";
import * as customer from "../services/customer";

const router = useRouter();
const { lines: basketLines, forGroup, route: basketRoute } = useBrowseBasket();
const basketCount = computed(() => basketLines.value.reduce((sum, line) => sum + line.qty, 0));
const vouchers = ref<any[]>([]);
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
  vouchersLoading.value = true;
  voucherError.value = false;
  try {
    const rows =
      await customer.request<
        { code: string; kind: string; value: number; minimum: number }[]
      >("/promotions");
    vouchers.value = rows.map((p) => ({
      code: p.code,
      title: p.code,
      desc: `${p.kind === "percent" ? "Giảm " + p.value + "%" : p.kind === "shipping" ? "Giảm phí giao tối đa " + formatMoney(p.value) : "Giảm " + formatMoney(p.value)} ·\u00a0Đơn\u00a0từ\u00a0${formatMoney(p.minimum)}`,
      amount: p.kind === "percent" ? 0 : p.value,
      tone: "peach",
      icon: "ticket",
      iconBg: "var(--primary-tint)",
    }));
  } catch (e) {
    voucherError.value = true;
  } finally {
    vouchersLoading.value = false;
  }
}
onMounted(loadVouchers);

async function saveVoucher(code: string) {
  if (!customer.connected.value) {
    void router.push({ name: "login", query: { redirect: "/deals#deals-vouchers" } });
    return;
  }
  if (!(await storeVoucher(code))) {
    actions.showToast("Chưa lưu được mã. Kiểm tra hiệu lực và thử lại.", "error");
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
  <section
    aria-label="Ưu đãi và khuyến mãi DOP Mart"
    class="deals-view active"
    id="deals-view"
    lang="vi"
  >
    <!-- Skip link for keyboard users -->
    <a href="#deals-view" class="skip-link">Bỏ qua nội dung chính</a>

    <div class="container">
      <BreadcrumbTrail current="Ưu đãi" />
    </div>

    <!-- 1. Hero Banner -->
    <section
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
                  Xem món giảm giá →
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

    <!-- Món giảm giá -->
    <section
      id="deals-hot-shelf"
      class="section-block"
      aria-labelledby="deals-hot-heading"
    >
      <div class="container commerce-grid-rail">
        <SectionHeader
          title="Sản phẩm đang giảm giá"
          description="Giá ưu đãi cập nhật theo từng danh mục."
          heading-id="deals-hot-heading"
          :action-label="`${forGroup ? 'Đến giỏ nhóm' : 'Đến giỏ hàng'} (${basketCount}) →`"
          @action="router.push(basketRoute)"
        />

        <DealsFilter v-model="dealsState.category" />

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
    <section class="section-block deals-wallet-shelf" aria-labelledby="deals-vouchers-heading">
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
          <div v-else-if="vouchers.length" class="voucher-strip">
            <VoucherCard
              v-for="v in vouchers"
              :key="v.code"
              :v="v"
              :is-saved="dealsState.saved.includes(v.code)"
              :busy="dealsState.walletBusy"
              @save="saveVoucher"
            />
          </div>
          <p v-else class="coupon-strip-empty">
            Hiện chưa có mã ưu đãi nào.
          </p>
        </div>
      </div>
    </section>

    <!-- Combo ưu đãi -->
    <section
      v-if="comboDeals.length || initialLoading || (error && !hasCatalogSnapshot)"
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
