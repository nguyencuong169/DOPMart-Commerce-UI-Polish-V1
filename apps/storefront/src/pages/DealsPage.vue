<script setup lang="ts">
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
import { cartCount } from "../stores/commerce";
import EmptyState from "../components/common/EmptyState.vue";
import ProductGrid from "../components/ProductGrid.vue";
import VoucherCard from "../components/deals/VoucherCard.vue";
import DealsFilter from "../components/deals/DealsFilter.vue";
import snackArtwork from "../assets/banner/compact/premium-snack-mobile.webp";
import SectionHeader from "../components/common/SectionHeader.vue";
import { formatMoney } from "../utils/formatMoney";
import CategoryTile from "../components/common/CategoryTile.vue";
import { computed, ref, onMounted } from "vue";
import { RouterLink } from "vue-router";
import { ChevronRight } from "@lucide/vue";

import { initialLoading, hasCatalogSnapshot, categories, loadCategories } from "../stores/catalog";
import { discountPercent } from "../utils/discountPercent";
import * as customer from "../services/customer";

const vouchers = ref<any[]>([]);
const voucherError = ref(false);
const vouchersLoading = ref(true);
const comboDeals = computed(() =>
  products
    .filter(
      (p) => p.category === "combo" && discountPercent(p.price, p.oldPrice) > 0,
    )
    .slice(0, 4),
);
const categoryCards = computed(() =>
  categories.map((card) => ({
    ...card,
    maxDiscount: Math.max(
      0,
      ...products
        .filter((p) => card.id === 'sale' || p.category === card.id)
        .map((p) => discountPercent(p.price, p.oldPrice)),
    ),
  })),
);
void loadProducts();
void loadCategories();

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
      desc: `${p.kind === "percent" ? "Giảm " + p.value + "%" : p.kind === "shipping" ? "Giảm phí giao tối đa " + formatMoney(p.value) : "Giảm " + formatMoney(p.value)} · Đơn từ ${formatMoney(p.minimum)}`,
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

function saveVoucher(code: string) {
  storeVoucher(code);
  actions.showToast(
    "Đã lưu mã " + code + ". Chọn mã đã lưu tại trang thanh toán.",
    "success",
  );
}
function pick(id: string) {
  dealsState.category = id === 'sale' ? 'all' : id;
  actions.scrollToSection("deals-hot-shelf");
}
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

    <!-- 1. Hero Banner -->
    <section
      class="deals-hero"
      id="deals-hero"
      aria-labelledby="deals-hero-heading"
    >
      <div class="container">
        <nav class="purchase-breadcrumb" aria-label="Đường dẫn">
          <RouterLink to="/">Trang chủ</RouterLink><ChevronRight :size="14" aria-hidden="true" /><span aria-current="page">Ưu đãi</span>
        </nav>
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
                  Khám phá ưu đãi →
                </button>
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

        <!-- 2. Today's Promo Vouchers Strip -->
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
              @save="saveVoucher"
            />
          </div>
          <p v-else class="coupon-strip-empty">
            Hiện chưa có mã ưu đãi nào.
          </p>
        </div>
      </div>
    </section>

    <!-- 3. 'Combo ưu đãi — Tiết kiệm hơn mỗi ngày' -->
    <section
      v-if="comboDeals.length || initialLoading || (error && !hasCatalogSnapshot)"
      id="deals-combos-sec"
      class="section-block"
      aria-labelledby="deals-combos-heading"
    >
      <div class="container">
        <SectionHeader
          kicker="MUA CÙNG ĐỒNG NGHIỆP"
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
          class="product-grid commerce-deals-grid"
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

    <!-- 4. 'Ưu đãi theo danh mục' Category Cards -->
    <section
      id="deals-category-sec"
      class="section-block commerce-categories"
      aria-labelledby="deals-category-heading"
    >
      <div class="container">
        <SectionHeader
          kicker="DANH MỤC NỔI BẬT"
          title="Ưu đãi theo danh mục"
          description="Chọn nhanh nhóm sản phẩm bạn đang tìm kiếm."
          heading-id="deals-category-heading"
          action-label="Xem tất cả ưu đãi →"
          @action="pick('all')"
        />

        <div class="category-row" id="deals-category-grid">
          <CategoryTile
            v-for="card in categoryCards"
            :key="card.id"
            :id="card.id"
            :name="card.name"
            :icon="card.icon"
            :selected="dealsState.category === card.id"
            :caption="card.maxDiscount ? 'Giảm đến '+card.maxDiscount+'%' : 'Khám phá'"
            @select="pick"
          />
        </div>
      </div>
    </section>

    <!-- 5. 'Sản phẩm đang giảm giá' with Filter Chips -->
    <section
      id="deals-hot-shelf"
      class="section-block"
      aria-labelledby="deals-hot-heading"
    >
      <div class="container">
        <SectionHeader
          kicker="KHUYẾN MÃI HÔM NAY"
          title="Sản phẩm đang giảm giá"
          description="Giá ưu đãi cập nhật theo từng danh mục."
          heading-id="deals-hot-heading"
          :action-label="`Đến giỏ hàng (${cartCount}) →`"
          @action="actions.switchView('cart')"
        />

        <DealsFilter v-model="dealsState.category" />

        <div
          id="deals-hot-grid"
          class="product-grid commerce-deals-grid"
          :aria-busy="loading"
        >
          <ProductGrid
            :items="hotItems"
            :loading="initialLoading"
            :error="hasCatalogSnapshot ? null : error"
            empty-message="Hiện chưa có sản phẩm giảm giá trong mục này."
            empty-action-label="Khám phá sản phẩm"
            @empty-action="actions.openCatalogCategory('all')"
            @retry="loadProducts"
            @wish="actions.toggleWish"
          />
        </div>
      </div>
    </section>
  </section>
</template>

<style scoped>
#deals-category-sec #deals-category-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,150px),1fr));gap:12px;width:100%;max-width:none;overflow:visible;justify-items:stretch}
#deals-category-sec #deals-category-grid :deep(.cat-card){width:100%;max-width:none;min-width:0;height:auto;box-sizing:border-box;justify-content:flex-start;gap:0;padding:0;overflow:hidden}
#deals-category-sec #deals-category-grid :deep(.cat-art){display:flex;align-items:center;justify-content:center;position:relative;flex:0 0 auto;width:100%;max-width:none;height:112px;box-sizing:border-box;overflow:hidden;margin:0;padding:0;border-radius:0;background:var(--commerce-neutral)}
#deals-category-sec #deals-category-grid :deep(.cat-art img){position:static;display:block;width:100%;height:100%;object-fit:cover;object-position:center;mix-blend-mode:normal;transform:none;box-sizing:border-box}
#deals-category-sec #deals-category-grid :deep(.category-tile-copy){padding:9px 8px 4px;width:100%;box-sizing:border-box}
#deals-category-sec #deals-category-grid :deep(.category-tile-arrow){margin:0 8px 8px 0}
@media(min-width:1080px){
  #deals-category-sec #deals-category-grid{grid-template-columns:repeat(7,minmax(0,1fr))}
  #deals-category-sec #deals-category-grid :deep(.cat-art){height:88px}
}
@media(min-width:768px) and (max-width:1079px){
  #deals-category-sec #deals-category-grid{grid-template-columns:repeat(4,minmax(0,1fr))}
}
@media(max-width:767px){
  #deals-category-sec #deals-category-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
  #deals-category-sec #deals-category-grid :deep(.cat-card){border:0;border-radius:18px;box-shadow:0 2px 12px color-mix(in srgb,var(--commerce-ink) 5%,transparent)}
  #deals-category-sec #deals-category-grid :deep(.cat-art){height:96px}
  #deals-category-sec #deals-category-grid :deep(.category-tile-copy){padding:8px 10px 10px}
  #deals-category-sec #deals-category-grid :deep(.cat-label){font-size:13.5px;font-weight:750}
  #deals-category-sec #deals-category-grid :deep(.category-offer-caption){font-size:12.5px;font-weight:600}
  #deals-category-sec #deals-category-grid :deep(.category-tile-arrow){display:none}
}
</style>
